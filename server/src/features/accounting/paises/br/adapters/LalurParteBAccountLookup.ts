import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { ILalurRepository } from '../repositories/ILalurRepository';
import type { TaxBookAccountLookup, TaxBookAccountRef } from '../../../ports/TaxBookAccountLookup';

/**
 * BE-INCR-PAIS-NA-BORDA-F1 A′2: a conta do livro fiscal do BR é a conta da Parte B do e-Lalur (M010). Responde à porta
 * `TaxBookAccountLookup` do centro, repassando o `tx` ao repositório (a validação roda DENTRO da tx do PUT).
 */
export class LalurParteBAccountLookup implements TaxBookAccountLookup {
  constructor(private readonly lalurRepo: Pick<ILalurRepository, 'findParteBById'>) {}

  async findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<TaxBookAccountRef | null> {
    const parteB = await this.lalurRepo.findParteBById(scope, id, tx);
    if (!parteB) return null;
    return { id: parteB.id, label: `${parteB.codCtaB} — ${parteB.descricao}`, deleted: parteB.deletedAt != null };
  }
}
