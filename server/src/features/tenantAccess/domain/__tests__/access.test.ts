/**
 * USUARIOS-DO-TENANT UT-1.1 (item 2) — regras puras do acesso por papel. Sem I/O.
 * Critérios do BRIEF: `canGrant` recusa conceder capacidade ou tabela que o concedente não tem, e aceita quando tem;
 * `recommendGrants` dá WRITE a tabela com form/kanban e READ às que só aparecem em table/calendar/chart/kpi.
 */
import { CAPABILITIES } from '../../models/TenantAccess.model';
import { isCapability } from '../capabilities';
import {
  can,
  canGrant,
  mergeAccess,
  recommendGrants,
  rowVisibleForUnits,
  tableAccess,
  type RoleRow,
} from '../access';
import type { TenantAccess } from '../../models/TenantAccess.model';

const membership = { id: 'm1', unitIds: null };
const role = (key: string, capabilities: unknown[], tableGrants: unknown[] = [], deletedAt: Date | null = null): RoleRow => ({
  key,
  capabilities,
  tableGrants,
  deletedAt,
});
const access = (roles: RoleRow[], unitIds: unknown = null): TenantAccess => mergeAccess(roles, { id: 'm1', unitIds });

describe('catálogo', () => {
  it('tem 15 capacidades, sem modules.manage (F-UT-7 a) e sem nada que seja só do dono', () => {
    expect(CAPABILITIES).toHaveLength(15);
    expect(new Set(CAPABILITIES).size).toBe(15);
    for (const proibida of ['modules.manage', 'billing.manage', 'fiscal.config', 'teammates.use']) {
      expect(isCapability(proibida)).toBe(false);
    }
  });
  it('isCapability só aceita texto do catálogo', () => {
    expect(isCapability('fiscal.issue')).toBe(true);
    expect(isCapability('fiscal.ISSUE')).toBe(false);
    expect(isCapability(42)).toBe(false);
    expect(isCapability(null)).toBe(false);
  });
});

describe('dono (access === null)', () => {
  it('pode toda capacidade, escreve em toda tabela e vê toda unidade', () => {
    for (const cap of CAPABILITIES) expect(can(null, cap)).toBe(true);
    expect(tableAccess(null, 't1')).toBe('WRITE');
    expect(rowVisibleForUnits(null, 'u9')).toBe(true);
  });
});

describe('mergeAccess', () => {
  it('une capacidades e papéis de vários papéis', () => {
    const a = access([role('caixa', ['sales.operate']), role('fiscal', ['fiscal.read', 'sales.operate'])]);
    expect([...a.capabilities].sort()).toEqual(['fiscal.read', 'sales.operate']);
    expect(a.roleKeys).toEqual(['caixa', 'fiscal']);
    expect(a.membershipId).toBe('m1');
  });

  it('na mesma tabela o maior acesso vence, em qualquer ordem', () => {
    const r1 = role('a', [], [{ tableId: 't1', access: 'READ' }, { tableId: 't2', access: 'WRITE' }]);
    const r2 = role('b', [], [{ tableId: 't1', access: 'WRITE' }, { tableId: 't2', access: 'READ' }]);
    for (const roles of [[r1, r2], [r2, r1]]) {
      const a = access(roles);
      expect(tableAccess(a, 't1')).toBe('WRITE');
      expect(tableAccess(a, 't2')).toBe('WRITE');
    }
  });

  it('tabela sem concessão é NONE; sem papel nenhum o membro não tem nada', () => {
    const a = access([]);
    expect(tableAccess(a, 't1')).toBe('NONE');
    expect(can(a, 'accounting.read')).toBe(false);
    expect(a.roleKeys).toEqual([]);
  });

  it('ignora papel apagado (soft-delete)', () => {
    const a = access([role('velho', ['dp.manage'], [{ tableId: 't1', access: 'WRITE' }], new Date('2026-12-01')), role('novo', ['documents.use'])]);
    expect(can(a, 'dp.manage')).toBe(false);
    expect(tableAccess(a, 't1')).toBe('NONE');
    expect(a.roleKeys).toEqual(['novo']);
  });

  it('capacidade fora do catálogo nunca concede e é reportada com a chave do papel', () => {
    const vistas: Array<[string, string]> = [];
    const a = mergeAccess([role('x', ['fiscal.read', 'root.all', 7])], membership, {
      onUnknownCapability: (c, k) => vistas.push([c, k]),
    });
    expect([...a.capabilities]).toEqual(['fiscal.read']);
    expect(vistas).toEqual([['root.all', 'x'], ['7', 'x']]);
  });

  it('JSON malformado nunca abre acesso', () => {
    const lixo = [
      role('a', 'accounting.post' as unknown as unknown[]),
      { key: 'b', capabilities: null, tableGrants: { tableId: 't1', access: 'WRITE' } } as RoleRow,
      role('c', [], [null, 'x', { tableId: '', access: 'WRITE' }, { tableId: 't1', access: 'ADMIN' }, { access: 'READ' }, { tableId: 't2', access: 'NONE' }]),
    ];
    const a = access(lixo);
    expect(a.capabilities.size).toBe(0);
    expect(a.tableGrants.size).toBe(0);
  });

  it('unitIds: ausente = todas; lista = as listadas; valor torto fecha em vez de abrir', () => {
    expect(access([], null).unitIds).toBeNull();
    expect(access([], undefined).unitIds).toBeNull();
    expect(access([], ['u1', 'u2']).unitIds).toEqual(['u1', 'u2']);
    expect(access([], ['u1', 5, null]).unitIds).toEqual(['u1']);
    expect(access([], 'u1').unitIds).toEqual([]);
    expect(access([], {}).unitIds).toEqual([]);
  });
});

describe('rowVisibleForUnits', () => {
  it('sem restrição vê tudo; com restrição só as listadas; linha sem unidade segue visível (item 24)', () => {
    expect(rowVisibleForUnits(access([], null), 'u9')).toBe(true);
    const a = access([], ['u1']);
    expect(rowVisibleForUnits(a, 'u1')).toBe(true);
    expect(rowVisibleForUnits(a, 'u2')).toBe(false);
    expect(rowVisibleForUnits(a, null)).toBe(true);
    expect(rowVisibleForUnits(a, undefined)).toBe(true);
    expect(rowVisibleForUnits(access([], []), 'u1')).toBe(false);
  });
});

describe('canGrant (I6, sem escalada)', () => {
  const gerente = access(
    [role('gerente', ['members.manage', 'fiscal.read', 'sales.operate'], [{ tableId: 't1', access: 'WRITE' }, { tableId: 't2', access: 'READ' }])],
  );

  it('o dono concede qualquer coisa', () => {
    expect(canGrant(null, { capabilities: [...CAPABILITIES], tableGrants: [{ tableId: 'qualquer', access: 'WRITE' }] })).toEqual({ ok: true });
  });

  it('aceita quando o concedente tem tudo, no mesmo nível ou abaixo', () => {
    expect(
      canGrant(gerente, {
        capabilities: ['fiscal.read', 'sales.operate'],
        tableGrants: [{ tableId: 't1', access: 'WRITE' }, { tableId: 't1', access: 'READ' }, { tableId: 't2', access: 'READ' }],
      }),
    ).toEqual({ ok: true });
  });

  it('aceita pedido vazio', () => {
    expect(canGrant(gerente, { capabilities: [], tableGrants: [] })).toEqual({ ok: true });
  });

  it('recusa capacidade que o concedente não tem e nomeia a falta', () => {
    expect(canGrant(gerente, { capabilities: ['fiscal.read', 'finance.payables'], tableGrants: [] })).toEqual({
      ok: false,
      reason: 'ESCALATION',
      detail: 'capability:finance.payables',
    });
  });

  it('recusa tabela que o concedente não tem', () => {
    expect(canGrant(gerente, { capabilities: [], tableGrants: [{ tableId: 't9', access: 'READ' }] })).toEqual({
      ok: false,
      reason: 'ESCALATION',
      detail: 'table:t9:READ',
    });
  });

  it('recusa subir o nível: quem só lê não concede escrita', () => {
    expect(canGrant(gerente, { capabilities: [], tableGrants: [{ tableId: 't2', access: 'WRITE' }] })).toEqual({
      ok: false,
      reason: 'ESCALATION',
      detail: 'table:t2:WRITE',
    });
  });

  it('recusa quando uma das duas partes escala, mesmo que a outra esteja certa', () => {
    expect(canGrant(gerente, { capabilities: ['fiscal.read'], tableGrants: [{ tableId: 't2', access: 'WRITE' }] }).ok).toBe(false);
  });

  it('membro sem papel não concede nada além do vazio', () => {
    const sem = access([]);
    expect(canGrant(sem, { capabilities: ['documents.use'], tableGrants: [] }).ok).toBe(false);
    expect(canGrant(sem, { capabilities: [], tableGrants: [] }).ok).toBe(true);
  });
});

describe('recommendGrants (item 25)', () => {
  it('form e kanban dão WRITE; table, calendar, chart e kpi dão READ', () => {
    expect(
      recommendGrants([
        { kind: 'form', tableId: 'a' },
        { kind: 'kanban', tableId: 'b' },
        { kind: 'table', tableId: 'c' },
        { kind: 'calendar', tableId: 'd' },
        { kind: 'chart', tableId: 'e' },
        { kind: 'kpi', tableId: 'f' },
      ]),
    ).toEqual([
      { tableId: 'a', access: 'WRITE' },
      { tableId: 'b', access: 'WRITE' },
      { tableId: 'c', access: 'READ' },
      { tableId: 'd', access: 'READ' },
      { tableId: 'e', access: 'READ' },
      { tableId: 'f', access: 'READ' },
    ]);
  });

  it('a mesma tabela em vários blocos: o maior vence, em qualquer ordem, sem repetir', () => {
    const r1 = recommendGrants([{ kind: 'table', tableId: 'a' }, { kind: 'form', tableId: 'a' }, { kind: 'kpi', tableId: 'a' }]);
    const r2 = recommendGrants([{ kind: 'form', tableId: 'a' }, { kind: 'table', tableId: 'a' }]);
    expect(r1).toEqual([{ tableId: 'a', access: 'WRITE' }]);
    expect(r2).toEqual([{ tableId: 'a', access: 'WRITE' }]);
  });

  it('tela sem bloco não recomenda nada', () => {
    expect(recommendGrants([])).toEqual([]);
  });
});
