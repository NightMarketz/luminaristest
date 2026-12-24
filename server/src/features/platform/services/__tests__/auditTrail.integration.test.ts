/**
 * Trilha de auditoria na mudança de pasta (PAIS-NA-BORDA F2, critérios 2 e 4), contra o banco.
 *
 * `cadeiaAntesDaMudanca.json` são 5 eventos e o head gravados pelo `AuditService` da `main` ANTES de ele sair da
 * contabilidade. Não se regenera: gravada pelo código novo, a cadeia só provaria que ele é igual a si mesmo.
 * O serviço vem da factory, então este arquivo é o mesmo antes e depois da mudança.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AuditChainHead, AuditEvent } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';

const cadeia = JSON.parse(readFileSync(join(__dirname, 'cadeiaAntesDaMudanca.json'), 'utf8')) as {
  head: Omit<AuditChainHead, 'nextSeq'> & { nextSeq: string };
  eventos: (Omit<AuditEvent, 'seq' | 'createdAt'> & { seq: string; createdAt: string })[];
};
const DONO = cadeia.head.scopeUserId;
const scope = resolveAccountingScopeInternal({ userId: DONO }, cadeia.head.unitId);
const audit = () => getFactory().getAuditService();

describe('trilha gravada antes da mudança de pasta', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({
      data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' },
    });
  }, 120000);

  beforeEach(async () => {
    await prisma.auditEvent.deleteMany({ where: { scopeUserId: DONO } });
    await prisma.auditChainHead.deleteMany({ where: { scopeUserId: DONO } });
    await prisma.counterparty.deleteMany({ where: { userId: DONO } });
    await prisma.auditEvent.createMany({
      data: cadeia.eventos.map((e) => ({ ...e, seq: BigInt(e.seq), createdAt: new Date(e.createdAt) })),
    });
    await prisma.auditChainHead.create({
      data: { ...cadeia.head, nextSeq: BigInt(cadeia.head.nextSeq), updatedAt: new Date(cadeia.head.updatedAt) },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('verifica íntegra, com o nome da contraparte já mascarado no texto gravado', async () => {
    expect(await audit().verifyAuditChain(scope)).toEqual({
      ok: true, checkedEvents: 5, firstSeq: 1n, lastSeq: 5n, headHash: cadeia.head.headHash,
    });
    expect(cadeia.eventos[0].payload).toContain('[counterparty:cp-trilha]');
  });

  it('um byte trocado no payload aponta a posição quebrada', async () => {
    const alvo = cadeia.eventos[2];
    await prisma.auditEvent.update({
      where: { id: alvo.id },
      data: { payload: alvo.payload.replace('duplicidade', 'duplicidadE') },
    });
    expect(await audit().verifyAuditChain(scope)).toMatchObject({ ok: false, failure: { seq: 3n, reason: 'HASH_MISMATCH' } });
  });

  it('evento novo encadeia na trilha antiga', async () => {
    await prisma.$transaction((tx) =>
      audit().append(tx, scope, {
        actorUserId: DONO, eventType: 'account.deleted', targetType: 'account', targetId: 'ac-1', payload: { code: '1.1.01' },
      }),
    );
    expect(await audit().verifyAuditChain(scope)).toMatchObject({ ok: true, checkedEvents: 6, lastSeq: 6n });
  });

  it('a máscara lê a contraparte na transação de quem chamou: a criada agora, ainda sem commit, já sai pelo id', async () => {
    await prisma.$transaction(async (tx) => {
      await tx.counterparty.create({
        data: {
          id: 'cp-mesma-tx', userId: DONO, unitId: scope.unitId, type: 'SUPPLIER', name: 'Padaria Nova Era',
          nameNormalized: 'padaria nova era', createdById: DONO,
        },
      });
      await audit().append(tx, scope, {
        actorUserId: DONO, eventType: 'payable.cancelled', targetType: 'payable', targetId: 'pg-mesma-tx',
        payload: { payableId: 'pg-mesma-tx', reversalEntryId: 'rev-1', reason: 'Padaria  Nova ERA cobrou a mais' },
      });
    });
    const evento = await prisma.auditEvent.findFirstOrThrow({ where: { scopeUserId: DONO, targetId: 'pg-mesma-tx' } });
    expect(JSON.parse(evento.payload)).toMatchObject({ reason: '[counterparty:cp-mesma-tx] cobrou a mais' });
  });

  it('evento que ninguém declara lança, e a transação de quem chamou desfaz tudo', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.counterparty.create({
          data: {
            id: 'cp-desfeita', userId: DONO, unitId: scope.unitId, type: 'SUPPLIER', name: 'X', nameNormalized: 'x', createdById: DONO,
          },
        });
        await audit().append(tx, scope, {
          actorUserId: DONO, eventType: 'evento.que.nao.existe', targetType: 'x', targetId: 'x', payload: {},
        });
      }),
    ).rejects.toThrow('unknown eventType for canonicalization: evento.que.nao.existe');
    expect(await prisma.counterparty.findUnique({ where: { id: 'cp-desfeita' } })).toBeNull();
    expect(await audit().verifyAuditChain(scope)).toMatchObject({ ok: true, checkedEvents: 5 });
  });
});
