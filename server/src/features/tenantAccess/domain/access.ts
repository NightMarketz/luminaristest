/**
 * USUARIOS-DO-TENANT UT-1.1 (item 2; BRIEF §4.UT-1, I3 e I6) — o acesso de um funcionário e as regras puras sobre ele.
 *
 * Tudo aqui é função pura: sem I/O, sem relógio, sem Prisma. `access === null` é o dono do tenant: vê e faz tudo, como
 * hoje (I3). Quem decide a concessão por tabela e por capacidade é o papel gravado (F-UT-4 b, F-UT-6); nada é deduzido
 * em tempo de execução.
 */
import { isCapability, type Capability } from './capabilities';

export type TableAccess = 'NONE' | 'READ' | 'WRITE';
export type GrantAccess = Exclude<TableAccess, 'NONE'>;

export interface TenantAccess {
  membershipId: string;
  roleKeys: readonly string[];
  capabilities: ReadonlySet<Capability>;
  /** Maior acesso vence na união dos papéis. */
  tableGrants: ReadonlyMap<string, GrantAccess>;
  /** `null` = todas as unidades (F-UT-5 b). */
  unitIds: readonly string[] | null;
}

/** Papel vivo como gravado: `capabilities` e `tableGrants` são JSON e podem trazer lixo; a leitura é defensiva. */
export interface RoleRow {
  key: string;
  capabilities: unknown;
  tableGrants: unknown;
  deletedAt?: Date | null;
}

export interface MembershipRow {
  id: string;
  unitIds: unknown;
}

/** Concessão de tabela sugerida por uma tela (F-UT-6). */
export type ScreenGrant = { tableId: string; access: GrantAccess };
export type ScreenBlock = { kind: 'form' | 'kanban' | 'table' | 'calendar' | 'chart' | 'kpi'; tableId: string };

export type GrantWanted = {
  capabilities: readonly Capability[];
  tableGrants: readonly { tableId: string; access: GrantAccess }[];
};
export type GrantVerdict = { ok: true } | { ok: false; reason: 'ESCALATION'; detail: string };

const RANK: Readonly<Record<TableAccess, number>> = { NONE: 0, READ: 1, WRITE: 2 };

function isGrantAccess(value: unknown): value is GrantAccess {
  return value === 'READ' || value === 'WRITE';
}

/** Capacidade do funcionário. `null` (dono) sempre pode. */
export function can(access: TenantAccess | null, cap: Capability): boolean {
  return access === null ? true : access.capabilities.has(cap);
}

/** Acesso à tabela. `null` (dono) escreve em tudo; tabela sem concessão é `NONE`. */
export function tableAccess(access: TenantAccess | null, tableId: string): TableAccess {
  if (access === null) return 'WRITE';
  return access.tableGrants.get(tableId) ?? 'NONE';
}

/** Filtro por unidade (item 24): sem restrição ou linha sem unidade seguem visíveis; com restrição, só as listadas. */
export function rowVisibleForUnits(access: TenantAccess | null, rowUnitId: string | null | undefined): boolean {
  if (access === null || access.unitIds === null) return true;
  if (rowUnitId === null || rowUnitId === undefined) return true;
  return access.unitIds.includes(rowUnitId);
}

/**
 * Sem escalada (I6): quem concede só concede capacidade e tabela que ele mesmo tem, no mesmo nível ou abaixo. `null` é o
 * dono. O `detail` nomeia a primeira falta (para o 403 `GRANT_ESCALATION`); quem não pode `members.manage` sobre outro
 * `members.manage` é da policy do UT-2, não daqui.
 */
export function canGrant(granter: TenantAccess | null, wanted: GrantWanted): GrantVerdict {
  if (granter === null) return { ok: true };
  for (const cap of wanted.capabilities) {
    if (!granter.capabilities.has(cap)) return { ok: false, reason: 'ESCALATION', detail: `capability:${cap}` };
  }
  for (const grant of wanted.tableGrants) {
    if (RANK[tableAccess(granter, grant.tableId)] < RANK[grant.access]) {
      return { ok: false, reason: 'ESCALATION', detail: `table:${grant.tableId}:${grant.access}` };
    }
  }
  return { ok: true };
}

export interface MergeOptions {
  /** Chamado uma vez por capacidade desconhecida em papel vivo (a leitura a ignora; o chamador loga). */
  onUnknownCapability?: (capability: string, roleKey: string) => void;
}

/**
 * União dos papéis vivos da membership. Só concessões gravadas (F-UT-6): capacidade fora do catálogo é ignorada e
 * reportada, nunca concede; concessão malformada é descartada; na mesma tabela, `WRITE` vence `READ`. `unitIds` ausente
 * = todas; valor que não seja lista de texto fecha (lista vazia), nunca abre.
 */
export function mergeAccess(roles: readonly RoleRow[], m: MembershipRow, options: MergeOptions = {}): TenantAccess {
  const capabilities = new Set<Capability>();
  const tableGrants = new Map<string, GrantAccess>();
  const roleKeys: string[] = [];

  for (const role of roles) {
    if (role.deletedAt) continue;
    if (!roleKeys.includes(role.key)) roleKeys.push(role.key);

    if (Array.isArray(role.capabilities)) {
      for (const cap of role.capabilities) {
        if (isCapability(cap)) capabilities.add(cap);
        else options.onUnknownCapability?.(String(cap), role.key);
      }
    }
    if (Array.isArray(role.tableGrants)) {
      for (const raw of role.tableGrants) {
        const g = raw as { tableId?: unknown; access?: unknown } | null;
        if (!g || typeof g.tableId !== 'string' || g.tableId === '' || !isGrantAccess(g.access)) continue;
        const current = tableGrants.get(g.tableId);
        if (current === undefined || RANK[g.access] > RANK[current]) tableGrants.set(g.tableId, g.access);
      }
    }
  }

  return { membershipId: m.id, roleKeys, capabilities, tableGrants, unitIds: parseUnitIds(m.unitIds) };
}

function parseUnitIds(raw: unknown): readonly string[] | null {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return [];
  return raw.filter((u): u is string => typeof u === 'string');
}

/** Blocos de uma tela → concessões recomendadas (item 25): `form`/`kanban` → `WRITE`; o resto → `READ`; o maior vence. */
export function recommendGrants(blocks: readonly ScreenBlock[]): ScreenGrant[] {
  const byTable = new Map<string, GrantAccess>();
  for (const block of blocks) {
    const wanted: GrantAccess = block.kind === 'form' || block.kind === 'kanban' ? 'WRITE' : 'READ';
    const current = byTable.get(block.tableId);
    if (current === undefined || RANK[wanted] > RANK[current]) byTable.set(block.tableId, wanted);
  }
  return [...byTable].map(([tableId, access]) => ({ tableId, access }));
}
