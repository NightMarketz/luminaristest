import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para "esta conta do livro fiscal existe neste escopo?" (BE-INCR-PAIS-NA-BORDA-F1 A′2, F-PBF1-4 a;
 * `ADR-PAIS-NA-BORDA`). A configuração contábil (`AccountingScopeSettingsService`, `AccountingPolicyVersionService`)
 * guarda o id de uma conta do livro fiscal (hoje a Parte B do e-Lalur) sem saber qual livro é: o BR implementa em
 * `paises/br/adapters/LalurParteBAccountLookup` e a factory é o único lugar que o monta. Argumento OBRIGATÓRIO do
 * construtor, como as portas de `LedgerPorts`.
 */
export interface TaxBookAccountRef {
  id: string;
  /** Texto para a tela: no BR, `<codCtaB> — <descricao>`. */
  label: string;
  /** Existe, mas foi arquivada. Quem valida trata como inexistente; o detalhe histórico ainda mostra o rótulo. */
  deleted: boolean;
}

export interface TaxBookAccountLookup {
  /** `null` = não existe no escopo. Com `tx`, lê dentro da transação do chamador (gate autoritativo). */
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<TaxBookAccountRef | null>;
}
