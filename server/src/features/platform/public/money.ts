/**
 * Porta pública da feature `platform` para dinheiro em centavos (`models/money`), primitiva de todos os módulos
 * (ADR-PAIS-NA-BORDA §5, fatia F2; F-PBF2-1 a). Só reexporta por nome; o teto e as conversões moram em `models/money`.
 */
export { MAX_CENTS, centsFromDb, centsFromDbNullable } from '../models/money';
