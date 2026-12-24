/**
 * USUARIOS-DO-TENANT UT-1.2d (dono, 18/12/2026, ponto M4/L5: opção A, "módulo público") — o catálogo do acesso, com os tipos.
 * Fica em `models/` para que `public/tenantAccess.types.ts` o reexporte: é o caminho que policy, model e dto de outra
 * feature podem importar (L5/L6, M4). As regras (`can`, `tableAccess`…) seguem em `domain/`. Os tipos são declarados em
 * `platform/models/TenantAccess.model`, de onde o `AccountingScope` também os lê (PAIS-NA-BORDA F2, item 8).
 */
import type { Capability, GrantAccess } from '../../platform/public/tenantAccess.types';

export type { Capability, GrantAccess, TableAccess, TenantAccess } from '../../platform/public/tenantAccess.types';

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
] as const satisfies readonly Capability[];

type Nenhuma<T extends never> = T;
/** O `satisfies` recusa capacidade fora do tipo; esta linha recusa capacidade do tipo que falte no catálogo. */
export type CapacidadeForaDoCatalogo = Nenhuma<Exclude<Capability, (typeof CAPABILITIES)[number]>>;

/** Concessão de tabela sugerida por uma tela (F-UT-6). */
export type ScreenGrant = { tableId: string; access: GrantAccess };
