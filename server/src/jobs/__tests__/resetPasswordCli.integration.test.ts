/**
 * BE-INCR-RECUPERAR-SENHA PR-7b (itens 38 a 40) — critérios 7, 28 a 31 e 35: o comando da equipe (relógio injetado)
 * sobre o banco de teste, com o transporte de e-mail trocado por dublê.
 */
import bcrypt from 'bcryptjs';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import type { MailSendOutcome, MailTransport, MailMessage } from '@/features/email/services/MailTransport';
import { resetPasswordCli } from '@/jobs/resetPasswordCli';

const PHONE_A = '11988887777';
const PHONE_X = '21977776666';
const PHONE_Y = '31966665555';
const HOUR = 3600 * 1000;

let out: string[] = [];
let sent: MailMessage[] = [];
let outcome: MailSendOutcome = { ok: true, providerMessageId: 'p-1' };
let seq = 0;

beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  out = [];
  sent = [];
  outcome = { ok: true, providerMessageId: 'p-1' };
  const keep = (...args: unknown[]) => void out.push(args.join(' '));
  jest.spyOn(console, 'log').mockImplementation(keep);
  jest.spyOn(console, 'error').mockImplementation(keep);
  const transport = (getFactory().getEmailDeliveryService() as unknown as { transport: MailTransport }).transport;
  jest.spyOn(transport, 'send').mockImplementation(async (mail) => {
    if (outcome.ok) sent.push(mail);
    return outcome;
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function account(boss?: string) {
  const user = await seedUser({ username: `liberacao-${(seq += 1)}`, password: await bcrypt.hash('Passw0rd!', 4) });
  if (boss) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss, memberUserId: user.id, status: 'ACTIVE', invitedById: boss },
    });
  }
  return user;
}

const CHECKS = [
  ...['--operador', 'Operadora Um', '--conferente', 'Conferente Dois', '--documento', 'CNH'],
  ...['--video', '--cnpj-confere', '--avisei-telefone'],
];
const run = resetPasswordCli;
const open = (email: string, extra: string[] = [], now?: Date) => run(['abrir', '--email', email, ...CHECKS, ...extra], now);
const requests = (userId: string) =>
  prisma.passwordReleaseRequest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const events = async (userId: string) =>
  (await prisma.auditEvent.findMany({ where: { targetId: userId }, orderBy: { seq: 'asc' } })).filter((e) =>
    e.eventType.startsWith('password.release'),
  );
const messages = (userId: string) => prisma.emailMessage.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const output = () => out.join('\n');

describe('abrir (item 38)', () => {
  it('só com --email mostra e-mail e telefones, sai 0 e não escreve', async () => {
    const user = await account();
    await getFactory().getRecoveryContactService().set(user.id, PHONE_A);
    const before = await messages(user.id);

    expect(await run(['abrir', '--email', user.email])).toBe(0);

    expect(output()).toContain(user.email);
    expect(output()).toContain(PHONE_A);
    expect(await requests(user.id)).toHaveLength(0);
    expect(await messages(user.id)).toHaveLength(before.length);
    expect(sent).toHaveLength(0);
  });

  it('envia o aviso, grava o pedido PENDING com as datas e a trilha sem dado pessoal', async () => {
    const user = await account();
    const now = new Date();

    expect(await open(user.email, [], now)).toBe(0);

    const [request] = await requests(user.id);
    expect(request).toMatchObject({
      status: 'PENDING',
      slot: 'open',
      linksIssued: 0,
      requestedBy: 'Operadora Um',
      verifiedBy: 'Conferente Dois',
      documentType: 'CNH',
      checks: 'video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone',
      availableAt: new Date(now.getTime() + 24 * HOUR),
      expiresAt: new Date(now.getTime() + 192 * HOUR),
    });
    const [message] = await messages(user.id);
    expect(message).toMatchObject({
      purpose: 'PASSWORD_RELEASE_NOTICE',
      status: 'SENT',
      idempotencyKey: `pwd-release:${request.id}:aberto`,
      requestedBy: 'CLI',
    });
    expect(sent.map((mail) => mail.to)).toEqual([[user.email]]);
    const [event] = await events(user.id);
    expect(event).toMatchObject({ eventType: 'password.release_requested', actorType: 'SYSTEM', actorUserId: null });
    expect(JSON.parse(event.payload)).toEqual({
      userId: user.id,
      requestId: request.id,
      operator: 'Operadora Um',
      verifier: 'Conferente Dois',
      documentType: 'CNH',
      checks: request.checks,
    });
    expect(output()).not.toContain('reset-password#t=');
  });

  it('aviso que não saiu: sem --avisei-email sai 3 e nada de pedido; com a flag, abre', async () => {
    const user = await account();
    outcome = { ok: false, kind: 'REFUSED', failureType: 'platform_mail_credential' };

    expect(await open(user.email)).toBe(3);
    expect(await requests(user.id)).toHaveLength(0);
    expect(await events(user.id)).toHaveLength(0);

    expect(await open(user.email, ['--avisei-email'])).toBe(0);
    const [request] = await requests(user.id);
    expect(request.checks).toBe('video,documento_com_foto,cnpj_confere,aviso_email_equipe,aviso_telefone');
  });

  it('e-mail da conta inválido: não tenta enviar; sai 3 sem a flag', async () => {
    const user = await seedUser({ username: `sem-email-${(seq += 1)}`, email: 'isto-nao-e-endereco' });

    expect(await open(user.email)).toBe(3);
    expect(await messages(user.id)).toHaveLength(0);
    expect(await open(user.email, ['--avisei-email'])).toBe(0);
    expect(await requests(user.id)).toHaveLength(1);
  });

  it('aviso que saiu e gravação que falhou: rodar de novo não manda o segundo aviso e abre um pedido só', async () => {
    const user = await account();
    const releases = getFactory().getPasswordReleaseRepository();
    jest.spyOn(releases, 'create').mockRejectedValueOnce(new Error('disco cheio'));

    await expect(open(user.email)).rejects.toThrow('disco cheio');
    expect(await requests(user.id)).toHaveLength(0);
    expect(await open(user.email)).toBe(0);

    expect(sent).toHaveLength(1);
    expect(await messages(user.id)).toHaveLength(1);
    const [request] = await requests(user.id);
    expect((await messages(user.id))[0].idempotencyKey).toBe(`pwd-release:${request.id}:aberto`);
  });

  it('aviso recusado e depois aceito: a segunda rodada envia de novo, com chave própria', async () => {
    const user = await account();
    outcome = { ok: false, kind: 'REFUSED', failureType: 'platform_mail_credential' };
    expect(await open(user.email)).toBe(3);
    outcome = { ok: true, providerMessageId: 'p-2' };

    expect(await open(user.email)).toBe(0);

    const [request] = await requests(user.id);
    expect((await messages(user.id)).map((m) => [m.idempotencyKey, m.status])).toEqual([
      [`pwd-release:${request.id}:aberto`, 'FAILED'],
      [`pwd-release:${request.id}:aberto:2`, 'SENT'],
    ]);
  });

  it('aviso antigo (mais de 24 h) não vale: envia outro', async () => {
    const user = await account();
    jest.spyOn(getFactory().getPasswordReleaseRepository(), 'create').mockRejectedValueOnce(new Error('disco cheio'));
    await expect(open(user.email)).rejects.toThrow('disco cheio');

    expect(await open(user.email, [], new Date(Date.now() + 25 * HOUR))).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it('funcionário sai 5, conta inexistente sai 1, falta de flag sai 2 dizendo qual; nada é escrito', async () => {
    const boss = await account();
    const member = await account(boss.id);

    expect(await open(member.email)).toBe(5);
    expect(await open('ninguem@exemplo.com')).toBe(1);
    out = [];
    expect(await run(['abrir', '--email', boss.email, ...CHECKS.filter((arg) => arg !== '--video')])).toBe(2);
    expect(output()).toContain('--video');
    out = [];
    expect(await run(['abrir', '--email', boss.email, '--operador', 'Só Um'])).toBe(2);
    expect(output()).toContain('--conferente');

    expect(await prisma.passwordReleaseRequest.count()).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('com pedido aberto sai 0 sem escrever nem avisar de novo', async () => {
    const user = await account();
    await open(user.email);
    const [first] = await requests(user.id);
    out = [];

    expect(await open(user.email)).toBe(0);

    expect(output()).toContain(first.id);
    expect(await requests(user.id)).toEqual([first]);
    expect(await events(user.id)).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('pedido vencido: recovery-state devolve null e o abrir seguinte o fecha como EXPIRED e abre outro', async () => {
    const user = await account();
    await open(user.email, [], new Date(Date.now() - 200 * HOUR));
    expect(await getFactory().getPasswordReleaseService().openFor(user.id)).toBeNull();

    expect(await open(user.email)).toBe(0);

    expect((await requests(user.id)).map((r) => r.status)).toEqual(['EXPIRED', 'PENDING']);
    expect((await events(user.id)).map((e) => e.eventType)).toEqual([
      'password.release_requested',
      'password.release_expired',
      'password.release_requested',
    ]);
  });

  it('marca da conta trocada: fecha o antigo como ACCOUNT_CHANGED e abre outro, com aviso ao endereço novo', async () => {
    const user = await account();
    await open(user.email);
    await prisma.user.update({ where: { id: user.id }, data: { email: 'novo-endereco@exemplo.com' } });

    expect(await open('novo-endereco@exemplo.com')).toBe(0);

    const [old, fresh] = await requests(user.id);
    expect(old).toMatchObject({ status: 'CANCELLED', closedBy: 'ACCOUNT_CHANGED' });
    expect(fresh.status).toBe('PENDING');
    expect(sent.map((mail) => mail.to)).toEqual([[user.email], ['novo-endereco@exemplo.com']]);
  });

  it('telefones anteriores: a quantidade tem de bater; senão sai 2 com a lista nova e nada é escrito', async () => {
    const user = await account();
    const contacts = getFactory().getRecoveryContactService();
    await contacts.set(user.id, PHONE_A);
    await contacts.change(user.id, PHONE_X);
    await contacts.change(user.id, PHONE_Y);
    const before = await messages(user.id);

    expect(await open(user.email, ['--avisei-telefones-anteriores', '1'])).toBe(2);

    for (const phone of [PHONE_Y, PHONE_X, PHONE_A]) expect(output()).toContain(phone);
    expect(await requests(user.id)).toHaveLength(0);
    expect(await messages(user.id)).toHaveLength(before.length);

    expect(await open(user.email, ['--avisei-telefones-anteriores', '2'])).toBe(0);
    const [request] = await requests(user.id);
    expect(request.checks).toContain('aviso_telefones_anteriores');
    expect(JSON.stringify(await events(user.id), (_, v) => (typeof v === 'bigint' ? String(v) : v))).not.toMatch(
      new RegExp(`${PHONE_A}|${PHONE_X}|${PHONE_Y}|${user.email}`),
    );
  });
});

/** Abre um pedido há `hoursAgo` horas e devolve o id. */
async function opened(hoursAgo = 25) {
  const user = await account();
  await open(user.email, [], new Date(Date.now() - hoursAgo * HOUR));
  const [request] = await requests(user.id);
  out = [];
  return { user, id: request.id };
}
const issue = (id: string, now?: Date) => run(['efetivar', '--pedido', id, '--operador', 'Operadora Um'], now);
const secrets = () => [...output().matchAll(/\/users\/reset-password#t=([A-Za-z0-9_-]{43})/g)].map((m) => m[1]);
const links = (userId: string) => prisma.passwordResetToken.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const openLinks = async (userId: string) => (await links(userId)).filter((l) => !l.usedAt && !l.supersededAt);
const confirm = (secret: string) => getFactory().getPasswordResetService().confirm(secret, 'Outra-Passw0rd!');
const passwordOf = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).password;

describe('efetivar (item 39)', () => {
  it('com as 24 h completas sai um link TEAM de 1 hora, a senha não muda e, usado o link, o pedido fica USED', async () => {
    const { user, id } = await opened();
    const before = await passwordOf(user.id);
    const now = new Date();

    expect(await issue(id, now)).toBe(0);

    expect(secrets()).toHaveLength(1);
    const [secret] = secrets();
    expect(await passwordOf(user.id)).toBe(before);
    expect(await links(user.id)).toMatchObject([{ origin: 'TEAM', expiresAt: new Date(now.getTime() + HOUR) }]);
    expect((await requests(user.id))[0]).toMatchObject({ status: 'RELEASED', linksIssued: 1, slot: 'open' });
    const [, event] = await events(user.id);
    expect(event).toMatchObject({ eventType: 'password.release_link_issued', actorType: 'SYSTEM', actorUserId: null });
    expect(JSON.parse(event.payload)).toEqual({ userId: user.id, requestId: id, operator: 'Operadora Um' });
    const stored = JSON.stringify([await links(user.id), await messages(user.id), await requests(user.id)]);
    expect(stored).not.toContain(secret);

    await confirm(secret);
    expect((await requests(user.id))[0].status).toBe('USED');
    expect(await passwordOf(user.id)).not.toBe(before);
  });

  it('com 23 h 59 min sai 4 e nada é escrito', async () => {
    const { user, id } = await opened(0);
    const [request] = await requests(user.id);

    expect(await issue(id, new Date(request.availableAt.getTime() - 60_000))).toBe(4);

    expect(secrets()).toHaveLength(0);
    expect(await requests(user.id)).toEqual([request]);
    expect(await links(user.id)).toHaveLength(0);
    expect(await events(user.id)).toHaveLength(1);
  });

  it('no máximo 3 links por pedido, e o novo anula o anterior', async () => {
    const { user, id } = await opened();
    for (let n = 0; n < 3; n += 1) expect(await issue(id)).toBe(0);
    const issued = secrets();
    out = [];

    expect(await issue(id)).toBe(0);

    expect(secrets()).toHaveLength(0);
    expect(output()).toContain('máximo de links');
    expect(issued).toHaveLength(3);
    expect((await requests(user.id))[0].linksIssued).toBe(3);
    expect(await openLinks(user.id)).toHaveLength(1);
    await expect(confirm(issued[0])).rejects.toMatchObject({ errorCode: 'password_reset_invalid' });
    await confirm(issued[2]);
  });

  it('dois efetivar ao mesmo tempo, com 2 já emitidos, não passam de 3 nem deixam dois links válidos', async () => {
    const { user, id } = await opened();
    await issue(id);
    await issue(id);
    out = [];

    expect(await Promise.all([issue(id), issue(id)])).toEqual([0, 0]);

    expect(secrets()).toHaveLength(1);
    expect((await requests(user.id))[0].linksIssued).toBe(3);
    expect(await links(user.id)).toHaveLength(3);
    expect(await openLinks(user.id)).toHaveLength(1);
  });

  it('vencido (168 h depois de liberado) não emite', async () => {
    const { user, id } = await opened(193);

    expect(await issue(id)).toBe(0);

    expect(output()).toContain('venceu');
    expect(await links(user.id)).toHaveLength(0);
  });

  it('senha ou e-mail trocados depois da abertura: fecha o pedido, explica e sai 1, sem link', async () => {
    const { user, id } = await opened();
    await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash('Trocada-1!', 4) } });

    expect(await issue(id)).toBe(1);

    expect(output()).toContain('o pedido foi fechado');
    expect(await links(user.id)).toHaveLength(0);
    expect((await requests(user.id))[0]).toMatchObject({ status: 'CANCELLED', closedBy: 'ACCOUNT_CHANGED', linksIssued: 0 });
    const [, event] = await events(user.id);
    expect(JSON.parse(event.payload)).toMatchObject({ via: 'ACCOUNT_CHANGED', operator: 'Operadora Um' });
  });

  it('a conta que entra com a senha cancela o pedido, e efetivar não emite', async () => {
    const { user, id } = await opened();
    await getFactory().getPasswordResetService().closeOnPasswordSession(user.id);

    expect(await issue(id)).toBe(0);

    expect(output()).toContain('cancelado');
    expect((await requests(user.id))[0]).toMatchObject({ status: 'CANCELLED', closedBy: 'LOGIN' });
    expect(await links(user.id)).toHaveLength(0);
  });

  it('pedido inexistente sai 1; falta de flag sai 2 dizendo qual', async () => {
    expect(await issue('pwdr_nao-existe')).toBe(1);
    out = [];
    expect(await run(['efetivar', '--pedido', 'x'])).toBe(2);
    expect(output()).toContain('--operador');
  });
});

const cancel = (id: string, now?: Date) =>
  run(['cancelar', '--pedido', id, '--operador', 'Operadora Um', '--motivo', 'titular não reconhece'], now);

describe('cancelar (item 40)', () => {
  it('cancela com o motivo no pedido, fora da trilha, e efetivar deixa de emitir', async () => {
    const { user, id } = await opened();

    expect(await cancel(id)).toBe(0);

    expect((await requests(user.id))[0]).toMatchObject({
      status: 'CANCELLED',
      closedBy: 'Operadora Um',
      closeReason: 'titular não reconhece',
    });
    const [, event] = await events(user.id);
    expect(event).toMatchObject({ eventType: 'password.release_cancelled', actorType: 'SYSTEM' });
    expect(JSON.parse(event.payload)).toEqual({ userId: user.id, requestId: id, via: 'CLI', operator: 'Operadora Um' });
    expect(await issue(id)).toBe(0);
    expect(await links(user.id)).toHaveLength(0);
  });

  it('o link já emitido pelo pedido cancelado deixa de valer (L-20261224-132600-e9e4)', async () => {
    const { user, id } = await opened();
    await issue(id);
    const [secret] = secrets();
    const before = await passwordOf(user.id);

    expect(await cancel(id)).toBe(0);

    expect(await openLinks(user.id)).toHaveLength(0);
    await expect(confirm(secret)).rejects.toMatchObject({ errorCode: 'password_reset_invalid' });
    expect(await passwordOf(user.id)).toBe(before);
  });

  it('pedido vencido: não muda de estado, mas o link emitido no fim do prazo é anulado', async () => {
    const { user, id } = await opened(192);
    const [{ expiresAt }] = await requests(user.id);
    await issue(id, new Date(expiresAt.getTime() - 60_000));
    expect(await openLinks(user.id)).toHaveLength(1);
    out = [];

    expect(await cancel(id, new Date(expiresAt.getTime() + 60_000))).toBe(0);

    expect(output()).toContain('venceu');
    expect(await openLinks(user.id)).toHaveLength(0);
    expect((await requests(user.id))[0].status).toBe('RELEASED');
  });

  it('cancelar de novo sai 0 sem escrever; inexistente sai 1; sem --motivo sai 2', async () => {
    const { user, id } = await opened();
    await cancel(id);
    const [closed] = await requests(user.id);

    expect(await cancel(id)).toBe(0);
    expect(await requests(user.id)).toEqual([closed]);
    expect(await events(user.id)).toHaveLength(2);
    expect(await cancel('pwdr_nao-existe')).toBe(1);
    out = [];
    expect(await run(['cancelar', '--pedido', id, '--operador', 'Operadora Um'])).toBe(2);
    expect(output()).toContain('--motivo');
  });
});
