'use client';

import { useCallback, useState } from 'react';
import { CrmService } from '../../../lib/services/crm.service';
import type { AdvanceOpportunityInput } from '@/types/contracts/crm/CrmOpportunityDto.gen';

export interface OpportunityAdvanceState {
  /** `true` do envio até o fim do que a tela faz depois dele. */
  advancing: boolean;
  /** Avança a oportunidade de etapa e roda `afterAdvance`; a falha sobe para a tela decidir o aviso. */
  advance: (payload: AdvanceOpportunityInput) => Promise<void>;
}

/**
 * Avanço de etapa da oportunidade no `Opp360Modal` (espelho do `useLeadAdvance`). `afterAdvance` é o que a
 * tela faz depois do envio (recarga e fechamento): roda dentro da mesma janela de `advancing`, como a tela fazia.
 *
 * Forma: `advancing` no lugar do `saving` do BRIEF §5.2, e a ação roda também o `afterAdvance` da tela antes de
 * resolver — a janela de `advancing` cobre o envio e o que vem depois dele.
 */
export function useOpportunityAdvance(afterAdvance: () => Promise<void>): OpportunityAdvanceState {
  const [advancing, setAdvancing] = useState(false);

  const advance = useCallback(
    async (payload: AdvanceOpportunityInput) => {
      setAdvancing(true);
      try {
        await CrmService.advanceOpportunity(payload);
        await afterAdvance();
      } finally {
        setAdvancing(false);
      }
    },
    [afterAdvance],
  );

  return { advancing, advance };
}
