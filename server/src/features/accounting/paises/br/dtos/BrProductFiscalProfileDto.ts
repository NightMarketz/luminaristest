import { z } from 'zod';

/**
 * Satélite brasileiro do perfil fiscal do produto (EMISSAO-NATIVA EN-21; F-NE-3 a; ADR-PAIS-NA-BORDA R4, F-PBA-4 a).
 * `cAtivSN` = código de atividade do Simples Nacional, campo I17d da NF-e/NFC-e (NT 2026.005 v1.01, § 2.2 e Grupo I):
 *  - `01` revenda, ou venda de mercadoria industrializada pelo contribuinte (Anexo I)
 *  - `02` demais bens materiais, sem incidência de ICMS (Anexo I)
 *  - `03` venda de mercadoria com industrialização incentivada na Zona Franca de Manaus (Anexo II)
 *  - `04` demais bens materiais com industrialização incentivada na ZFM, sem incidência de ICMS (Anexo II)
 *  - `90` operações não tributáveis
 * Quem exige o código conforme o regime da empresa é a emissão, não o cadastro.
 */
export const PRODUCT_C_ATIV_SN = ['01', '02', '03', '04', '90'] as const;

export const UpsertBrProductFiscalProfileSchema = z
  .object({
    unitId: z.string().min(1),
    /** `null` limpa o código. */
    cAtivSN: z.enum(PRODUCT_C_ATIV_SN).nullable(),
  })
  .strict();
export type UpsertBrProductFiscalProfileInput = z.infer<typeof UpsertBrProductFiscalProfileSchema>;
