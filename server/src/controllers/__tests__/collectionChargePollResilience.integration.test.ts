/**
 * Onda 4 / 4.3 (auditoria fiscal/contábil de 24/11/2026) — o webhook do Mercado Pago deixa a falha da re-consulta "para o
 * job" (200), e o job (`pollPending`) re-consultava a cobrança PENDING a CADA tick, para sempre, mesmo quando o
 * `getCharge` falha sempre. Aqui, SQLite real + um MP fake atrás do `fetch` global (nenhuma chamada real):
 *
 * - Os contadores de GET são relativos (antes/depois): com o retry do `outboundFetch` (4.2) cada poll pode fazer até 3 GET.
 * - 5xx/rede do provedor é transitório: a cobrança continua PENDING (o provedor volta, ela vira PAID), mas com backoff — o
 *   tick seguinte não a re-consulta enquanto `nextPollAt` não vence;
 * - 4xx definitivo (404/403/422…) repetido não reenfileira para sempre: no 3º o job desiste (`pollGaveUpAt`), `logger.error` e
 *   alerta — mas a cobrança segue PENDING e VIVA (FAILED soltaria o índice de uma-viva-por-título com o Pix ainda pagável);
 * - 401 é do caminho da credencial (conta CREDENTIAL_INVALID, P2-4) e não conta como falha da cobrança;
 * - a cobrança que falha não impede a sadia de ser atualizada no mesmo tick.
 */
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { CollectionChargePollScheduler } from '@/jobs/CollectionChargePollScheduler';
import { CollectionChargeRepository } from '@/features/accounting/repositories/CollectionChargeRepository';

const app = makeApp();
const UNIT = 'unit-f5-poll-res';
const TOKEN = 'APP_USR-FIXTURE-TOKEN-POLLRES-0000000000-wxyz';
const SECRET = 'webhook-secret-FIXTURE-POLLRES-0001';

type GetMode = 'ok' | 500 | 503 | 404 | 'network';
interface FakeOrder { id: string; status: string; status_detail: string; external_reference: string; kind: string; getMode: GetMode }
const mp = {
  orders: new Map<string, FakeOrder>(),
  byKey: new Map<string, string>(),
  gets: [] as string[],
  seq: 0,
};
function orderJson(o: FakeOrder) {
  return {
    id: o.id, status: o.status, status_detail: o.status_detail, external_reference: o.external_reference,
    transactions: { payments: [{ id: `PAY${o.id.slice(3)}`, status: o.status, status_detail: o.status_detail, payment_method: { id: 'pix', type: 'bank_transfer', qr_code: '000201-fixture', qr_code_base64: 'iVBOR-fixture', ticket_url: 'https://mp.test/t' } }] },
  };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input);
  const headers = (init?.headers ?? {}) as Record<string, string>;
  if (headers.Authorization !== `Bearer ${TOKEN}`) return json(401, { errors: [{ code: 'unauthorized' }] });
  const key = headers['X-Idempotency-Key'];
  if (url.endsWith('/v1/orders') && init?.method === 'POST') {
    const body = JSON.parse(String(init.body));
    const existing = mp.byKey.get(key);
    if (existing) return json(201, orderJson(mp.orders.get(existing)!));
    const id = `ORD01POLLRES${String(++mp.seq).padStart(4, '0')}`;
    const o: FakeOrder = { id, status: 'action_required', status_detail: 'waiting_transfer', external_reference: body.external_reference, kind: 'pix', getMode: 'ok' };
    mp.orders.set(id, o);
    mp.byKey.set(key, id);
    return json(201, orderJson(o));
  }
  const get = url.match(/\/v1\/orders\/([^/]+)$/);
  if (get) {
    const id = decodeURIComponent(get[1]);
    mp.gets.push(id);
    const o = mp.orders.get(id);
    if (!o) return json(404, { errors: [{ code: 'not_found' }] });
    if (o.getMode === 'network') throw new TypeError('fetch failed');
    if (o.getMode === 500 || o.getMode === 503) return json(o.getMode, { errors: [{ code: 'internal_error' }] });
    if (o.getMode === 404) return json(404, { errors: [{ code: 'not_found' }] });
    return json(200, orderJson(o));
  }
  return json(404, {});
}

let dono: { id: string; username: string };
let accountId: string;
let revenueId: string;
let cpId: string;
const payerPix = { firstName: 'Ana', lastName: 'Lima', email: 'ana@cliente.test', identification: { type: 'CPF', number: '12345678901' } };

async function novaCobranca(): Promise<{ id: string; providerRef: string }> {
  const t = await prisma.receivable.create({
    data: {
      userId: dono.id, unitId: UNIT, customerName: 'Cliente', documentNumber: `FAT-${randomBytes(3).toString('hex')}`, description: 'Serviço',
      issueDate: new Date('2026-10-01'), dueDate: new Date('2026-10-30'), amountCents: 10000n, receivedCents: 0n, revenueAccountId: revenueId,
      counterpartyId: cpId, status: 'OPEN',
    },
  });
  const r = await request(app).post(`/api/receivables/${t.id}/charges`).set(authHeader(dono)).send({ unitId: UNIT, kind: 'PIX', payer: payerPix });
  expect(r.status).toBe(201);
  return { id: r.body.data.id, providerRef: r.body.data.providerRef };
}
const row = (id: string) => prisma.collectionCharge.findUniqueOrThrow({ where: { id } });
const getsDe = (ref: string) => mp.gets.filter((g) => g === ref).length;
/** O backoff é provado sem esperar: vence o relógio da cobrança no banco (o serviço lê `nextPollAt` do banco). */
const vencerBackoff = (id: string) => prisma.collectionCharge.update({ where: { id }, data: { nextPollAt: new Date(Date.now() - 1000) } });
const poll = () => getFactory().getCollectionChargeService().pollPending();

describe('Onda 4 / 4.3 — pollPending: 4xx definitivo não reenfileira para sempre, 5xx tem backoff (SQLite real)', () => {
  const spies: jest.SpyInstance[] = [];
  const errorLogs: string[] = [];

  beforeAll(async () => {
    pushTestSchema();
    process.env.PAYMENT_CREDENTIAL_KEYS = `1:${randomBytes(32).toString('base64')}`;
    process.env.PAYMENT_CREDENTIAL_KEY_ACTIVE = '1';
    dono = await prisma.user.create({ data: { name: 'f5pr', username: 'f5-pollres', email: 'f5pollres@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    const folha = await prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code: '1.1.9', name: 'Saldo MP', nature: 'Asset', acceptsEntries: true } });
    revenueId = (await prisma.account.create({ data: { userId: dono.id, unitId: UNIT, code: '3.1.1', name: 'Receita', nature: 'Revenue', acceptsEntries: true } })).id;
    cpId = (await prisma.counterparty.create({ data: { userId: dono.id, unitId: UNIT, type: 'CUSTOMER', name: 'Cliente', nameNormalized: 'cliente', taxId: '12345678901' } })).id;
    const cfg = { provider: 'MERCADO_PAGO', label: 'MP', config: { provider: 'MERCADO_PAGO', credentialSource: 'OWN' } };
    accountId = (await request(app).post('/api/payment-accounts').set(authHeader(dono)).send({ unitId: UNIT, glAccountId: folha.id, ...cfg })).body.data.id;
    await request(app).put(`/api/payment-accounts/${accountId}/credential`).set(authHeader(dono)).send({ unitId: UNIT, accessToken: TOKEN, webhookSecret: SECRET });
    for (const m of ['log', 'info', 'warn', 'debug'] as const) spies.push(jest.spyOn(console, m).mockImplementation(() => {}));
    spies.push(jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { errorLogs.push(JSON.stringify(args)); }));
  }, 120000);
  beforeEach(() => {
    mp.gets = [];
    spies.push(jest.spyOn(global, 'fetch').mockImplementation(fakeFetch as typeof fetch));
  });
  afterEach(() => spies.pop()?.mockRestore());
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    delete process.env.PAYMENT_CREDENTIAL_KEYS;
    delete process.env.PAYMENT_CREDENTIAL_KEY_ACTIVE;
    await prisma.$disconnect();
  });

  it('5xx do provedor: a cobrança continua PENDING, o tick seguinte NÃO re-consulta (backoff) e, vencido o backoff e o MP de volta, ela é atualizada e zera', async () => {
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 503;

    const s1 = await poll();
    expect(s1.failed).toBe(1);
    const aposFalha = await row(c.id);
    expect(aposFalha.status).toBe('PENDING');
    expect(aposFalha.pollAttempts).toBe(1);
    expect(aposFalha.nextPollAt!.getTime()).toBeGreaterThan(Date.now());
    expect(aposFalha.pollLastError).toContain('503');
    const gets1 = getsDe(c.providerRef);
    expect(gets1).toBeGreaterThanOrEqual(1);

    await poll(); // dentro do backoff: nem chega ao provedor
    expect(getsDe(c.providerRef)).toBe(gets1);

    await vencerBackoff(c.id);
    await poll();
    expect(getsDe(c.providerRef)).toBeGreaterThan(gets1);
    expect((await row(c.id)).pollAttempts).toBe(2);

    // o provedor volta e diz que foi pago: aplica, e o controle de retentativa zera
    const o = mp.orders.get(c.providerRef)!;
    o.getMode = 'ok'; o.status = 'processed'; o.status_detail = 'accredited';
    await vencerBackoff(c.id);
    const s3 = await poll();
    expect(s3.refreshed).toBeGreaterThanOrEqual(1);
    const fim = await row(c.id);
    expect(fim.status).toBe('PAID');
    expect(fim.pollAttempts).toBe(0);
    expect(fim.nextPollAt).toBeNull();
    expect(fim.pollLastError).toBeNull();
  });

  it('falha de rede (fetch lança) também é transitória: PENDING, com backoff', async () => {
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 'network';
    await poll();
    const r = await row(c.id);
    expect(r).toMatchObject({ status: 'PENDING', pollAttempts: 1 });
    const gets1 = getsDe(c.providerRef);
    await poll();
    expect(getsDe(c.providerRef)).toBe(gets1);
  });

  it('4xx definitivo (404) repetido: no 3º o job desiste e alerta, a cobrança segue PENDING e VIVA; um webhook válido a reabilita', async () => {
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 404;

    for (let i = 1; i <= 2; i += 1) {
      await poll();
      const r = await row(c.id);
      expect(r).toMatchObject({ status: 'PENDING', pollAttempts: i });
      await vencerBackoff(c.id);
    }
    const s3 = await poll();
    expect(s3.failed).toBeGreaterThanOrEqual(1);
    expect(s3.abandoned).toBe(1);
    expect((await row(c.id)).pollGaveUpAt).toBeNull(); // só marca depois que o alerta sai
    await getFactory().getCollectionChargeService().confirmarDesistenciaDePoll(s3.abandonedIds!);
    const r = await row(c.id);
    expect(r.status).toBe('PENDING'); // NÃO vira FAILED: o índice de uma-viva-por-título continua segurando o título
    expect(r.pollGaveUpAt).not.toBeNull();
    expect(r.pollAttempts).toBe(3);
    expect(await prisma.auditEvent.count({ where: { eventType: 'collection_charge.failed', targetId: c.id } })).toBe(0);
    expect(errorLogs.some((l) => l.includes('collection_charge_poll') && l.includes(c.id))).toBe(true);

    const antes = getsDe(c.providerRef);
    await poll();
    await poll();
    expect(getsDe(c.providerRef)).toBe(antes); // abandonada pelo job: nunca mais consultada por ele

    // o provedor responde de novo e manda o webhook: o estado entra e a desistência é limpa
    const o = mp.orders.get(c.providerRef)!;
    o.getMode = 'ok'; o.status = 'processed'; o.status_detail = 'accredited';
    const ts = String(Date.now());
    const { createHmac } = await import('node:crypto');
    const sig = `ts=${ts},v1=${createHmac('sha256', SECRET).update(`id:${c.providerRef};request-id:req-2;ts:${ts};`).digest('hex')}`;
    const w = await request(app)
      .post(`/api/payment-collection/webhook/MERCADO_PAGO/${accountId}?data.id=${c.providerRef}&type=order`)
      .set('x-signature', sig)
      .set('x-request-id', 'req-2')
      .send({ action: 'order.processed', type: 'order', data: { id: c.providerRef } });
    expect(w.status).toBe(200);
    const fim = await row(c.id);
    expect(fim.status).toBe('PAID');
    expect(fim.pollGaveUpAt).toBeNull();
    expect(fim.pollAttempts).toBe(0);
  });

  it('5xx, 5xx e depois 404: o abandono conta só 4xx definitivo — 5xx não soma, então NÃO abandona (guarda do 1º 404)', async () => {
    const c = await novaCobranca();
    const o = mp.orders.get(c.providerRef)!;
    o.getMode = 503;
    await poll();
    await vencerBackoff(c.id);
    await poll();
    expect((await row(c.id)).pollAttempts).toBe(2);
    await vencerBackoff(c.id);

    o.getMode = 404;
    const s3 = await poll();
    expect(s3.abandoned).toBeUndefined();
    const r = await row(c.id);
    expect(r.status).toBe('PENDING');
    expect(r.pollGaveUpAt).toBeNull(); // 3 falhas seguidas, mas só 1 é 4xx definitivo
    expect(r.nextPollAt!.getTime()).toBeGreaterThan(Date.now()); // segue em backoff, não abandonada
  });

  it('404, 404, 5xx: o 5xx interrompe a sequência de 4xx definitivos (reinicia a contagem) — só 3 seguidos abandonam', async () => {
    const c = await novaCobranca();
    const o = mp.orders.get(c.providerRef)!;
    // 404, 404, 503, 404, 404: nunca 3 definitivos seguidos
    for (const modo of [404, 404, 503, 404, 404] as const) {
      o.getMode = modo;
      const s = await poll();
      expect(s.abandoned).toBeUndefined();
      expect((await row(c.id)).pollGaveUpAt).toBeNull();
      await vencerBackoff(c.id);
    }
    // o 3º 404 seguido (4º, 5º e este) abandona
    o.getMode = 404;
    const s = await poll();
    expect(s.abandoned).toBe(1);
    await getFactory().getCollectionChargeService().confirmarDesistenciaDePoll(s.abandonedIds!);
    const r = await row(c.id);
    expect(r.pollGaveUpAt).not.toBeNull();
    expect(r.status).toBe('PENDING');
  });

  it('a cobrança que falha não impede a sadia de ser atualizada no mesmo tick', async () => {
    const ruim = await novaCobranca();
    const boa = await novaCobranca();
    mp.orders.get(ruim.providerRef)!.getMode = 500;
    const o = mp.orders.get(boa.providerRef)!;
    o.status = 'processed'; o.status_detail = 'accredited';
    await poll();
    expect((await row(boa.id)).status).toBe('PAID');
    expect((await row(ruim.id)).status).toBe('PENDING');
  });

  it('webhook com a re-consulta falhando (5xx) responde 200 e a cobrança fica para o job — que a re-consulta com backoff', async () => {
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 500;
    const ts = String(Date.now());
    const { createHmac } = await import('node:crypto');
    const sig = `ts=${ts},v1=${createHmac('sha256', SECRET).update(`id:${c.providerRef};request-id:req-1;ts:${ts};`).digest('hex')}`;
    const r = await request(app)
      .post(`/api/payment-collection/webhook/MERCADO_PAGO/${accountId}?data.id=${c.providerRef}&type=order`)
      .set('x-signature', sig)
      .set('x-request-id', 'req-1')
      .send({ action: 'order.processed', type: 'order', data: { id: c.providerRef } });
    expect(r.status).toBe(200);
    expect((await row(c.id)).status).toBe('PENDING');

    // o MP volta e diz pago: o job (sem backoff gravado pelo webhook) a atualiza
    const o = mp.orders.get(c.providerRef)!;
    o.getMode = 'ok'; o.status = 'processed'; o.status_detail = 'accredited';
    await poll();
    expect((await row(c.id)).status).toBe('PAID');
  });

  it('lacuna L-20261125-120205-670c — webhook fora do ar no abandono: o alerta é reemitido no tick seguinte e a desistência só é marcada depois da entrega', async () => {
    // só a cobrança deste caso fica no job: as dos casos anteriores sairiam no mesmo alerta agregado
    await prisma.collectionCharge.updateMany({ data: { deletedAt: new Date() } });
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 404;
    for (let i = 1; i <= 2; i += 1) {
      await poll();
      await vencerBackoff(c.id);
    }

    const WEBHOOK = 'https://alerts.example.com/hook';
    const anterior = process.env.ALERT_WEBHOOK_URL;
    process.env.ALERT_WEBHOOK_URL = WEBHOOK;
    let webhookStatus = 500;
    const alertas: Record<string, unknown>[] = [];
    jest.spyOn(global, 'fetch').mockImplementation((async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input) !== WEBHOOK) return fakeFetch(input, init);
      alertas.push(JSON.parse(String(init!.body)));
      return json(webhookStatus, {});
    }) as typeof fetch);
    // scheduler, serviço e repositório reais: só o transporte é simulado
    const scheduler = new CollectionChargePollScheduler({ log: { event: jest.fn() } });
    const tick = async () => {
      await scheduler.runOnce();
      await new Promise((resolve) => setImmediate(resolve)); // drena a entrega
    };
    try {
      await tick(); // 3º 404: o job desiste; o webhook responde 500
      expect(alertas).toHaveLength(1);
      expect(alertas[0]).toMatchObject({ source: 'collection_charge_poll', event: 'reconcile_summary', abandoned: 1 });

      await vencerBackoff(c.id);
      await tick(); // tick seguinte, webhook ainda fora: o alerta precisa sair de novo
      expect(alertas).toHaveLength(2);
      expect((await row(c.id)).pollGaveUpAt).toBeNull();

      webhookStatus = 200;
      await vencerBackoff(c.id);
      await tick(); // entregue: agora sim a desistência é marcada
      expect(alertas).toHaveLength(3);
      expect((await row(c.id)).pollGaveUpAt).not.toBeNull();

      const gets = getsDe(c.providerRef);
      await vencerBackoff(c.id);
      await tick(); // já avisado: nem consulta nem realerta
      expect(alertas).toHaveLength(3);
      expect(getsDe(c.providerRef)).toBe(gets);
    } finally {
      if (anterior === undefined) delete process.env.ALERT_WEBHOOK_URL;
      else process.env.ALERT_WEBHOOK_URL = anterior;
    }
  });

  const cobrar = (receivableId: string) =>
    request(app).post(`/api/receivables/${receivableId}/charges`).set(authHeader(dono)).send({ unitId: UNIT, kind: 'PIX', payer: payerPix });
  const cancelar = (id: string) => request(app).post(`/api/collection-charges/${id}/cancel`).set(authHeader(dono)).send({ unitId: UNIT });
  const pagarNoProvedor = async (c: { providerRef: string }) => {
    const o = mp.orders.get(c.providerRef)!;
    o.status = 'processed'; o.status_detail = 'accredited';
    await poll();
  };

  it('lacuna 3894: título com cobrança PAID e sem baixa ⇒ 409 RECEIVABLE_PAID_AT_PROVIDER, sem cobrar de novo; dada a baixa, o resto pode ser cobrado', async () => {
    const c = await novaCobranca();
    await pagarNoProvedor(c);
    const { status, receivableId } = await row(c.id);
    expect(status).toBe('PAID');

    const r = await cobrar(receivableId);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('RECEIVABLE_PAID_AT_PROVIDER');
    expect(JSON.stringify(r.body)).toMatch(/Pagamento aprovado em \d{2}\/\d{2}\/\d{4}\. A baixa ainda não ocorreu: sai na conciliação\./);
    expect(await prisma.collectionCharge.count({ where: { receivableId } })).toBe(1);

    // baixa do valor pago e um saldo que sobrou: a trava não prende o título
    await prisma.receivableReceipt.create({
      data: { userId: dono.id, unitId: UNIT, receivableId, amountCents: 10000n, method: 'ProviderBalance', receivedAt: new Date('2026-12-01'), status: 'ACTIVE' },
    });
    await prisma.receivable.update({ where: { id: receivableId }, data: { amountCents: 12000n, receivedCents: 10000n, status: 'PARTIALLY_RECEIVED' } });
    const resto = await cobrar(receivableId);
    expect(resto.status).toBe(201);
    expect(resto.body.data.amountCents).toBe('2000');
  });

  it('lacuna 8680: provedor não reconhece a cobrança (404 ao cancelar e ao consultar) ⇒ espera o vencimento e então libera o título', async () => {
    const c = await novaCobranca();
    mp.orders.get(c.providerRef)!.getMode = 404;
    const { receivableId } = await row(c.id);

    const antes = await cancelar(c.id);
    expect(antes.status).toBe(409);
    expect(antes.body.code).toBe('CHARGE_UNKNOWN_AT_PROVIDER');
    expect((await row(c.id)).status).toBe('PENDING'); // ainda pagável: o título segue preso

    await prisma.collectionCharge.update({ where: { id: c.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const depois = await cancelar(c.id);
    expect(depois.status).toBe(200);
    expect(await row(c.id)).toMatchObject({ status: 'CANCELLED', cancelledById: dono.id });
    expect(await prisma.auditEvent.count({ where: { eventType: 'collection_charge.cancelled', targetId: c.id } })).toBe(1);
    expect((await cobrar(receivableId)).status).toBe(201);
  });

  it('lacuna 8680: 404 ao cancelar, mas a consulta acha a cobrança ⇒ vale o estado do provedor (PAID), nunca CANCELLED', async () => {
    const c = await novaCobranca();
    const o = mp.orders.get(c.providerRef)!;
    o.status = 'processed'; o.status_detail = 'accredited';
    await prisma.collectionCharge.update({ where: { id: c.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await cancelar(c.id)).status).toBe(200);
    expect((await row(c.id)).status).toBe('PAID');
  });

  it('lacuna 7eb4: com mais cobranças que o teto do tick, a fila anda em rodízio; conta parada não ocupa lugar nela', async () => {
    await prisma.collectionCharge.updateMany({ data: { deletedAt: new Date() } });
    const cs = [await novaCobranca(), await novaCobranca(), await novaCobranca()];
    const original = CollectionChargeRepository.prototype.findPollable;
    const teto = jest
      .spyOn(CollectionChargeRepository.prototype, 'findPollable')
      .mockImplementation(function (this: CollectionChargeRepository, antigas: Date, agora: Date) { return original.call(this, antigas, agora, 2); });
    const consultas = () => cs.map((c) => getsDe(c.providerRef));
    try {
      expect((await poll()).scanned).toBe(2);
      expect(consultas()).toEqual([1, 1, 0]);
      await poll();
      expect(consultas()).toEqual([2, 1, 1]); // a nunca consultada primeiro, depois a mais antiga
      await poll();
      expect(consultas()).toEqual([2, 2, 2]);

      await prisma.paymentAccount.update({ where: { id: accountId }, data: { status: 'CREDENTIAL_INVALID' } });
      expect((await poll()).scanned).toBe(0);
    } finally {
      teto.mockRestore();
      await prisma.paymentAccount.update({ where: { id: accountId }, data: { status: 'ACTIVE' } });
    }
  });
});
