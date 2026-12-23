/**
 * Porta de e-mail (BE-INCR-RECUPERAR-SENHA, itens 4 a 10; critérios 19, 20, 22 a 24). SQLite real.
 * O transporte é sempre um dublê: nada sai da máquina.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, disconnectDb } from '@test/helpers';
import type { SendEmailRequest } from '../dtos/EmailDto';
import { EmailMessageRepository } from '../repositories/EmailMessageRepository';
import { EmailDeliveryService, type EmailScope } from '../services/EmailDeliveryService';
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
