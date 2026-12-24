/**
 * API pública de `legalParameters` — o tipo `LinhaLegal` (linha vigente de uma tabela legal), que `accounting` lê
 * nos seus modelos de apuração. Regra `M1` (ADR-MODULE-BOUNDARIES §10): import de outra feature só por `public/`.
 * Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` e `dtos/` desta feature; o tipo mora em
 * `models/legalParameter`. `linhasEmVigor` (função pura do modelo) sai por aqui porque um modelo de outra feature só
 * importa modelo, DTO ou `*.types.ts` (regra `L6`): o snapshot da folha (`dp`) guarda as linhas do IRRF em vigor.
 */
export type { LinhaLegal } from '../models/legalParameter';
export { linhasEmVigor } from '../models/legalParameter';
