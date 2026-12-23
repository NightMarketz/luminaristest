import { apiClient } from '../api/api-client';
import type { WithholdingSummaryInput } from '@/types/contracts/accounting/WithholdingDto.gen';

/** Retenções na fonte (`/api/accounting/withholdings/*`), só leitura. Centavos chegam como string (BigInt no servidor). */
export type SufferedWithholdingTotal = WithholdingSummaryInput['sofridas'][number];

export const withholdingsService = {
  /** Item 27: o resumo do mês do fato gerador; `sofridas` = o que os clientes retiveram nos recebimentos do mês, menos o estornado no mês. */
  async summary(unitId: string, competencia: string): Promise<WithholdingSummaryInput> {
    const qs = `unitId=${encodeURIComponent(unitId)}&competencia=${encodeURIComponent(competencia)}`;
    const res = await apiClient.get<{ success: boolean; data: WithholdingSummaryInput }>(`/accounting/withholdings/summary?${qs}`);
    return res.data;
  },
};
