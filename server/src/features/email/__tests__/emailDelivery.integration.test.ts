/**
 * Porta de e-mail (BE-INCR-RECUPERAR-SENHA, itens 4 a 10; critérios 19, 20, 22 a 24). SQLite real.
 * O transporte é sempre um dublê: nada sai da máquina.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, disconnectDb } from '@test/helpers';
import type { SendEmailRequest } from '../dtos/EmailDto';
import { EmailMessageRepository } from '../repositories/EmailMessageRepository';
import { EmailDeliveryService, type EmailScope } from '../services/EmailDeliveryService';
import { renderEmail } from '../templates';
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

function port(transport: MailTransport = new FakeTransport()) {
  return new EmailDeliveryService(new EmailMessageRepository(), transport);
}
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

  it('failIfQueued só mexe em linha QUEUED e apaga o corpo', async () => {
    const id = await queued('PASSWORD_RESET');
    await prisma.emailMessage.update({ where: { id }, data: { body: '{}' } });
    expect(await repo.failIfQueued(id, 'platform_quota_instance')).toBe(true);
    expect(await row(id)).toMatchObject({ status: 'FAILED', failureType: 'platform_quota_instance', body: null });
    expect(await repo.failIfQueued(id, 'platform_quota_instance')).toBe(false);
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
      return { messageId, ...(await service.sendNow(messageId, resetBody())) };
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

  it('sendNow em mensagem com corpo gravado ou inexistente: erro de programação, nada enviado', async () => {
    const transport = new FakeTransport();
    const service = port(transport);
    const { messageId } = await service.enqueue(SCOPE, notice());
    await expect(service.sendNow(messageId, resetBody())).rejects.toThrow('transitória');
    await expect(service.sendNow('nao-existe', resetBody())).rejects.toThrow('transitória');
    expect(transport.sent).toHaveLength(0);
  });
});
