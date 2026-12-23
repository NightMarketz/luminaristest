/**
 * MODULE-BOUNDARIES PR-4 — a guarda de posse que cada feature repetia mora no leitor: linha de outra tabela (logo,
 * de outro dono) e tabela de outro dono voltam `null`, igual a inexistente.
 */
import type { IDynamicTableRepository } from '../../repositories/IDynamicTableRepository';
import { DynamicTableReaderService } from '../DynamicTableReaderService';

const TABLES = [
  { id: 'leads-a', userId: 'a', internalName: 'leads', schema: { fields: [] } },
  { id: 'leads-b', userId: 'b', internalName: 'leads', schema: { fields: [] } },
];
const ROWS = [
  { id: 'l-a', dynamicTableId: 'leads-a', data: { pipelineId: 'p1' }, createdAt: new Date(0) },
  { id: 'l-b', dynamicTableId: 'leads-b', data: { pipelineId: 'p1' }, createdAt: new Date(0) },
];

function build(rows = ROWS) {
  const repo = {
    findTableByInternalName: jest.fn(async (u: string, n: string) => TABLES.find((t) => t.userId === u && t.internalName === n) ?? null),
    findTableById: jest.fn(async (id: string) => TABLES.find((t) => t.id === id) ?? null),
    findTablesByUserId: jest.fn(async (u: string) => TABLES.filter((t) => t.userId === u)),
    findDataById: jest.fn(async (id: string) => rows.find((r) => r.id === id) ?? null),
    existsByIdInTable: jest.fn(async (id: string, t: string) => rows.some((r) => r.id === id && r.dynamicTableId === t)),
    findRowsByFieldValue: jest.fn(async (t: string, f: string, v: string) =>
      rows.filter((r) => r.dynamicTableId === t && (r.data as Record<string, unknown>)[f] === v),
    ),
    withTransaction: jest.fn(),
  };
  return { repo, reader: new DynamicTableReaderService(repo as unknown as IDynamicTableRepository) };
}

describe('DynamicTableReaderService', () => {
  it('tableOf e tablesOf só enxergam as tabelas do dono', async () => {
    const { reader } = build();
    expect((await reader.tableOf('a', 'leads'))?.id).toBe('leads-a');
    expect(await reader.tableOf('c', 'leads')).toBeNull();
    expect((await reader.tablesOf('b')).map((t) => t.id)).toEqual(['leads-b']);
  });

  it('tableById: a do dono volta; a de outro dono e a inexistente voltam null', async () => {
    const { reader } = build();
    expect((await reader.tableById('a', 'leads-a'))?.id).toBe('leads-a');
    expect(await reader.tableById('a', 'leads-b')).toBeNull();
    expect(await reader.tableById('a', 'nada')).toBeNull();
  });

  it('rowIn devolve a linha inteira da tabela pedida; de outra tabela ou inexistente, null', async () => {
    const { reader } = build();
    expect(await reader.rowIn({ id: 'leads-a' }, 'l-a')).toEqual(ROWS[0]);
    expect(await reader.rowIn({ id: 'leads-a' }, 'l-b')).toBeNull();
    expect(await reader.rowIn({ id: 'leads-a' }, 'nada')).toBeNull();
  });

  it('existsIn e rowsByField ficam na tabela pedida', async () => {
    const { reader } = build();
    expect(await reader.existsIn({ id: 'leads-a' }, 'l-a')).toBe(true);
    expect(await reader.existsIn({ id: 'leads-a' }, 'l-b')).toBe(false);
    expect((await reader.rowsByField({ id: 'leads-b' }, 'pipelineId', 'p1')).map((r) => r.id)).toEqual(['l-b']);
  });

  it('inTx lê pelo repositório da transação, com a mesma guarda, e nunca pelo raiz', async () => {
    const { repo, reader } = build();
    const inTx = build([{ ...ROWS[0], data: { pipelineId: 'na-tx' } }, ROWS[1]]);
    repo.withTransaction.mockReturnValue(inTx.repo);
    const tx = { __tx: true } as never;

    expect((await reader.inTx(tx).rowIn({ id: 'leads-a' }, 'l-a'))?.data).toEqual({ pipelineId: 'na-tx' });
    expect(await reader.inTx(tx).rowIn({ id: 'leads-a' }, 'l-b')).toBeNull();
    expect(repo.withTransaction).toHaveBeenCalledWith(tx);
    expect(repo.findDataById).not.toHaveBeenCalled();
  });
});
