/**
 * BE-INCR-RECUPERAR-SENHA PR-5b (item 32; critérios 8 e 32) — o cadastro com telefone de recuperação, pelo app real
 * sobre o banco de teste.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { RecoveryContactRepository } from '@/features/users/repositories/RecoveryContactRepository';

const app = makeApp();
const PHONE = '11988887777';
const account = (name: string) => ({ name, username: name, email: `${name}@teste.co`, password: 'Passw0rd!' });
const register = (body: object) => request(app).post('/api/auth/register').send(body);
const state = (token: string) => request(app).get('/api/auth/recovery-state').set({ Authorization: `Bearer ${token}` });

/** Tudo o que foi ao log, num texto só. */
function captureLogs(): () => string {
  const spies = (['info', 'warn', 'error', 'debug', 'event'] as const).map((level) => jest.spyOn(logger, level));
  return () => JSON.stringify(spies.map((spy) => spy.mock.calls));
}

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

describe('cadastro com telefone de recuperação', () => {
  it('sem telefone, com 9 dígitos ou com letras: 400 e nenhuma conta nasce', async () => {
    for (const recoveryPhone of [undefined, '988887777', '1198888-77a7']) {
      const res = await register({ ...account('ana'), recoveryPhone });
      expect(res.status).toBe(400);
      expect(res.body.error.fieldErrors.recoveryPhone).toBeDefined();
    }
    expect(await prisma.user.count()).toBe(0);
  });

  it('grava só dígitos; o número não sai em resposta, trilha, aviso nem log', async () => {
    const logs = captureLogs();
    const res = await register({ ...account('bia'), recoveryPhone: '(11) 98888-7777' });
    expect(res.status).toBe(201);
    const userId = res.body.data.user.id as string;

    expect((await prisma.userRecoveryContact.findUnique({ where: { userId } }))?.phone).toBe(PHONE);
    const after = await state(res.body.data.token);
    expect(after.body.data).toEqual({ phoneRequired: false, phoneLast4: '7777', passwordRelease: null });

    const trail = await prisma.auditEvent.findMany({ where: { scopeUserId: userId } });
    expect(trail.map((e) => e.eventType)).toContain('recovery_phone.set');
    const mails = await prisma.emailMessage.findMany({ where: { userId } });
    expect(mails.map((m) => m.purpose)).toEqual(['RECOVERY_PHONE_NOTICE']);

    const everything = [res.text, after.text, JSON.stringify(mails), logs()].join();
    const audit = JSON.stringify(trail, (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    for (const leak of [PHONE, '98888-7777']) {
      expect(everything).not.toContain(leak);
      expect(audit).not.toContain(leak);
    }
  });

  it('falhou gravar o telefone: a conta nasce sem ele, o estado o pede e o log não leva o número', async () => {
    const logs = captureLogs();
    jest
      .spyOn(RecoveryContactRepository.prototype, 'create')
      .mockRejectedValue(new Error(`falha injetada com ${PHONE}`));
    const res = await register({ ...account('cida'), recoveryPhone: PHONE });

    expect(res.status).toBe(201);
    expect(await prisma.userRecoveryContact.count()).toBe(0);
    expect(await prisma.emailMessage.count()).toBe(0);
    expect((await state(res.body.data.token)).body.data.phoneRequired).toBe(true);
    expect(logs()).toContain('sem telefone de recuperação');
    expect(logs()).not.toContain(PHONE);
  });
});
