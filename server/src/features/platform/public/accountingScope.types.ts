/**
 * Porta pública da feature `platform` para o tipo `AccountingScope` (dono lógico, ator, unidade), que todo módulo recebe
 * nos seus serviços, policies e contratos (ADR-PAIS-NA-BORDA §5, fatia F2, item 7). Arquivo `*.types.ts`: policy, model e
 * dto importam por aqui (`L5`/`L6`); o where-builder sai por `./accountingScope`.
 */
export type { AccountingScope } from '../models/AccountingScope';
