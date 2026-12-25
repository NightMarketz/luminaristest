/**
 * Porta pública da feature `platform` para dinheiro em centavos (`models/money`), primitiva de todos os módulos
 * (ADR-PAIS-NA-BORDA §5, fatia F2; F-PBF2-1 a). Só reexporta por nome; o teto, as conversões, o
 * arredondamento e o texto em reais moram em `models/money`.
 */
export { MAX_CENTS, brl, centsFromDb, centsFromDbNullable, divHalfUp } from '../models/money';
