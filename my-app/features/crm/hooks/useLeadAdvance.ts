'use client';

import { useCallback, useState } from 'react';
import { CrmService } from '../../../lib/services/crm.service';
import type { AdvanceStageInput } from '@/types/contracts/crm/CrmPipelineDto.gen';

export interface LeadAdvanceState {
  /** `true` do envio até o fim da recarga que vem depois dele. */
  advancing: boolean;
  /** Avança o lead de etapa e recarrega; a falha sobe para a tela decidir o aviso. */
  advance: (payload: AdvanceStageInput) => Promise<void>;
}

/**
 * Avanço de etapa da ficha do lead (`pages/crm/leads/[id]`) e do `Lead360Modal`. `afterAdvance` é o
 * que a tela faz depois do envio (na ficha, a recarga; no modal, a recarga e o fechamento): roda dentro
 * da mesma janela de `advancing`, como a tela fazia.
 *
 * Forma: `advancing` no lugar do `saving` do BRIEF §5.2, e a ação roda também o `afterAdvance` da tela antes de
 * resolver — a janela de `advancing` cobre o envio e o que vem depois dele (forma que veio da fase 1, F1-1).
 */
export function useLeadAdvance(afterAdvance: () => Promise<void>): LeadAdvanceState {
  const [advancing, setAdvancing] = useState(false);

  const advance = useCallback(
    async (payload: AdvanceStageInput) => {
      setAdvancing(true);
      try {
        await CrmService.advanceStage(payload);
        await afterAdvance();
      } finally {
        setAdvancing(false);
      }
    },
    [afterAdvance],
  );

  return { advancing, advance };
}
