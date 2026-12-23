import type { ObligationDeclarationPort } from '../../../../ports/ObligationHandlerPort';

const PASSO_HUMANO: Readonly<Record<string, string>> = {
  DEFIS: 'A DEFIS é feita no Portal do Simples Nacional. Depois de entregar, marque aqui como entregue.',
  PGDAS_D_ANUAL: 'O bloco anual do PGDAS-D é preenchido no Portal do Simples Nacional. Depois de entregar, marque aqui como entregue.',
  DASN_SIMEI: 'A DASN-SIMEI é feita no portal do Simples Nacional/MEI. Depois de entregar, marque aqui como entregue.',
};

/** CICLO-FISCAL PR-3 (item 22) — as declarações anuais do Simples e do MEI: o sistema não gera, a pessoa faz no portal. */
export class DeclaracoesNoPortalAdapter implements ObligationDeclarationPort {
  readonly obligations = Object.keys(PASSO_HUMANO);

  humanStep(obligation: string): string {
    return PASSO_HUMANO[obligation];
  }
}
