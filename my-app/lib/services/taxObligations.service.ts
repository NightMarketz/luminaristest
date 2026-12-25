import { apiClient } from '../api/api-client';
import type {
  ComplianceCycleRunResultInput,
  TaxObligationInputInput,
  TaxObligationListQueryInput,
  TaxObligationMarkInput,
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

  // Ações de uma obrigação: `silent` porque o texto do erro é da tela.
  async mark(id: string, body: TaxObligationMarkInput): Promise<TaxObligationViewInput> {
    return (await apiClient.patch<Envelope<TaxObligationViewInput>>(`/accounting/tax-obligations/${id}`, body, { silent: true })).data;
  },

  async unmark(id: string, body: TaxObligationScopeInput): Promise<TaxObligationViewInput> {
    return (await apiClient.post<Envelope<TaxObligationViewInput>>(`/accounting/tax-obligations/${id}/unmark`, body, { silent: true })).data;
  },

  /** O que entra no cálculo. O servidor grava na família inteira do período (IRPJ e CSLL). */
  async setInput(id: string, body: TaxObligationInputInput): Promise<TaxObligationViewInput> {
    return (await apiClient.put<Envelope<TaxObligationViewInput>>(`/accounting/tax-obligations/${id}/input`, body, { silent: true })).data;
  },

  async reprocess(id: string, body: TaxObligationScopeInput): Promise<TaxObligationViewInput> {
    return (await apiClient.post<Envelope<TaxObligationViewInput>>(`/accounting/tax-obligations/${id}/reprocess`, body, { silent: true })).data;
  },
};
