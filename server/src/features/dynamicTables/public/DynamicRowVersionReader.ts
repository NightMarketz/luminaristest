import type { Prisma } from 'generated/prisma';

/**
 * Porta pública da versão atual de uma linha (ledger de versões), lida dentro da transação de quem vai escrever ou já
 * escreveu. Não confere posse: quem chama passa ids de linhas que já resolveu nas tabelas do dono.
 */
export interface DynamicRowVersionReader {
  /** `null` = a linha ainda não tem versão no ledger (criada antes dele). */
  latestVersion(tx: Prisma.TransactionClient, dataId: string): Promise<number | null>;
}
