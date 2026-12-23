import type { TenantRole } from 'generated/prisma';
import { isCapability } from '../domain/capabilities';
import type { DismissedGrant, StoredTableGrant, TenantRoleRecord } from '../models/TenantRecords.model';

/** Leitura defensiva das colunas JSON: lixo gravado nunca concede. */
export const stringList = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];

export const unitList = (raw: unknown): string[] | null => (raw === null || raw === undefined ? null : stringList(raw));

function grants(raw: unknown): StoredTableGrant[] {
  if (!Array.isArray(raw)) return [];
  return (raw as (Partial<StoredTableGrant> | null)[]).flatMap((g) =>
    g && typeof g.tableId === 'string' && (g.access === 'READ' || g.access === 'WRITE')
      ? [{ tableId: g.tableId, access: g.access, origin: g.origin === 'SUGGESTED' ? 'SUGGESTED' : 'OWNER', ...(g.screenKey ? { screenKey: g.screenKey } : {}) }]
      : [],
  );
}

function dismissed(raw: unknown): DismissedGrant[] {
  if (!Array.isArray(raw)) return [];
  return (raw as (Partial<DismissedGrant> | null)[]).flatMap((d) =>
    d && typeof d.tableId === 'string' && typeof d.screenKey === 'string' ? [{ tableId: d.tableId, screenKey: d.screenKey }] : [],
  );
}

export function toRoleRecord(r: TenantRole & { _count?: { members: number } }): TenantRoleRecord {
  return {
    id: r.id,
    key: r.key,
    label: r.label,
    capabilities: stringList(r.capabilities).filter(isCapability),
    tableGrants: grants(r.tableGrants),
    dismissedGrants: dismissed(r.dismissedGrants),
    version: r.version,
    memberCount: r._count?.members ?? 0,
    deletedAt: r.deletedAt,
  };
}
