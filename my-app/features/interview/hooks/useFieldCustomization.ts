import { useCallback } from 'react';
import {
  InterviewApiError,
  InterviewService,
  type CustomizeFieldsResult,
} from '../../../lib/services/interview.service';
import type { CustomizeFieldsDtoInput } from '@/types/contracts/interview/CustomizeFields.dto.gen';

export interface FieldCustomization {
  /** Mensagem, decisão ou edição manual da sessão de campos; a falha sobe para a tela. */
  customizeFields: (input: CustomizeFieldsDtoInput) => Promise<CustomizeFieldsResult>;
  /** Corpo de erro da rota (`{}` quando a falha não veio dela): a tela ramifica pelo `code`. */
  errorBody: (error: unknown) => Record<string, unknown>;
}

/**
 * Customização de campos do onboarding (`RightSidebar` e `AIChatMode`). A ação devolve a
 * Promise e o hook não guarda estado: proposta, histórico, aviso e sessão perdida seguem
 * no componente, que decide pelo `code` do corpo de erro.
 */
export function useFieldCustomization(): FieldCustomization {
  const customizeFields = useCallback(
    (input: CustomizeFieldsDtoInput) => InterviewService.customizeFields(input),
    [],
  );

  const errorBody = useCallback(
    (error: unknown): Record<string, unknown> => (error instanceof InterviewApiError ? error.body : {}),
    [],
  );

  return { customizeFields, errorBody };
}
