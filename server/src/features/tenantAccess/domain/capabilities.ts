/**
 * USUARIOS-DO-TENANT UT-1.1 (item 2; BRIEF §4.UT-1) — catálogo v1 de capacidades do tenant.
 *
 * Só áreas Prisma; o DynamicTable é por concessão de tabela (F-UT-4 b), não por capacidade. Sem `modules.manage`:
 * instalar ou sincronizar módulo segue só `ADMIN` (F-UT-7 a, ratificado em 12/12/2026).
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

const CATALOG: ReadonlySet<string> = new Set(CAPABILITIES);

/** Capacidade do catálogo. Texto fora dele (papel gravado por versão futura ou à mão) nunca concede nada. */
export function isCapability(value: unknown): value is Capability {
  return typeof value === 'string' && CATALOG.has(value);
}
