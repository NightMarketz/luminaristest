/**
 * API pública de `legalParameters` — o tipo `LinhaLegal` (linha vigente de uma tabela legal), que `accounting` lê
 * nos seus modelos de apuração. Regra `M1` (ADR-MODULE-BOUNDARIES §10): import de outra feature só por `public/`.
 * Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` e `dtos/` desta feature; o tipo mora em
 * `models/legalParameter`.
 */
export type { LinhaLegal } from '../models/legalParameter';
/** Leitura pura da linha vigente e o erro de parâmetro ausente, para `models/` de outra feature (folha pela L6: só alcança `*.types.ts`). */
export { exigirLinhaVigente, ParametroLegalAusenteError } from '../models/legalParameter';
