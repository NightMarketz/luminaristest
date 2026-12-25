import { apiClient } from '../api/api-client';
import type {
  ComplianceCycleRunResultInput,
  TaxObligationListQueryInput,
  TaxObligationScopeInput,
  TaxObligationViewInput,
} from '@/types/contracts/accounting/ComplianceCycleDto.gen';

/** Calendário de obrigações (`/api/accounting/tax-obligations`, nós CICLO-FISCAL e AGENDA-FISCAL). */
interface Envelope<T> {
  success: boolean;
  data: T;
}

export const taxObligationsService = {
  /** A lista é da empresa inteira; `unitId` só resolve escopo e permissão. */
  async list({ unitId, year }: TaxObligationListQueryInput): Promise<TaxObligationViewInput[]> {
    const p = new URLSearchParams({ unitId, year: String(year) });
    return (await apiClient.get<Envelope<TaxObligationViewInput[]>>(`/accounting/tax-obligations?${p.toString()}`)).data;
  },

  /** "Atualizar agora". Sem toast: 409, 429 e 403 têm texto da própria tela. */
  async run(body: TaxObligationScopeInput): Promise<ComplianceCycleRunResultInput> {
    return (await apiClient.post<Envelope<ComplianceCycleRunResultInput>>('/accounting/tax-obligations/run', body, { silent: true })).data;
  },
};
