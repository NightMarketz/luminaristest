/**
 * Characterization (integration) tests for the dynamicTables core.
 *
 * These run against a real, isolated SQLite database (test-integration.db, created fresh in
 * beforeAll via `prisma db push`). They exercise the REAL prisma.$transaction, the governance
 * engine and the rule plugins — the parts a fake repository cannot cover, since the write paths
 * open their own transaction and instantiate a tx-bound repository internally.
 *
 * Goal: lock the CURRENT behavior of the core before the Phase C decomposition refactor.
 *
 * NOTE: kept as a SINGLE file on purpose — all cases share one SQLite file, so running them in
 * one worker avoids cross-file DB races. Split into per-worker DBs only if this grows too large.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { globalRuleRegistry } from '@/features/dynamicTables/rules/RuleRegistry';
import type { RulePlugin } from '@/features/dynamicTables/rules/RuleTypes';
import { Role } from '@/features/users/models/User.model';
import { ForbiddenError, ValidationError } from '@/lib/errors';
import type { UserContext } from '@/lib/authUtils';


const service = new DynamicTableService(new DynamicTableRepository(), new DynamicTablePolicy());

// A test plugin that mutates ctx.after on beforeUpdate, to prove mutated derived fields persist.
const mutationPlugin: RulePlugin = {
  name: 'TestMutationPlugin',
  supports: (ctx) => ctx.table.internalName === 'test_mutation_table',
  beforeUpdate: (ctx) => {
    if (ctx.after) (ctx.after as any).derived = 'COMPUTED_BY_PLUGIN';
  },
};
globalRuleRegistry.register(mutationPlugin);

function ctxFor(userId: string, role: Role = Role.USER): UserContext {
  return { id: userId, userId, tenantUserId: userId, actorKind: 'OWNER', access: null, name: 'u', username: userId, email: `${userId}@test.co`, userEmail: `${userId}@test.co`, role, userRole: role, createdAt: new Date(), updatedAt: new Date() };
}

// Ids semeados pela suíte — o afterEach limpa SÓ estes donos, nunca um deleteMany() global.
// Mesma classe de colisão fechada em NoOverlapUpdateConcurrency.integration.test.ts: no
// --runInBand todas as suítes do processo compartilham o mesmo test-integration.db, e um
// wipe sem where apaga dados de suíte alheia (ou morre em FK Restrict que não é seu).
const seededUserIds = new Set<string>();

async function seedUser(id: string, role: Role = Role.USER) {
  seededUserIds.add(id);
  return prisma.user.create({ data: { id, username: id, email: `${id}@test.co`, password: 'x', role } });
}

async function seedTable(userId: string, internalName: string, schema: any, name = 'Test Table') {
  return service.createTableAsSystem(userId, { name, category: 'people', internalName, schema } as any);
}

const create = (user: UserContext, tableId: string, data: any) =>
  service.createTableData(user, tableId, { data } as any);
const update = (user: UserContext, dataId: string, data: any) =>
  service.updateTableData(user, dataId, { data } as any);

beforeAll(() => pushTestSchema(), 120000);

afterEach(async () => {
  const ids = [...seededUserIds];
  await prisma.dynamicTableData.deleteMany({ where: { dynamicTable: { userId: { in: ids } } } });
  await prisma.dynamicTable.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// --- Shared schemas ------------------------------------------------------------------------

const BASIC_SCHEMA = {
  fields: [
    { name: 'title', label: 'Title', type: 'string', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed'] },
  ],
  immutableAfter: [{ condition: { field: 'status', op: 'eq', value: 'Closed' }, scope: 'all' }],
};

describe('Tier-0 (multi-tenant isolation)', () => {
  it('allows the owner to read their own table', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    await expect(service.getTableById(ctxFor('userA'), t.id)).resolves.toMatchObject({ id: t.id });
  });

  it('denies a different tenant from reading the table', async () => {
    await seedUser('userA'); await seedUser('userB');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    await expect(service.getTableById(ctxFor('userB'), t.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('denies a different tenant from updating a row', async () => {
    await seedUser('userA'); await seedUser('userB');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Hi', status: 'Open' });
    await expect(update(ctxFor('userB'), row.id, { title: 'Hacked' })).rejects.toBeInstanceOf(ForbiddenError);
    // Contrato §5: além do erro, nada do outro dono foi escrito.
    const stored = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: row.id } });
    expect(JSON.stringify(stored.data)).not.toContain('Hacked');
  });
});

describe('Schema validation engine', () => {
  it('creates a row that satisfies the schema', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const created = await create(ctxFor('userA'), t.id, { title: 'Hello', status: 'Open' });
    expect((created.data as any).title).toBe('Hello');
  });

  it('rejects a row missing a required field', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { status: 'Open' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a select value outside the declared options', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { title: 'X', status: 'Nope' })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('Governance: immutableAfter', () => {
  it('blocks any change once the record is immutable (status = Closed)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Hi', status: 'Closed' });
    await expect(update(ctxFor('userA'), row.id, { title: 'Changed' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('allows updates while still mutable (status = Open)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Hi', status: 'Open' });
    const updated = await update(ctxFor('userA'), row.id, { title: 'Changed' });
    expect((updated.data as any).title).toBe('Changed');
  });

  /**
   * GAP-MAP 8 (Nível 3, PASSO-12) — `deleteTableData` ignora `immutableAfter`: os Guards 2/3 rodam
   * só em `updateTableData`; o delete vai `beforeDelete` → `deleteConstraints` → soft delete sem
   * consultá-los. Registro que não pode ser EDITADO pode ser APAGADO. Asserção neutra quanto ao fork
   * do conserto (a guard no delete × b RESTRICT no pai — decisão do dono): só exige que o delete
   * lance e que a linha continue viva.
   *
   * Instrumentado VERMELHO 2026-09-25 como `it.failing` ("Received promise resolved instead of
   * rejected" na asserção do delete); FECHADO 2026-09-26 pelo fork (a) — guard scope:'all' no delete.
   */
  it('GAP-MAP 8: blocks DELETING a record that immutableAfter scope:all makes immutable (status = Closed)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Hi', status: 'Closed' });
    // Controle: a MESMA linha já é imutável para o update (o caso acima) — o cenário está armado.
    await expect(update(ctxFor('userA'), row.id, { title: 'Changed' })).rejects.toBeInstanceOf(ValidationError);

    await expect(service.deleteTableData(ctxFor('userA'), row.id)).rejects.toBeInstanceOf(ValidationError);
    expect(await isSoftDeleted(row.id)).toBe(false);
  });

  /**
   * Resíduo do GAP-MAP 8 (Nível 3, revisão independente 2026-09-28) — `deleteTableDataBatch`
   * (`POST /dynamic-tables/:tableId/data/batch-delete`, "Delete selected" no CRM) apaga sem a guarda
   * immutableAfter scope:'all' que o #390 pôs no delete individual. Esperado: mesma regra do
   * individual — uma linha travada no lote faz o lote inteiro lançar ValidationError e NENHUMA linha
   * (nem a mutável) é apagada.
   */
  it('GAP-MAP 8 (lote): deleteTableDataBatch rejects the whole batch when any row is immutable (scope:all)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'basic_tbl', BASIC_SCHEMA);
    const open = await create(ctxFor('userA'), t.id, { title: 'Open one', status: 'Open' });
    const closed = await create(ctxFor('userA'), t.id, { title: 'Closed one', status: 'Closed' });
    // Controle: a linha Closed já é imutável para o update — o cenário está armado.
    await expect(update(ctxFor('userA'), closed.id, { title: 'Changed' })).rejects.toBeInstanceOf(ValidationError);

    await expect(service.deleteTableDataBatch(ctxFor('userA'), t.id, [open.id, closed.id])).rejects.toBeInstanceOf(ValidationError);
    expect(await isSoftDeleted(closed.id)).toBe(false);
    expect(await isSoftDeleted(open.id)).toBe(false);
  });

  /**
   * ADR-PERSISTENCE-BOUNDARY §5.1 (Nível 3, 2026-10-14) — `isSystem` pula os Guards 2/3 por inteiro
   * (`updateTableData`: `if (!isSystem)` nos dois guards). Em linha sob `immutableAfter` scope:'all'
   * (venda Finalized), um write de sistema pode alterar QUALQUER campo — inclusive `totalAmount`, a
   * base do lançamento contábil. Hoje só `RegisterPaymentService` usa `isSystem` em venda, e só em
   * campos `readOnly` (`paidAt`, `paidWithPackageId`); a lacuna é o motor não limitar a isso.
   *
   * Comportamento esperado (decisão do dono, questionário 14/10/2026, opção "Restringir isSystem a
   * campos readOnly"): em linha imutável por scope:'all', `isSystem` só escreve campos marcados
   * `readOnly` no schema; tentar outro campo lança ValidationError e a linha não muda.
   * Controle: o MESMO write de sistema sobre o campo `readOnly` passa — o cenário está armado.
   *
   * Instrumentado VERMELHO 2026-10-14 como `it.failing` ("Received promise resolved instead of
   * rejected" na asserção final, com os dois controles passando). A sessão de correção troca por `it`.
   */
  it.failing('ADR-PB §5.1: isSystem on an immutable row (scope:all) may only write readOnly fields', async () => {
    const SCHEMA = {
      fields: [
        { name: 'title', label: 'Title', type: 'string', required: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed'] },
        { name: 'paidAt', label: 'Paid at', type: 'string', readOnly: true },
      ],
      immutableAfter: [{ condition: { field: 'status', op: 'eq', value: 'Closed' }, scope: 'all' }],
    };
    await seedUser('userA');
    const t = await seedTable('userA', 'sys_immutable_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Sale', status: 'Closed' });
    // Controle 1: usuário comum não edita (regra scope:'all' ativa).
    await expect(update(ctxFor('userA'), row.id, { title: 'Changed' })).rejects.toBeInstanceOf(ValidationError);
    // Controle 2: sistema escreve o campo readOnly — é o uso legítimo (RegisterPaymentService).
    await expect(
      service.updateTableData(ctxFor('userA'), row.id, { data: { paidAt: '2026-10-14' } } as any, { isSystem: true }),
    ).resolves.toBeTruthy();

    // Asserção da lacuna: sistema NÃO pode escrever campo que não é readOnly na linha imutável.
    await expect(
      service.updateTableData(ctxFor('userA'), row.id, { data: { title: 'Changed by system' } } as any, { isSystem: true }),
    ).rejects.toBeInstanceOf(ValidationError);
    const after = await prisma.dynamicTableData.findUnique({ where: { id: row.id } });
    expect((after?.data as any).title).toBe('Sale');
  });
});

describe('Governance: unique', () => {
  const SCHEMA = { fields: [{ name: 'code', label: 'Code', type: 'string', required: true, unique: true }] };
  it('rejects a duplicate value on a unique field', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'uniq_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { code: 'ABC' });
    await expect(create(ctxFor('userA'), t.id, { code: 'ABC' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('allows distinct values', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'uniq_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { code: 'ABC' });
    await expect(create(ctxFor('userA'), t.id, { code: 'XYZ' })).resolves.toBeTruthy();
  });
});

describe('Governance: compositeUnique', () => {
  const SCHEMA = {
    fields: [
      { name: 'a', label: 'A', type: 'string', required: true },
      { name: 'b', label: 'B', type: 'string', required: true },
    ],
    compositeUnique: [{ fields: ['a', 'b'] }],
  };
  it('rejects a duplicate (a,b) combination', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'comp_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { a: '1', b: '2' });
    await expect(create(ctxFor('userA'), t.id, { a: '1', b: '2' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('allows a partially-different combination', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'comp_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { a: '1', b: '2' });
    await expect(create(ctxFor('userA'), t.id, { a: '1', b: '3' })).resolves.toBeTruthy();
  });
});

describe('Governance: requiredIf', () => {
  const SCHEMA = {
    fields: [
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Cancelled'] },
      { name: 'reason', label: 'Reason', type: 'string', required: false, requiredIf: { field: 'status', op: 'eq', value: 'Cancelled' } },
    ],
  };
  it('requires the conditional field when the condition is met', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'reqif_tbl', SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { status: 'Cancelled' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('does not require it when the condition is not met', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'reqif_tbl', SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { status: 'Open' })).resolves.toBeTruthy();
  });
});

describe('Governance: compare (cross-field)', () => {
  const SCHEMA = {
    fields: [
      { name: 'min', label: 'Min', type: 'number', required: true },
      { name: 'max', label: 'Max', type: 'number', required: true },
    ],
    compare: [{ left: 'max', op: 'gt', right: 'min' }],
  };
  it('rejects when max is not greater than min', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'cmp_tbl', SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { min: 10, max: 5 })).rejects.toBeInstanceOf(ValidationError);
  });
  it('accepts when max > min', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'cmp_tbl', SCHEMA);
    await expect(create(ctxFor('userA'), t.id, { min: 5, max: 10 })).resolves.toBeTruthy();
  });
});

describe('Governance: lifecycle (state machine)', () => {
  const SCHEMA = {
    fields: [{ name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed', 'Archived'] }],
    lifecycle: [{ field: 'status', transitions: { Open: ['Closed'] } }],
  };
  it('allows a declared transition (Open → Closed)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'life_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { status: 'Open' });
    const updated = await update(ctxFor('userA'), row.id, { status: 'Closed' });
    expect((updated.data as any).status).toBe('Closed');
  });
  it('rejects an undeclared transition (Open → Archived)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'life_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { status: 'Open' });
    await expect(update(ctxFor('userA'), row.id, { status: 'Archived' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('treats a state absent from the map as terminal (Closed → anything fails)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'life_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { status: 'Open' });
    await update(ctxFor('userA'), row.id, { status: 'Closed' });
    await expect(update(ctxFor('userA'), row.id, { status: 'Open' })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('Governance: readOnly + isSystem bypass', () => {
  const SCHEMA = {
    fields: [
      { name: 'code', label: 'Code', type: 'string', required: true, readOnly: true },
      { name: 'note', label: 'Note', type: 'string', required: false },
    ],
  };
  it('rejects a direct change to a readOnly field', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'ro_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { code: 'A', note: 'x' });
    await expect(update(ctxFor('userA'), row.id, { code: 'B' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('allows changing a non-readOnly field', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'ro_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { code: 'A', note: 'x' });
    const updated = await update(ctxFor('userA'), row.id, { note: 'y' });
    expect((updated.data as any).note).toBe('y');
  });
  it('a client-supplied __isSystem does NOT bypass readOnly (R2: isSystem derives from call context)', async () => {
    // Security divergence from the fork kept ON PURPOSE (main fix R2): __isSystem arriving in a
    // client payload is stripped/ignored — system privilege comes from the *AsSystem call path,
    // never from request data. A client claiming __isSystem must still be rejected.
    await seedUser('userA');
    const t = await seedTable('userA', 'ro_tbl', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { code: 'A', note: 'x' });
    await expect(update(ctxFor('userA'), row.id, { __isSystem: true, code: 'B' })).rejects.toBeInstanceOf(ValidationError);
  });
  it('does NOT bypass for a regular user in production', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await seedUser('userA');
      const t = await seedTable('userA', 'ro_tbl', SCHEMA);
      const row = await create(ctxFor('userA'), t.id, { code: 'A', note: 'x' });
      await expect(update(ctxFor('userA'), row.id, { __isSystem: true, code: 'B' })).rejects.toBeInstanceOf(ValidationError);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
  it('an ADMIN sending __isSystem in the payload is ALSO rejected (R2)', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await seedUser('admin', Role.ADMIN);
      const t = await seedTable('admin', 'ro_tbl', SCHEMA);
      const row = await create(ctxFor('admin', Role.ADMIN), t.id, { code: 'A', note: 'x' });
      await expect(update(ctxFor('admin', Role.ADMIN), row.id, { __isSystem: true, code: 'B' })).rejects.toBeInstanceOf(ValidationError);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});

describe('Rules engine: beforeUpdate mutation persistence', () => {
  const SCHEMA = {
    fields: [
      { name: 'title', label: 'Title', type: 'string', required: true },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed'] },
      { name: 'derived', label: 'Derived', type: 'string', required: false },
    ],
  };
  it('persists fields a plugin writes into ctx.after during beforeUpdate', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'test_mutation_table', SCHEMA);
    const row = await create(ctxFor('userA'), t.id, { title: 'Hi', status: 'Open' });
    const updated = await update(ctxFor('userA'), row.id, { title: 'Hi2' });
    expect((updated.data as any).derived).toBe('COMPUTED_BY_PLUGIN');
  });
});

describe('Governance: noOverlap (anti-overlap intervals)', () => {
  const SCHEMA = {
    fields: [
      { name: 'room', label: 'Room', type: 'string', required: true },
      { name: 'startAt', label: 'Start', type: 'datetime', required: true },
      { name: 'endAt', label: 'End', type: 'datetime', required: true },
    ],
    noOverlap: [{ startField: 'startAt', endField: 'endAt', scopeFields: ['room'] }],
  };
  it('rejects an overlapping interval in the same scope', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:00:00Z', endAt: '2026-01-01T11:00:00Z' });
    await expect(
      create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:30:00Z', endAt: '2026-01-01T11:30:00Z' })
    ).rejects.toBeInstanceOf(ValidationError);
  });
  it('allows an adjacent (half-open) interval in the same scope', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:00:00Z', endAt: '2026-01-01T11:00:00Z' });
    await expect(
      create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T11:00:00Z', endAt: '2026-01-01T12:00:00Z' })
    ).resolves.toBeTruthy();
  });
  it('allows an overlapping interval in a DIFFERENT scope (room)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:00:00Z', endAt: '2026-01-01T11:00:00Z' });
    await expect(
      create(ctxFor('userA'), t.id, { room: 'B', startAt: '2026-01-01T10:30:00Z', endAt: '2026-01-01T11:30:00Z' })
    ).resolves.toBeTruthy();
  });

  // BE-INCR-ESCALA-BASE item 27 (F-ESC-17): skipWhenScopeEmpty é opt-in.
  const OPTIONAL_ROOM = (skip?: boolean) => ({
    fields: [
      { name: 'room', label: 'Room', type: 'string', required: false },
      { name: 'startAt', label: 'Start', type: 'datetime', required: true },
      { name: 'endAt', label: 'End', type: 'datetime', required: true },
    ],
    noOverlap: [{ startField: 'startAt', endField: 'endAt', scopeFields: ['room'], ...(skip === undefined ? {} : { skipWhenScopeEmpty: skip }) }],
  });
  it('without the flag, an empty scope field still matches the whole table (unchanged default)', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_opt', OPTIONAL_ROOM());
    await create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:00:00Z', endAt: '2026-01-01T11:00:00Z' });
    await expect(
      create(ctxFor('userA'), t.id, { startAt: '2026-01-01T10:30:00Z', endAt: '2026-01-01T11:30:00Z' })
    ).rejects.toBeInstanceOf(ValidationError);
  });
  it('with skipWhenScopeEmpty, a record with the scope field empty conflicts with nothing; filled scope still conflicts', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_opt', OPTIONAL_ROOM(true));
    await create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:00:00Z', endAt: '2026-01-01T11:00:00Z' });
    await create(ctxFor('userA'), t.id, { startAt: '2026-01-01T10:15:00Z', endAt: '2026-01-01T11:15:00Z' });
    await expect(
      create(ctxFor('userA'), t.id, { startAt: '2026-01-01T10:30:00Z', endAt: '2026-01-01T11:30:00Z' })
    ).resolves.toBeTruthy();
    await expect(
      create(ctxFor('userA'), t.id, { room: 'A', startAt: '2026-01-01T10:30:00Z', endAt: '2026-01-01T11:30:00Z' })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

// --- Relations + cascade delete -----------------------------------------------------------

async function seedParentChild(userId: string, deleteConstraintType?: string) {
  const parentSchema = {
    fields: [{ name: 'pname', label: 'Name', type: 'string', required: true }],
    ...(deleteConstraintType
      ? { deleteConstraints: [{ type: deleteConstraintType, targetTable: 'child_tbl' }] }
      : {}),
  };
  const parent = await seedTable(userId, 'parent_tbl', parentSchema, 'Parent');
  const childSchema = {
    fields: [
      { name: 'clabel', label: 'Label', type: 'string', required: true },
      { name: 'parentRef', label: 'Parent', type: 'relation', required: true, relation: { targetTable: parent.id } },
    ],
  };
  const child = await seedTable(userId, 'child_tbl', childSchema, 'Child');
  return { parent, child };
}

async function isSoftDeleted(dataId: string): Promise<boolean> {
  const row = await prisma.dynamicTableData.findUnique({ where: { id: dataId } });
  return !!row && row.deletedAt !== null;
}

describe('Relation validation (tenant-safe)', () => {
  it('accepts a relation pointing to an existing row in the target table', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA');
    const p = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    await expect(create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: p.id })).resolves.toBeTruthy();
  });

  it('rejects a relation id that does not exist in the target table', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA');
    // parent.id is a valid cuid but is a TABLE id, never a data-row id → not found in target table.
    await expect(create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: parent.id })).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects duplicate ids in a multi-relation field', async () => {
    await seedUser('userA');
    const parent = await seedTable('userA', 'parent_tbl', { fields: [{ name: 'pname', label: 'N', type: 'string', required: true }] }, 'Parent');
    const child = await seedTable('userA', 'child_tbl', {
      fields: [
        { name: 'clabel', label: 'L', type: 'string', required: true },
        { name: 'parents', label: 'Parents', type: 'relation', required: true, relation: { targetTable: parent.id, allowMultiple: true } },
      ],
    }, 'Child');
    const p = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    await expect(create(ctxFor('userA'), child.id, { clabel: 'C', parents: [p.id, p.id] })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('Delete constraints', () => {
  it('RESTRICT (default) blocks deleting a row referenced by another table', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA'); // no explicit constraint → default RESTRICT
    const p = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    await create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: p.id });
    await expect(service.deleteTableData(ctxFor('userA'), p.id)).rejects.toBeInstanceOf(ValidationError);
    expect(await isSoftDeleted(p.id)).toBe(false);
  });

  it('CASCADE soft-deletes the referencing rows along with the parent', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA', 'CASCADE');
    const p = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    const c = await create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: p.id });
    await service.deleteTableData(ctxFor('userA'), p.id);
    expect(await isSoftDeleted(p.id)).toBe(true);
    expect(await isSoftDeleted(c.id)).toBe(true);
  });

  // GAP-MAP 8, fork (a) — decisão do dono 2026-09-26: o CASCADE também não apaga filha imutável
  // (immutableAfter scope:'all' satisfeito na linha-filha) — o delete do pai inteiro é bloqueado.
  it('GAP-MAP 8: CASCADE is blocked when a referencing child row is immutable (scope:all)', async () => {
    await seedUser('userA');
    const parent = await seedTable('userA', 'parent_tbl', {
      fields: [{ name: 'pname', label: 'Name', type: 'string', required: true }],
      deleteConstraints: [{ type: 'CASCADE', targetTable: 'child_tbl' }],
    }, 'Parent');
    const child = await seedTable('userA', 'child_tbl', {
      fields: [
        { name: 'clabel', label: 'Label', type: 'string', required: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed'] },
        { name: 'parentRef', label: 'Parent', type: 'relation', required: true, relation: { targetTable: parent.id } },
      ],
      immutableAfter: [{ condition: { field: 'status', op: 'eq', value: 'Closed' }, scope: 'all' }],
    }, 'Child');
    const p = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    const c = await create(ctxFor('userA'), child.id, { clabel: 'C1', status: 'Closed', parentRef: p.id });

    await expect(service.deleteTableData(ctxFor('userA'), p.id)).rejects.toBeInstanceOf(ValidationError);
    expect(await isSoftDeleted(p.id)).toBe(false);
    expect(await isSoftDeleted(c.id)).toBe(false);
  });

  it('allows deleting a row that nothing references', async () => {
    await seedUser('userA');
    const { parent } = await seedParentChild('userA');
    const p = await create(ctxFor('userA'), parent.id, { pname: 'Lonely' });
    await service.deleteTableData(ctxFor('userA'), p.id);
    expect(await isSoftDeleted(p.id)).toBe(true);
  });
});

/**
 * GAP-MAP Nível 3 — `deleteTableDataBatch` pula as regras de delete do individual (2026-09-28).
 * Autorização do dono (chat, 28/09/2026): "Sim deve respeitar as regras de delete". Esperado: o lote
 * aplica, por linha, exatamente as regras de `deleteTableData` — RESTRICT recusa nomeada, CASCADE
 * checa imutabilidade das filhas e as apaga, `beforeDelete`/`afterDelete` são chamados — e é atômico:
 * uma linha recusada não apaga nada nem deixa efeito de `beforeDelete`.
 */
const hookCalls: { phase: 'beforeDelete' | 'afterDelete'; title: string }[] = [];
const batchHookPlugin: RulePlugin = {
  name: 'TestBatchDeleteHookPlugin',
  supports: (ctx) => ctx.table.internalName === 'batch_hook_tbl',
  beforeDelete: async (ctx) => {
    const title = String(ctx.before?.title ?? '');
    hookCalls.push({ phase: 'beforeDelete', title });
    // Efeito colateral no estilo StockMovementsApplyPlugin (escreve via ctx.repository) numa linha-sentinela.
    const sentinel = (await ctx.repository.findRowsByFieldValue(ctx.table.id, 'title', 'SENTINEL'))[0];
    if (sentinel) {
      const d = sentinel.data as Record<string, unknown>;
      await ctx.repository.updateData(sentinel.id, { ...d, hits: String(Number(d.hits ?? 0) + 1) });
    }
    if (title === 'Blocked') throw new ValidationError('beforeDelete refused this row.');
  },
  afterDelete: (ctx) => {
    const title = String(ctx.before?.title ?? '');
    hookCalls.push({ phase: 'afterDelete', title });
    // Falha DENTRO da tx do delete (GAP-MAP beforeDelete individual): força o rollback depois do beforeDelete.
    if (title === 'FailAfter') throw new ValidationError('afterDelete failed inside the delete tx.');
  },
};
globalRuleRegistry.register(batchHookPlugin);

const HOOK_SCHEMA = {
  fields: [
    { name: 'title', label: 'Title', type: 'string', required: true },
    { name: 'hits', label: 'Hits', type: 'string' },
  ],
};

describe('Delete constraints (lote — deleteTableDataBatch)', () => {
  beforeEach(() => { hookCalls.length = 0; });

  it('RESTRICT: the batch is refused (named) when any row is referenced, and nothing is deleted', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA'); // no explicit constraint → default RESTRICT
    const free = await create(ctxFor('userA'), parent.id, { pname: 'Free' });
    const referenced = await create(ctxFor('userA'), parent.id, { pname: 'Referenced' });
    await create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: referenced.id });
    // Controle: o delete individual da MESMA linha já recusa — o cenário está armado.
    await expect(service.deleteTableData(ctxFor('userA'), referenced.id)).rejects.toThrow(/referenced by data in table 'Child'/);

    await expect(service.deleteTableDataBatch(ctxFor('userA'), parent.id, [free.id, referenced.id]))
      .rejects.toThrow(/referenced by data in table 'Child'/);
    expect(await isSoftDeleted(referenced.id)).toBe(false);
    expect(await isSoftDeleted(free.id)).toBe(false);
  });

  it('CASCADE: the batch soft-deletes the referencing child rows along with the parents', async () => {
    await seedUser('userA');
    const { parent, child } = await seedParentChild('userA', 'CASCADE');
    const p1 = await create(ctxFor('userA'), parent.id, { pname: 'P1' });
    const p2 = await create(ctxFor('userA'), parent.id, { pname: 'P2' });
    const c1 = await create(ctxFor('userA'), child.id, { clabel: 'C1', parentRef: p1.id });
    const c2 = await create(ctxFor('userA'), child.id, { clabel: 'C2', parentRef: p2.id });

    await expect(service.deleteTableDataBatch(ctxFor('userA'), parent.id, [p1.id, p2.id])).resolves.toEqual({ deleted: 2 });
    expect(await isSoftDeleted(p1.id)).toBe(true);
    expect(await isSoftDeleted(p2.id)).toBe(true);
    expect(await isSoftDeleted(c1.id)).toBe(true);
    expect(await isSoftDeleted(c2.id)).toBe(true);
  });

  it('CASCADE: the batch is refused when a child the cascade would delete is immutable (scope:all)', async () => {
    await seedUser('userA');
    const parent = await seedTable('userA', 'parent_tbl', {
      fields: [{ name: 'pname', label: 'Name', type: 'string', required: true }],
      deleteConstraints: [{ type: 'CASCADE', targetTable: 'child_tbl' }],
    }, 'Parent');
    const child = await seedTable('userA', 'child_tbl', {
      fields: [
        { name: 'clabel', label: 'Label', type: 'string', required: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Closed'] },
        { name: 'parentRef', label: 'Parent', type: 'relation', required: true, relation: { targetTable: parent.id } },
      ],
      immutableAfter: [{ condition: { field: 'status', op: 'eq', value: 'Closed' }, scope: 'all' }],
    }, 'Child');
    const pFree = await create(ctxFor('userA'), parent.id, { pname: 'Free' });
    const pLocked = await create(ctxFor('userA'), parent.id, { pname: 'Locked' });
    const c = await create(ctxFor('userA'), child.id, { clabel: 'C1', status: 'Closed', parentRef: pLocked.id });

    await expect(service.deleteTableDataBatch(ctxFor('userA'), parent.id, [pFree.id, pLocked.id])).rejects.toBeInstanceOf(ValidationError);
    expect(await isSoftDeleted(pFree.id)).toBe(false);
    expect(await isSoftDeleted(pLocked.id)).toBe(false);
    expect(await isSoftDeleted(c.id)).toBe(false);
  });

  it('hooks: beforeDelete and afterDelete run for every row of the batch', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'batch_hook_tbl', HOOK_SCHEMA, 'Hook');
    const a = await create(ctxFor('userA'), t.id, { title: 'A' });
    const b = await create(ctxFor('userA'), t.id, { title: 'B' });

    await service.deleteTableDataBatch(ctxFor('userA'), t.id, [a.id, b.id]);
    const titlesOf = (phase: string) => hookCalls.filter(c => c.phase === phase).map(c => c.title).sort();
    expect(titlesOf('beforeDelete')).toEqual(['A', 'B']);
    expect(titlesOf('afterDelete')).toEqual(['A', 'B']);
  });

  it('hooks: a row refused by beforeDelete aborts the batch — nothing deleted, no beforeDelete effect survives', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'batch_hook_tbl', HOOK_SCHEMA, 'Hook');
    const sentinel = await create(ctxFor('userA'), t.id, { title: 'SENTINEL', hits: '0' });
    const ok = await create(ctxFor('userA'), t.id, { title: 'Ok' });
    const blocked = await create(ctxFor('userA'), t.id, { title: 'Blocked' });

    await expect(service.deleteTableDataBatch(ctxFor('userA'), t.id, [ok.id, blocked.id]))
      .rejects.toThrow('beforeDelete refused this row.');
    expect(await isSoftDeleted(ok.id)).toBe(false);
    expect(await isSoftDeleted(blocked.id)).toBe(false);
    const s = await prisma.dynamicTableData.findUnique({ where: { id: sentinel.id } });
    expect((s!.data as any).hits).toBe('0');
  });
});

/**
 * GAP-MAP [ABERTO] "DynamicTable — `beforeDelete` do delete INDIVIDUAL roda fora da tx" (validado em 7ce5fdd2, 28/09).
 * Autorização do dono (questionário, 28/09/2026): "GAP 3, 4 e 5" — instrumentação → correção. Esperado: como no lote
 * (#415), se a tx do delete individual falhar, nenhum efeito do `beforeDelete` sobrevive (sem drift no estilo
 * StockMovementsApplyPlugin: estoque ajustado com a linha ainda viva).
 */
describe('Delete individual — beforeDelete e a tx do delete', () => {
  beforeEach(() => { hookCalls.length = 0; });

  it('GAP-MAP beforeDelete individual: when the delete tx fails, no beforeDelete effect survives', async () => {
    await seedUser('userA');
    const t = await seedTable('userA', 'batch_hook_tbl', HOOK_SCHEMA, 'Hook');
    const sentinel = await create(ctxFor('userA'), t.id, { title: 'SENTINEL', hits: '0' });
    const row = await create(ctxFor('userA'), t.id, { title: 'FailAfter' });

    await expect(service.deleteTableData(ctxFor('userA'), row.id)).rejects.toThrow('afterDelete failed inside the delete tx.');
    // Cenário armado: o beforeDelete rodou e a tx do delete foi desfeita (a linha continua viva).
    expect(hookCalls.map(c => c.phase)).toEqual(['beforeDelete', 'afterDelete']);
    expect(await isSoftDeleted(row.id)).toBe(false);
    const s = await prisma.dynamicTableData.findUnique({ where: { id: sentinel.id } });
    expect((s!.data as any).hits).toBe('0');
  });
});

describe('Preset installation (installPresetAsSystem)', () => {
  it('creates all tables and resolves cross-table relations in the 2-pass install', async () => {
    await seedUser('userA');
    const preset = {
      tables: {
        authors: {
          name: 'Authors',
          category: 'people',
          schema: { fields: [{ name: 'name', label: 'Name', type: 'string', required: true }] },
        },
        books: {
          name: 'Books',
          category: 'people',
          schema: {
            fields: [
              { name: 'title', label: 'Title', type: 'string', required: true },
              { name: 'author', label: 'Author', type: 'relation', required: true, relation: { targetTable: '@@PRESET_TABLE_KEY::authors' } },
            ],
          },
        },
      },
    };
    await service.installPresetAsSystem('userA', preset as any);

    const tables = await service.getTablesForUser('userA');
    const authors = tables.find(t => t.internalName === 'authors');
    const books = tables.find(t => t.internalName === 'books');
    expect(authors).toBeTruthy();
    expect(books).toBeTruthy();

    const authorField = (books!.schema as any).fields.find((f: any) => f.name === 'author');
    // The @@PRESET_TABLE_KEY marker must be resolved to the real authors table id.
    expect(authorField.relation.targetTable).toBe(authors!.id);
  });
});

// L-20261127-123337-cb9c: par já sobreposto (encaixe gravado pelo repositório, ou regra criada depois) segue editável.
describe('Governance: noOverlap em linha que já se sobrepõe', () => {
  const SCHEMA = {
    fields: [
      { name: 'room', label: 'Room', type: 'string', required: true },
      { name: 'startAt', label: 'Start', type: 'datetime', required: true },
      { name: 'endAt', label: 'End', type: 'datetime', required: true },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Booked', 'Cancelled'] },
      { name: 'notes', label: 'Notes', type: 'string', required: false },
    ],
    noOverlap: [{ startField: 'startAt', endField: 'endAt', scopeFields: ['room'], onlyWhen: { field: 'status', in: ['Booked'] } }],
  };
  const SLOT = { room: 'A', startAt: '2027-01-01T10:00:00.000Z', endAt: '2027-01-01T11:00:00.000Z' };

  async function seedPair(secondStatus: string) {
    await seedUser('userA');
    const t = await seedTable('userA', 'noov_legacy_tbl', SCHEMA);
    await create(ctxFor('userA'), t.id, { ...SLOT, status: 'Booked' });
    const second = await new DynamicTableRepository().createData(t.id, { ...SLOT, status: secondStatus });
    return second.id;
  }

  it('aceita mudar a observação e cancelar sem mexer no intervalo', async () => {
    const id = await seedPair('Booked');
    await expect(update(ctxFor('userA'), id, { ...SLOT, notes: 'ligar antes' })).resolves.toBeTruthy();
    await expect(update(ctxFor('userA'), id, { status: 'Cancelled' })).resolves.toBeTruthy();
  });

  it('reconfere quando a linha volta a contar na regra (Cancelled → Booked)', async () => {
    const id = await seedPair('Cancelled');
    await expect(update(ctxFor('userA'), id, { status: 'Booked' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('reconfere quando o intervalo muda', async () => {
    const id = await seedPair('Booked');
    await expect(update(ctxFor('userA'), id, { endAt: '2027-01-01T11:30:00.000Z' })).rejects.toBeInstanceOf(ValidationError);
  });
});
