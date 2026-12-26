import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para a política tributária que a guarda fiscal da venda consulta (BE-INCR-PAIS-NA-BORDA-F5 P4;
 * `ADR-PAIS-NA-BORDA`). O `SaleFiscalGuardService` (`features/sales`) é dono da venda, do piso e do rateio do desconto; a
 * política vigente, a base legal da sugestão e o tratamento do kit são do país. O BR implementa em
 * `paises/br/adapters/SaleTaxPolicyBr`. Outra feature importa por `public/saleTaxPolicy` (regra `M1`).
 */
export interface SaleTaxPolicyPort {
  /** `ForbiddenError` quando o papel não pode verificar a venda. */
  assertCanCheckSale(scope: AccountingScope): void;
  politicaVigente(scope: AccountingScope, dia: string): Promise<SaleTaxPolicy>;
  /** Custo de cada serviço no dia; o serviço sem custo informado fica fora do mapa. */
  custosDeServicoVigentes(scope: AccountingScope, serviceRefs: readonly string[], dia: string): Promise<ReadonlyMap<string, SaleServiceCost>>;
  hasActiveAccountant(scope: AccountingScope): Promise<boolean>;
  /** Grava a sugestão (ou reaproveita a igual) e devolve o id. A base legal é do país: não vem de quem chama. */
  proposeSystem(scope: AccountingScope, sugestao: SaleTaxSuggestion): Promise<string>;
  /** O tratamento do kit (principal e acessórios) foi aceito pelo contador? */
  aceita(scope: AccountingScope, key: { practice: 'PRINCIPAL_ACESSORIO'; subjectType: string; subjectId: string }): Promise<boolean>;
  /** Natureza fiscal do item do kit no dia: a do principal, quando a lei do país deixa; senão, a própria. */
  naturezaDoItemDoKit<N extends string>(propria: N, principal: N | null, principalAceito: boolean, dia: string): N;
  /** Trilha da nota barrada pela guarda. */
  auditGuardBlocked(scope: AccountingScope, saleId: string, criterio: string, codes: readonly string[]): Promise<void>;
}

/** O que a guarda lê da política; o resto dela (aprovador, vigência) é do país. */
export interface SaleTaxPolicy {
  criterioAlocacao: 'PROPORCIONAL_CATALOGO' | 'CARGA_TRIBUTARIA';
  pisoServico: 'CUSTO_INFORMADO' | 'CATALOGO_MINIMO' | 'SEM_DESCONTO_ALEM_DO_PROPORCIONAL';
  severidadePisoProporcional: 'WARN' | 'BLOCK';
}

export interface SaleServiceCost {
  custoCents: bigint | null;
  catalogoMinimoCents: bigint | null;
}

export interface SaleTaxSuggestion {
  practice: 'CRITERIO_CARGA';
  subjectType: string;
  subjectId: string;
  estimatedSavingCents: bigint;
  calc: Record<string, unknown>;
}
