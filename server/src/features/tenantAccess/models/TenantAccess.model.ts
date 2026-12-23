/**
 * USUARIOS-DO-TENANT UT-1.2d (dono, 18/12/2026, ponto M4/L5: opção A, "módulo público") — o catálogo e os tipos do acesso.
 * Moram em `models/` para que `public/tenantAccess.types.ts` os reexporte: é o caminho que policy, model e dto de outra
 * feature podem importar (L5/L6, M4). As regras sobre eles (`can`, `tableAccess`…) seguem em `domain/`.
 */

/**
 * Catálogo v1 de capacidades do tenant (BRIEF §4.UT-1). Só áreas Prisma; o DynamicTable é por concessão de tabela
 * (F-UT-4 b), não por capacidade. Sem `modules.manage`: instalar ou sincronizar módulo segue só `ADMIN` (F-UT-7 a,
 * ratificado em 12/12/2026).
 *
 * Só dono, nunca capacidade: cobrança, setup/provision/reset, configuração contábil e fiscal, credenciais (LLM, PSC,
 * certificado), vínculo do contador, teammates e chat.
 */
export const CAPABILITIES = [
  'accounting.read',
  'accounting.post',
  'accounting.approve',
  'accounting.close',
  'accounting.reconcile',
  'finance.payables',
  'finance.receivables',
  'fiscal.read',
  'fiscal.issue',
  'fiscal.file',
  'dp.manage',
  'sales.operate',
  'documents.use',
  'members.manage',
  'screens.manage',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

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

/** Concessão de tabela sugerida por uma tela (F-UT-6). */
export type ScreenGrant = { tableId: string; access: GrantAccess };
