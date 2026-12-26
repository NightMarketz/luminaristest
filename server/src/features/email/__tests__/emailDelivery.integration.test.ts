/**
 * Porta de e-mail (BE-INCR-RECUPERAR-SENHA, itens 4 a 10; critérios 19, 20, 22 a 24). SQLite real.
 * O transporte é sempre um dublê: nada sai da máquina.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, disconnectDb } from '@test/helpers';
import type { SendEmailRequest } from '../dtos/EmailDto';
import { EmailMessageRepository } from '../repositories/EmailMessageRepository';
import { EmailDeliveryService, type EmailScope } from '../services/EmailDeliveryService';
import { renderEmail } from '../domain/templates';
import { GmailApiTransport } from '../services/GmailApiTransport';
import { NullMailTransport, type MailMessage, type MailSendOutcome, type MailTransport } from '../services/MailTransport';

const SCOPE: EmailScope = { ownerUserId: 'owner-1', requestedBy: 'SYSTEM' };
const ADDRESS = 'pessoa@example.com';

class FakeTransport implements MailTransport {
  public readonly sent: MailMessage[] = [];
  public reply: () => Promise<MailSendOutcome> = async () => ({ ok: true, providerMessageId: `p-${this.sent.length}` });
  public async send(message: MailMessage): Promise<MailSendOutcome> {
    this.sent.push(message);
    return this.reply();
  }
}

let seq = 0;
function notice(overrides: Partial<SendEmailRequest> = {}): SendEmailRequest {
  return {
    sender: 'PLATFORM',
    purpose: 'PASSWORD_CHANGED_NOTICE',
    idempotencyKey: `pwd-changed:${++seq}`,
    to: [ADDRESS],
    templateKey: 'password-changed-notice',
    locale: 'pt',
    vars: { changedAt: '23/12/2026 10:00' },
    attachmentJobIds: [],
    ...overrides,
  };
}

function port(transport: MailTransport = new FakeTransport(), now?: () => Date) {
  return new EmailDeliveryService(new EmailMessageRepository(), transport, { now });
}
/** Relógio parado: o ciclo não gasta tempo, e a hora esperada é exata. */
const stopped = (instant = new Date()) => () => instant;
const row = (id: string) => prisma.emailMessage.findUniqueOrThrow({ where: { id } });

beforeAll(() => pushTestSchema());
afterEach(async () => {
  await prisma.emailMessage.deleteMany();
});
afterAll(() => disconnectDb());

describe('enqueue (item 5)', () => {
  it('grava QUEUED com o corpo pronto e não envia', async () => {
    const transport = new FakeTransport();
    const result = await port(transport).enqueue(SCOPE, notice({ contactRef: { kind: 'USER', id: 'u1' } }));

    expect(result.status).toBe('QUEUED');
    expect(await row(result.messageId)).toMatchObject({
      userId: 'owner-1', sender: 'PLATFORM', purpose: 'PASSWORD_CHANGED_NOTICE', status: 'QUEUED', transient: false,
      recipients: JSON.stringify([ADDRESS]), requestedBy: 'SYSTEM', contactRefKind: 'USER', contactRefId: 'u1',
      attempts: 0, claimedAt: null,
    });
    expect(JSON.parse((await row(result.messageId)).body as string).text).toContain('23/12/2026 10:00');
    expect(transport.sent).toHaveLength(0);
  });

  it('chave repetida, em série: DUPLICATE com o mesmo messageId e uma linha só', async () => {
    const service = port();
    const request = notice();
    const first = await service.enqueue(SCOPE, request);
    const second = await service.enqueue(SCOPE, request);

    expect(second).toEqual({ messageId: first.messageId, status: 'DUPLICATE' });
    expect(await prisma.emailMessage.count()).toBe(1);
  });

  it('chave repetida, em paralelo: um QUEUED, o resto DUPLICATE do mesmo id', async () => {
    const service = port();
    const request = notice();
    const results = await Promise.all(Array.from({ length: 5 }, () => service.enqueue(SCOPE, request)));

    expect(results.filter((r) => r.status === 'QUEUED')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'DUPLICATE')).toHaveLength(4);
    expect(new Set(results.map((r) => r.messageId)).size).toBe(1);
  });

  it('a mesma chave de outro dono é outra mensagem', async () => {
    const service = port();
    const request = notice();
    const a = await service.enqueue(SCOPE, request);
    const b = await service.enqueue({ ...SCOPE, ownerUserId: 'owner-2' }, request);
    expect(b.status).toBe('QUEUED');
    expect(b.messageId).not.toBe(a.messageId);
  });

  it('dentro da transação do chamador: repetida não derruba a transação, e o rollback não deixa linha', async () => {
    const service = port();
    const request = notice();
    await service.enqueue(SCOPE, request);
    const inside = await prisma.$transaction(async (tx) => {
      const dup = await service.enqueue(SCOPE, request, tx);
      const fresh = await service.enqueue(SCOPE, notice(), tx);
      return [dup.status, fresh.status];
    });
    expect(inside).toEqual(['DUPLICATE', 'QUEUED']);

    const rolled = notice();
    await expect(
      prisma.$transaction(async (tx) => {
        await service.enqueue(SCOPE, rolled, tx);
        throw new Error('desfaz');
      }),
    ).rejects.toThrow('desfaz');
    expect(await prisma.emailMessage.count({ where: { idempotencyKey: rolled.idempotencyKey } })).toBe(0);
  });

  it('TENANT: 400 tenant_mailbox_not_connected, nada gravado', async () => {
    await expect(
      port().enqueue(SCOPE, notice({ sender: 'TENANT', purpose: 'DATA_ALERT' })),
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'tenant_mailbox_not_connected' });
    expect(await prisma.emailMessage.count()).toBe(0);
  });

  it('par errado e endereço inválido: erro de programação sem o endereço na mensagem', async () => {
    const service = port();
    for (const request of [notice({ sender: 'TENANT' }), notice({ to: ['segredo-sem-arroba'] })]) {
      const error = await service.enqueue(SCOPE, request).then(() => null, (e: Error) => e);
      expect(error?.constructor).toBe(Error);
      expect(error?.message).toMatch(/^Pedido de e-mail inválido: (sender|to\.0)$/);
      expect(error?.message).not.toContain('segredo');
      expect(error?.message).not.toContain(ADDRESS);
    }
    expect(await prisma.emailMessage.count()).toBe(0);
  });
});

describe('link de senha nunca entra na fila gravada (escolha 2)', () => {
  it('enqueue com PASSWORD_RESET: erro de programação sem o link, e nenhuma linha', async () => {
    const link = 'https://app.example/trocar-senha#segredo';
    const request = notice({ purpose: 'PASSWORD_RESET', templateKey: 'password-reset', vars: { link } });
    const error = await port().enqueue(SCOPE, request).then(() => null, (e: Error) => e);

    expect(error?.message).toBe('Link de senha não pode ser gravado: use reserveTransient e sendNow.');
    expect(await prisma.emailMessage.count()).toBe(0);
  });
});

describe('assumir o envio (item 7)', () => {
  const repo = new EmailMessageRepository();
  const NOW = new Date('2026-12-23T12:00:00.000Z');
  const DAY = 24 * 60 * 60 * 1000;
  const quota = { since: new Date(NOW.getTime() - DAY), platformCap: 40, resetCap: 30 };

  /** Linhas já assumidas, escritas pelo cliente Prisma: o SQL do teto precisa ler o mesmo formato de data. */
  async function claimedRows(n: number, purpose: string, claimedAt = new Date(NOW.getTime() - 60_000)) {
    await prisma.emailMessage.createMany({
      data: Array.from({ length: n }, () => ({
        userId: 'owner-x', sender: 'PLATFORM', purpose, idempotencyKey: `seed:${++seq}`, recipients: '[]',
        templateKey: 'x', locale: 'pt', status: 'SENT', claimedAt,
      })),
    });
  }
  async function queued(purpose: string): Promise<string> {
    const created = await repo.create({
      userId: 'owner-1', sender: 'PLATFORM', purpose, idempotencyKey: `q:${++seq}`, recipients: '[]',
      templateKey: 'x', locale: 'pt', transient: false, body: null, contactRefKind: null, contactRefId: null,
      requestedBy: 'SYSTEM',
    });
    return created!.id;
  }

  it('QUEUED vira SENDING com claimedAt e uma tentativa; a segunda vez não muda nada', async () => {
    const id = await queued('PASSWORD_CHANGED_NOTICE');
    expect(await repo.claim(id, NOW, quota)).toBe(true);
    expect(await row(id)).toMatchObject({ status: 'SENDING', claimedAt: NOW, attempts: 1 });
    expect(await repo.claim(id, NOW, quota)).toBe(false);
    expect((await row(id)).attempts).toBe(1);
  });

  it('dois ao mesmo tempo sobre a mesma linha: um assume', async () => {
    const id = await queued('PASSWORD_CHANGED_NOTICE');
    const claims = await Promise.all(Array.from({ length: 6 }, () => repo.claim(id, NOW, quota)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it('30 links em 24 h: o 31º não é assumido; o aviso ainda é; a 41ª de qualquer tipo não', async () => {
    await claimedRows(30, 'PASSWORD_RESET');
    expect(await repo.claim(await queued('PASSWORD_RESET'), NOW, quota)).toBe(false);
    expect(await repo.claim(await queued('PASSWORD_CHANGED_NOTICE'), NOW, quota)).toBe(true);
    await claimedRows(9, 'RECOVERY_PHONE_NOTICE');
    expect(await repo.claim(await queued('PASSWORD_CHANGED_NOTICE'), NOW, quota)).toBe(false);
    expect(await repo.claim(await queued('PASSWORD_RESET'), NOW, quota)).toBe(false);
  });

  it('aviso de telefone só usa a sobra do teto (40 - 30): o 11º não é assumido; link e outro aviso ainda são', async () => {
    await claimedRows(9, 'RECOVERY_PHONE_NOTICE');
    expect(await repo.claim(await queued('RECOVERY_PHONE_NOTICE'), NOW, quota)).toBe(true);
    expect(await repo.claim(await queued('RECOVERY_PHONE_NOTICE'), NOW, quota)).toBe(false);
    expect(await repo.claim(await queued('PASSWORD_RESET'), NOW, quota)).toBe(true);
    expect(await repo.claim(await queued('PASSWORD_CHANGED_NOTICE'), NOW, quota)).toBe(true);
  });

  it('teto menor que a parte do link: a sobra é 1, nunca 0 nem negativa', async () => {
    const small = { ...quota, platformCap: 20 };
    expect(await repo.claim(await queued('RECOVERY_PHONE_NOTICE'), NOW, small)).toBe(true);
    expect(await repo.claim(await queued('RECOVERY_PHONE_NOTICE'), NOW, small)).toBe(false);
    expect(await repo.claim(await queued('PASSWORD_RESET'), NOW, small)).toBe(true);
  });

  it('a janela é móvel: o que foi assumido há mais de 24 h não conta', async () => {
    await claimedRows(40, 'PASSWORD_RESET', new Date(NOW.getTime() - DAY - 1000));
    expect(await repo.claim(await queued('PASSWORD_RESET'), NOW, quota)).toBe(true);
  });

  it('teto por concorrência: com 39 assumidas, 8 linhas diferentes ao mesmo tempo deixam passar 1', async () => {
    await claimedRows(39, 'PASSWORD_CHANGED_NOTICE');
    const ids = await Promise.all(Array.from({ length: 8 }, () => queued('PASSWORD_CHANGED_NOTICE')));
    const claims = await Promise.all(ids.map((id) => repo.claim(id, NOW, quota)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it('nova tentativa da mesma mensagem não gasta vaga a mais', async () => {
    await claimedRows(39, 'PASSWORD_CHANGED_NOTICE');
    const id = await queued('PASSWORD_CHANGED_NOTICE');
    expect(await repo.claim(id, NOW, quota)).toBe(true);
    await prisma.emailMessage.update({ where: { id }, data: { status: 'QUEUED' } });
    expect(await repo.claim(id, NOW, quota)).toBe(true);
  });

  it('failIfDue só mexe em linha QUEUED vencida e apaga o corpo', async () => {
    const id = await queued('PASSWORD_RESET');
    await prisma.emailMessage.update({ where: { id }, data: { body: '{}' } });
    await prisma.emailMessage.update({ where: { id }, data: { nextAttemptAt: new Date(NOW.getTime() + 1000) } });
    expect(await repo.claim(id, NOW, quota)).toBe(false);
    expect(await repo.failIfDue(id, NOW, 'platform_quota_instance')).toBe(false);
    await prisma.emailMessage.update({ where: { id }, data: { nextAttemptAt: NOW } });
    expect(await repo.failIfDue(id, NOW, 'platform_quota_instance')).toBe(true);
    expect(await row(id)).toMatchObject({ status: 'FAILED', failureType: 'platform_quota_instance', body: null });
    expect(await repo.failIfDue(id, NOW, 'platform_quota_instance')).toBe(false);
  });
});

const LINK = 'https://app.example.com/users/reset-password#t=segredo-do-link';
function reset(): SendEmailRequest {
  return notice({
    purpose: 'PASSWORD_RESET', templateKey: 'password-reset', idempotencyKey: `pwd:link-${++seq}`, vars: { link: LINK },
  });
}
async function reserve(service: EmailDeliveryService, request = reset()) {
  return prisma.$transaction((tx) => service.reserveTransient(SCOPE, request, tx));
}
const resetBody = () => renderEmail('password-reset', 'pt', { link: LINK });

describe('mensagem transitória: reserveTransient e sendNow (item 6)', () => {
  it('reserva sem corpo; o envio vê a linha SENDING já gravada e o corpo nunca vai ao banco', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const { messageId, status } = await reserve(service);
    expect(status).toBe('QUEUED');
    expect(await row(messageId)).toMatchObject({ status: 'QUEUED', transient: true, body: null });

    const duringSend: unknown[] = [];
    transport.reply = async () => {
      duringSend.push(await row(messageId));
      return { ok: true, providerMessageId: 'gm-1' };
    };
    expect(await service.sendNow(messageId, resetBody())).toEqual({ messageId, status: 'SENT' });

    expect(duringSend[0]).toMatchObject({ status: 'SENDING', body: null });
    expect((duringSend[0] as { claimedAt: Date | null }).claimedAt).not.toBeNull();
    expect(transport.sent).toEqual([{ to: [ADDRESS], ...resetBody() }]);
    expect(await row(messageId)).toMatchObject({ status: 'SENT', providerMessageId: 'gm-1', body: null });
    expect(JSON.stringify(await prisma.emailMessage.findMany())).not.toContain('segredo-do-link');
  });

  it('recusa clara: FAILED, sem volta à fila, e o alerta chamado uma vez (critério 19)', async () => {
    const alerts: string[] = [];
    const service = new EmailDeliveryService(new EmailMessageRepository(), new NullMailTransport(), {
      alert: (type) => alerts.push(type),
    });
    const { messageId } = await reserve(service);
    expect(await service.sendNow(messageId, resetBody())).toEqual({ messageId, status: 'FAILED' });
    expect(await row(messageId)).toMatchObject({
      status: 'FAILED', failureType: 'platform_mail_not_configured', body: null, nextAttemptAt: null,
    });
    expect(alerts).toEqual(['platform_mail_not_configured']);
  });

  it.each([
    ['sem resposta', async (): Promise<MailSendOutcome> => ({ ok: false, kind: 'NO_RESPONSE' })],
    ['o transporte lança', async (): Promise<MailSendOutcome> => { throw new Error(`timeout para ${ADDRESS}`); }],
  ])('%s: UNCERTAIN, e um segundo sendNow não envia', async (_name, reply) => {
    const transport = new FakeTransport();
    transport.reply = reply;
    const service = port(transport);
    const { messageId } = await reserve(service);
    expect((await service.sendNow(messageId, resetBody())).status).toBe('UNCERTAIN');
    expect((await service.sendNow(messageId, resetBody())).status).toBe('DUPLICATE');
    expect(transport.sent).toHaveLength(1);
    expect((await row(messageId)).status).toBe('UNCERTAIN');
  });

  it('dois sendNow ao mesmo tempo sobre a mesma linha: um envio (critério 22)', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const request = reset();
    const [a, b] = await Promise.all([reserve(service, request), reserve(service, request)]);
    expect([a.status, b.status].sort()).toEqual(['DUPLICATE', 'QUEUED']);
    expect(a.messageId).toBe(b.messageId);

    const results = await Promise.all([1, 2].map(() => service.sendNow(a.messageId, resetBody())));
    expect(results.map((r) => r.status).sort()).toEqual(['DUPLICATE', 'SENT']);
    expect(transport.sent).toHaveLength(1);
  });

  it('o 31º link fica FAILED platform_quota_instance; o aviso ainda sai; a 41ª falha (critério 20)', async () => {
    const transport = new FakeTransport();
    const alerts: string[] = [];
    const service = new EmailDeliveryService(new EmailMessageRepository(), transport, {
      alert: (type) => alerts.push(type),
    });
    const send = async (request: SendEmailRequest) => {
      const { messageId } = await reserve(service, request);
      return service.sendNow(messageId, resetBody());
    };
    for (let i = 0; i < 30; i++) expect((await send(reset())).status).toBe('SENT');

    const over = await send(reset());
    expect(over.status).toBe('FAILED');
    expect(await row(over.messageId)).toMatchObject({ failureType: 'platform_quota_instance', claimedAt: null });
    expect(transport.sent).toHaveLength(30);

    for (let i = 0; i < 10; i++) expect((await send(notice())).status).toBe('SENT');
    expect((await send(notice())).status).toBe('FAILED');
    expect(transport.sent).toHaveLength(40);
    expect(alerts).toEqual(['platform_quota_instance', 'platform_quota_instance']);
  }, 30_000);

  it('avisos de telefone no teto: o 11º fica FAILED com alerta, e os 30 links ainda saem', async () => {
    const transport = new FakeTransport();
    const alerts: string[] = [];
    const service = new EmailDeliveryService(new EmailMessageRepository(), transport, {
      alert: (type) => alerts.push(type),
    });
    const send = async (request: SendEmailRequest) => {
      const { messageId } = await reserve(service, request);
      return service.sendNow(messageId, resetBody());
    };
    const phone = () => notice({ purpose: 'RECOVERY_PHONE_NOTICE' });
    for (let i = 0; i < 10; i++) expect((await send(phone())).status).toBe('SENT');

    const over = await send(phone());
    expect(over.status).toBe('FAILED');
    expect(await row(over.messageId)).toMatchObject({ failureType: 'platform_quota_instance', claimedAt: null });
    expect(alerts).toEqual(['platform_quota_instance']);

    for (let i = 0; i < 30; i++) expect((await send(reset())).status).toBe('SENT');
    expect(transport.sent).toHaveLength(40);
  }, 60_000);

  describe('aviso da fila com o teto cheio espera (critério 40)', () => {
    const START = new Date('2026-12-23T12:00:00.000Z');
    const HOUR = 60 * 60_000;
    const at = (hours: number) => new Date(START.getTime() + hours * HOUR);
    async function full() {
      const transport = new FakeTransport();
      const alerts: string[] = [];
      const service = new EmailDeliveryService(new EmailMessageRepository(), transport, {
        alert: (type) => alerts.push(type),
        platformDailyCap: 11,
        resetDailyCap: 10,
        log: { event: jest.fn() },
        now: stopped(),
      });
      const phone = async (createdAt: Date) => {
        const { messageId } = await service.enqueue(SCOPE, notice({ purpose: 'RECOVERY_PHONE_NOTICE' }));
        await prisma.emailMessage.update({ where: { id: messageId }, data: { createdAt } });
        return messageId;
      };
      const first = await phone(at(-1)); // a única vaga do aviso de telefone: 11 - 10
      const waiting = await phone(START);
      await service.dispatchDue(START);
      expect((await row(first)).status).toBe('SENT');
      return { service, transport, alerts, waiting };
    }

    it('fica QUEUED com o corpo e nova tentativa em 1 h, com alerta, sem gastar tentativa', async () => {
      const { transport, alerts, waiting } = await full();
      expect(await row(waiting)).toMatchObject({
        status: 'QUEUED', failureType: 'platform_quota_instance', nextAttemptAt: at(1), attempts: 0, claimedAt: null,
      });
      expect((await row(waiting)).body).not.toBeNull();
      expect(transport.sent).toHaveLength(1);
      expect(alerts).toEqual(['platform_quota_instance']);
    });

    it('sai sozinho quando a janela libera a vaga, uma vez só', async () => {
      const { service, transport, waiting } = await full();
      await service.dispatchDue(at(2));
      expect((await row(waiting)).status).toBe('QUEUED');
      await service.dispatchDue(at(25));
      await service.dispatchDue(at(26));
      expect(await row(waiting)).toMatchObject({ status: 'SENT', attempts: 1, body: null });
      expect(transport.sent).toHaveLength(2);
    });

    it('48 h depois de criado e ainda sem vaga: FAILED, sem corpo, com alerta', async () => {
      const { service, alerts, waiting } = await full();
      await prisma.emailMessage.updateMany({ where: { status: 'SENT' }, data: { claimedAt: at(47) } });
      await service.dispatchDue(at(47.5));
      expect((await row(waiting)).status).toBe('QUEUED');
      await service.dispatchDue(at(49));
      expect(await row(waiting)).toMatchObject({ status: 'FAILED', failureType: 'platform_quota_instance', body: null });
      expect(alerts).toHaveLength(3);
    });

    it('dois ciclos ao mesmo tempo: a mensagem espera, sem envio a mais', async () => {
      const { service, transport, waiting } = await full();
      await Promise.all([service.dispatchDue(at(1)), service.dispatchDue(at(1))]);
      expect(await row(waiting)).toMatchObject({ status: 'QUEUED', nextAttemptAt: at(2) });
      expect(transport.sent).toHaveLength(1);
    });
  });

  it('sendNow em mensagem com corpo gravado ou inexistente: erro de programação, nada enviado', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const { messageId } = await service.enqueue(SCOPE, notice());
    await expect(service.sendNow(messageId, resetBody())).rejects.toThrow('transitória');
    await expect(service.sendNow('nao-existe', resetBody())).rejects.toThrow('transitória');
    expect(transport.sent).toHaveLength(0);
  });
});

const MINUTE = 60_000;
const at = (minutes: number) => new Date(Date.now() + minutes * MINUTE);
const refused = async (): Promise<MailSendOutcome> => ({ ok: false, kind: 'REFUSED', failureType: 'provider_rejected' });
const hang = () => new Promise<MailSendOutcome>(() => undefined);
async function until(condition: () => boolean) {
  while (!condition()) await new Promise((resolve) => setImmediate(resolve));
}

describe('dispatchDue (item 9)', () => {
  it('envia a QUEUED vencida, apaga o corpo e não reenvia no ciclo seguinte', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const { messageId } = await service.enqueue(SCOPE, notice());
    await service.dispatchDue(at(0));
    await service.dispatchDue(at(1));
    expect(transport.sent).toEqual([{ to: [ADDRESS], ...renderEmail('password-changed-notice', 'pt', { changedAt: '23/12/2026 10:00' }) }]);
    expect(await row(messageId)).toMatchObject({ status: 'SENT', body: null, attempts: 1 });
  });

  it('dois despachos ao mesmo tempo sobre a mesma linha: o transporte recebe uma mensagem (critério 22)', async () => {
    const transport = new FakeTransport();
    const request = notice();
    await Promise.all([port(transport).enqueue(SCOPE, request), port(transport).enqueue(SCOPE, request)]);
    const now = at(0);
    await Promise.all([port(transport).dispatchDue(now), port(transport).dispatchDue(now)]);
    expect(transport.sent).toHaveLength(1);
    expect(await prisma.emailMessage.findMany()).toMatchObject([{ status: 'SENT', attempts: 1 }]);
  });

  it('recusa clara: volta a QUEUED com espera de 1, 5 e 30 minutos; a 4ª recusa fecha em FAILED sem corpo', async () => {
    const transport = new FakeTransport();
    transport.reply = refused;
    const service = port(transport, stopped());
    const { messageId } = await service.enqueue(SCOPE, notice());
    let now = at(0);
    for (const [attempt, wait] of [[1, 1], [2, 5], [3, 30]]) {
      await service.dispatchDue(now);
      const nextAttemptAt = new Date(now.getTime() + wait * MINUTE);
      expect(await row(messageId)).toMatchObject({
        status: 'QUEUED', attempts: attempt, failureType: 'provider_rejected', nextAttemptAt,
      });
      expect((await row(messageId)).body).not.toBeNull();
      await service.dispatchDue(new Date(nextAttemptAt.getTime() - 1000));
      expect(transport.sent).toHaveLength(attempt);
      now = nextAttemptAt;
    }
    await service.dispatchDue(now);
    expect(await row(messageId)).toMatchObject({ status: 'FAILED', attempts: 4, body: null, nextAttemptAt: null });
    await service.dispatchDue(new Date(now.getTime() + 600 * MINUTE));
    expect(transport.sent).toHaveLength(4);
  });

  it('queda depois de assumir e antes de chamar o transporte: UNCERTAIN, e nada é enviado', async () => {
    const repo = new EmailMessageRepository();
    const transport = new FakeTransport();
    const { messageId } = await port(transport).enqueue(SCOPE, notice());
    const now = at(0);
    expect(await repo.claim(messageId, now, { since: at(-24 * 60), platformCap: 40, resetCap: 30 })).toBe(true);

    await port(transport).dispatchDue(at(11));
    await port(transport).dispatchDue(at(24 * 60));
    expect(await row(messageId)).toMatchObject({ status: 'UNCERTAIN', body: null });
    expect(transport.sent).toHaveLength(0);
  });

  it('o processo morre com o envio em voo: UNCERTAIN aos 10 min, sem corpo e sem reenvio (critério 23)', async () => {
    const dead = new FakeTransport();
    dead.reply = hang;
    const { messageId } = await port(dead).enqueue(SCOPE, notice());
    void port(dead).dispatchDue(at(0)); // nunca volta: o processo morreu aqui
    await until(() => dead.sent.length === 1);
    expect((await row(messageId)).status).toBe('SENDING');

    const alive = new FakeTransport();
    await port(alive).dispatchDue(at(9));
    expect((await row(messageId)).status).toBe('SENDING');
    await port(alive).dispatchDue(at(11));
    expect(await row(messageId)).toMatchObject({ status: 'UNCERTAIN', body: null, nextAttemptAt: null });
    await port(alive).dispatchDue(at(24 * 60));
    expect(alive.sent).toHaveLength(0);
  });

  it('recusa que chega depois de a linha virar UNCERTAIN não a devolve à fila', async () => {
    let answer!: (outcome: MailSendOutcome) => void;
    const slow = new FakeTransport();
    slow.reply = () => new Promise<MailSendOutcome>((resolve) => { answer = resolve; });
    const { messageId } = await port(slow).enqueue(SCOPE, notice());
    const stuck = port(slow).dispatchDue(at(0));
    await until(() => slow.sent.length === 1);
    await port().dispatchDue(at(11));
    answer({ ok: false, kind: 'REFUSED', failureType: 'provider_rejected' });
    await stuck;
    expect(await row(messageId)).toMatchObject({ status: 'UNCERTAIN', body: null });
  });

  it('transitória QUEUED há mais de 2 min vira transient_lost, sem nunca ter tido corpo (critério 24)', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const { messageId } = await reserve(service);
    await service.dispatchDue(at(1));
    expect(await row(messageId)).toMatchObject({ status: 'QUEUED', body: null });
    await service.dispatchDue(at(3));
    expect(await row(messageId)).toMatchObject({ status: 'FAILED', failureType: 'transient_lost', body: null, claimedAt: null });
    expect((await service.sendNow(messageId, resetBody())).status).toBe('DUPLICATE');
    expect(transport.sent).toHaveLength(0);
  });

  it('volume: 101 na fila saem em dois ciclos, cada uma uma vez', async () => {
    const transport = new FakeTransport();
    const service = new EmailDeliveryService(new EmailMessageRepository(), transport, { platformDailyCap: 500 });
    for (let i = 0; i < 101; i++) await service.enqueue(SCOPE, notice());
    await service.dispatchDue(at(0));
    expect(transport.sent).toHaveLength(100);
    await service.dispatchDue(at(0));
    expect(transport.sent).toHaveLength(101);
    expect(await prisma.emailMessage.count({ where: { status: 'SENT' } })).toBe(101);
  }, 60_000);
});

describe('dispatchDue em ciclo demorado', () => {
  it('a 2ª mensagem conta a hora em que foi assumida: outro ciclo não a dá por perdida com o envio em voo', async () => {
    const transport = new FakeTransport();
    const start = at(0).getTime();
    let clock = start;
    const service = new EmailDeliveryService(new EmailMessageRepository(), transport, { now: () => new Date(clock) });
    await service.enqueue(SCOPE, notice());
    const { messageId } = await service.enqueue(SCOPE, notice());
    transport.reply = async () => {
      if (transport.sent.length === 1) clock += 11 * 60_000; // a 1ª demora 11 min
      else await port(new FakeTransport()).dispatchDue(new Date(clock)); // outro ciclo, com a 2ª em voo
      return { ok: true, providerMessageId: `p-${transport.sent.length}` };
    };

    await service.dispatchDue(new Date(start));

    expect(transport.sent).toHaveLength(2);
    expect(await row(messageId)).toMatchObject({ status: 'SENT', claimedAt: new Date(start + 11 * 60_000) });
  });
});

describe('dispatchDue com lista velha', () => {
  it('a linha recusada e reagendada por outro despacho não sai antes da espera', async () => {
    const transport = new FakeTransport();
    transport.reply = refused;
    const { messageId } = await port(transport).enqueue(SCOPE, notice());
    const stale = await row(messageId);
    const now = at(0);
    await port(transport).dispatchDue(now);

    const late = new EmailMessageRepository();
    late.listDue = async () => [stale];
    await new EmailDeliveryService(late, transport).dispatchDue(now);

    expect(transport.sent).toHaveLength(1);
    expect(await row(messageId)).toMatchObject({ status: 'QUEUED', attempts: 1, failureType: 'provider_rejected' });
  });

  it('assumida com atraso, depois da espera: conta a tentativa que está no banco', async () => {
    const transport = new FakeTransport();
    transport.reply = refused;
    const { messageId } = await port(transport).enqueue(SCOPE, notice());
    const stale = await row(messageId);
    await port(transport).dispatchDue(at(0));

    const late = new EmailMessageRepository();
    late.listDue = async () => [stale];
    const later = at(2);
    await new EmailDeliveryService(late, transport, { now: stopped() }).dispatchDue(later);

    expect(await row(messageId)).toMatchObject({
      status: 'QUEUED', attempts: 2, nextAttemptAt: new Date(later.getTime() + 5 * MINUTE),
    });
  });
});

describe('registro: mail.sent, mail.failed e mail.uncertain (item 16)', () => {
  const PRIVATE = [ADDRESS, '23/12/2026 10:00', renderEmail('password-changed-notice', 'pt', { changedAt: 'x' }).subject];

  function logged(transport: FakeTransport = new FakeTransport()) {
    const log = { event: jest.fn() };
    const service = new EmailDeliveryService(new EmailMessageRepository(), transport, { log });
    const events = () => log.event.mock.calls.map(([level, event, , fields]) => ({ level, event, ...fields }));
    return { service, log, events };
  }
  const base = (messageId: string) => ({ messageId, purpose: 'PASSWORD_CHANGED_NOTICE' });

  it('enviado, recusado (ainda na fila e no fim) e sem resposta: um evento cada, sem dado da pessoa', async () => {
    const transport = new FakeTransport();
    const { service, log, events } = logged(transport);
    const sent = await service.enqueue(SCOPE, notice());
    await service.dispatchDue(new Date());

    transport.reply = async () => ({ ok: false, kind: 'REFUSED', failureType: 'provider_rejected' });
    const refused = await service.enqueue(SCOPE, notice());
    await service.dispatchDue(new Date());

    transport.reply = async () => ({ ok: false, kind: 'NO_RESPONSE' });
    const silent = await service.enqueue(SCOPE, notice());
    await service.dispatchDue(new Date());

    expect(events()).toEqual([
      { level: 'info', event: 'mail.sent', ...base(sent.messageId) },
      { level: 'warn', event: 'mail.failed', ...base(refused.messageId), failureType: 'provider_rejected', status: 'QUEUED' },
      { level: 'warn', event: 'mail.uncertain', ...base(silent.messageId) },
    ]);
    for (const text of PRIVATE) expect(JSON.stringify(log.event.mock.calls)).not.toContain(text);
  });

  it('o que o ciclo fecha sozinho também é registrado: perdido em SENDING, transitória perdida e teto', async () => {
    const { service, events } = logged();
    const stale = await service.enqueue(SCOPE, notice());
    await new EmailMessageRepository().claim(stale.messageId, new Date(Date.now() - 11 * 60_000), {
      since: new Date(0), platformCap: 40, resetCap: 30,
    });
    const lost = await prisma.$transaction((tx) => service.reserveTransient(SCOPE, notice(), tx));
    await service.dispatchDue(new Date(Date.now() + 3 * 60_000));

    const full = new EmailDeliveryService(new EmailMessageRepository(), new FakeTransport(), {
      platformDailyCap: 0, log: { event: jest.fn() },
    });
    const over = await service.enqueue(SCOPE, notice());
    await full.dispatchDue(new Date());

    expect(events()).toEqual([
      { level: 'warn', event: 'mail.uncertain', ...base(stale.messageId) },
      { level: 'warn', event: 'mail.failed', ...base(lost.messageId), failureType: 'transient_lost', status: 'FAILED' },
    ]);
    const quota = (full as unknown as { log: { event: jest.Mock } }).log.event.mock.calls;
    expect(quota).toEqual([
      ['warn', 'mail.failed', 'email delivery', { ...base(over.messageId), failureType: 'platform_quota_instance', status: 'QUEUED' }],
    ]);
  });

  it('link de senha com o provedor no limite: FAILED platform_quota_provider, sem nova tentativa, com alerta (critério 21)', async () => {
    let sends = 0;
    const gmail = new GmailApiTransport(
      { clientId: 'cliente', clientSecret: 'segredo', refreshToken: 'renovacao', from: 'envios@example.com' },
      {
        fetch: (async (url: unknown) => {
          if (String(url).includes('token')) {
            return new Response(JSON.stringify({ access_token: 'acesso', expires_in: 3599 }), { status: 200 });
          }
          sends += 1;
          return new Response('{}', { status: 429 });
        }) as unknown as typeof fetch,
      },
    );
    const alert = jest.fn();
    const service = new EmailDeliveryService(new EmailMessageRepository(), gmail, { alert, log: { event: jest.fn() } });
    const vars = { link: 'https://app.example.com/users/reset-password#t=abc' };
    const reserved = await prisma.$transaction((tx) =>
      service.reserveTransient(SCOPE, notice({ purpose: 'PASSWORD_RESET', templateKey: 'password-reset', vars }), tx),
    );
    await expect(service.sendNow(reserved.messageId, renderEmail('password-reset', 'pt', vars))).resolves.toEqual({
      messageId: reserved.messageId, status: 'FAILED',
    });
    await service.dispatchDue(new Date(Date.now() + 3_600_000));

    expect(sends).toBe(1);
    expect(await row(reserved.messageId)).toMatchObject({ status: 'FAILED', failureType: 'platform_quota_provider', body: null });
    expect(alert).toHaveBeenCalledWith('platform_quota_provider', reserved.messageId, undefined);
  });
});
