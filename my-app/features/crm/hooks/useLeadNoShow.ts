'use client';

import { useCallback } from 'react';
import { CrmService } from '../../../lib/services/crm.service';
import type { RecordNoShowInput } from '@/types/contracts/crm/CrmPipelineDto.gen';

export interface LeadNoShowActions {
  /** Registra o no-show da reunião (o servidor grava a atividade e atualiza o lead na mesma transação). A falha sobe para a tela. */
  recordNoShow: (payload: RecordNoShowInput) => Promise<unknown>;
}

/**
 * No-show de reunião do lead (`Lead360Modal`).
 *
 * Forma: só a ação, sem `saving` (BRIEF §5.2) — a janela de "salvando" da tela cobre também a recarga e o
 * fechamento do modal, que são dela.
 */
export function useLeadNoShow(): LeadNoShowActions {
  const recordNoShow = useCallback((payload: RecordNoShowInput) => CrmService.recordNoShow(payload), []);
  return { recordNoShow };
}
