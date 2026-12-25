/**
 * L-20261222-194044-7e15 — `listEntries` com `status` filtra no banco: um rascunho atrás de 200
 * lançamentos aparece, e o `total` conta só o status pedido. Caminho real (factory → Prisma).
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';

const UNIT = 'unit-list-status';
const DONO = 'u-list-status';
const scope = resolveAccountingScopeInternal({ userId: DONO }, UNIT);
const posting = () => getFactory().getPostingService();

describe('listEntries com status (SQLite real)', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({
      data: { id: DONO, name: 'Dono', username: 'donostatus', email: 'donostatus@test.local', password: 'x', role: 'USER' },
    });
    const base = { userId: DONO, unitId: UNIT, sourceType: 'manual' };
    await prisma.journalEntry.createMany({
      data: [
        ...Array.from({ length: 200 }, (_, i) => ({ ...base, id: `p${i}`, date: new Date('2026-06-30'), description: 'postado', status: 'Posted' })),
        { ...base, id: 'rascunho', date: new Date('2026-06-01'), description: 'antigo', status: 'Draft' },
      ],
    });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('o rascunho além dos 200 aparece com o filtro, e some sem ele', async () => {
    const semFiltro = await posting().listEntries(scope, { page: 1, limit: 200 });
    expect(semFiltro.total).toBe(201);
    expect(semFiltro.entries.map((e) => e.id)).not.toContain('rascunho');

    const rascunhos = await posting().listEntries(scope, { page: 1, limit: 200, status: 'Draft' });
    expect(rascunhos.total).toBe(1);
    expect(rascunhos.entries.map((e) => e.id)).toEqual(['rascunho']);
  });
});
