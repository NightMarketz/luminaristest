import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import { CRITERIO_CARGA_LEGAL_BASIS, naturezaDoItemDoKit } from '../../../models/taxOptimization';
import type { SaleServiceCost, SaleTaxPolicy, SaleTaxPolicyPort, SaleTaxSuggestion } from '../../../ports/SaleTaxPolicyPort';
import type { TaxOptimizationService } from '../../../services/TaxOptimizationService';

/** Base legal por prática. `Record`: prática nova na porta não compila sem a base legal dela. */
const BASE_LEGAL: Record<SaleTaxSuggestion['practice'], typeof CRITERIO_CARGA_LEGAL_BASIS> = {
  CRITERIO_CARGA: CRITERIO_CARGA_LEGAL_BASIS,
};

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P4: a política de eficiência fiscal do BR para a guarda da venda. Repassa ao
 * `TaxOptimizationService`; de seu, só junta a base legal da sugestão e a regra do kit (`models/taxOptimization`).
 */
export class SaleTaxPolicyBr implements SaleTaxPolicyPort {
  constructor(
    private readonly taxOptimization: Pick<
      TaxOptimizationService,
      'politicaVigente' | 'custosDeServicoVigentes' | 'hasActiveAccountant' | 'proposeSystem' | 'aceita' | 'auditGuardBlocked' | 'assertCanCheckSale'
    >,
  ) {}

  assertCanCheckSale(scope: AccountingScope): void {
    this.taxOptimization.assertCanCheckSale(scope);
  }

  politicaVigente(scope: AccountingScope, dia: string): Promise<SaleTaxPolicy> {
    return this.taxOptimization.politicaVigente(scope, dia);
  }

  custosDeServicoVigentes(scope: AccountingScope, serviceRefs: readonly string[], dia: string): Promise<ReadonlyMap<string, SaleServiceCost>> {
    return this.taxOptimization.custosDeServicoVigentes(scope, serviceRefs, dia);
  }

  hasActiveAccountant(scope: AccountingScope): Promise<boolean> {
    return this.taxOptimization.hasActiveAccountant(scope);
  }

  proposeSystem(scope: AccountingScope, sugestao: SaleTaxSuggestion): Promise<string> {
    return this.taxOptimization.proposeSystem(scope, { ...sugestao, legalBasis: BASE_LEGAL[sugestao.practice] });
  }

  aceita(scope: AccountingScope, key: { practice: 'PRINCIPAL_ACESSORIO'; subjectType: string; subjectId: string }): Promise<boolean> {
    return this.taxOptimization.aceita(scope, key);
  }

  naturezaDoItemDoKit<N extends string>(propria: N, principal: N | null, principalAceito: boolean, dia: string): N {
    return naturezaDoItemDoKit(propria, principal, principalAceito, dia);
  }

  auditGuardBlocked(scope: AccountingScope, saleId: string, criterio: string, codes: readonly string[]): Promise<void> {
    return this.taxOptimization.auditGuardBlocked(scope, saleId, criterio, codes);
  }
}
