import prisma from '../../../../../lib/prisma';
import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../../../platform/public/accountingScope';
import type { IbsCbsCreditoNota } from '../../../models/ibsCbsCredito';
import { separarCreditoPisCofins, type CreditoPisCofinsNota, type RazaoCreditoPisCofins } from '../../../models/pisCofinsParams';
import type { IPayableTaxCreditRepository } from './IPayableTaxCreditRepository';

/** Leitura de `prisma.payable` para os créditos de tributo do BR. Tenancy em dois níveis; a escrita é do `PayableRepository`. */
export class PayableTaxCreditRepository implements IPayableTaxCreditRepository {
  public async findPisCofinsCredits(
    scope: AccountingScope,
    from: string,
    to: string,
    razao: RazaoCreditoPisCofins,
    tx?: Prisma.TransactionClient,
  ): Promise<CreditoPisCofinsNota[]> {
    const rows = await (tx ?? prisma).payable.findMany({
      where: {
        ...accountingScopeWhere(scope),
        deletedAt: null,
        status: { not: 'CANCELLED' },
        issueDate: { gte: `${from}T00:00:00.000Z`, lte: `${to}T00:00:00.000Z` },
        recoverableTaxLines: { contains: '"PIS_COFINS"' },
      },
      orderBy: [{ issueDate: 'asc' }, { createdAt: 'asc' }],
    });
    const out: CreditoPisCofinsNota[] = [];
    for (const row of rows) {
      const lines = JSON.parse(row.recoverableTaxLines!) as { kind: string; amountCents: number; baseCents?: number; pisCents?: number; cofinsCents?: number }[];
      // O DTO aceita até 2 linhas PIS_COFINS num POST manual: soma todas, como o `payable.created` (review #521, achado 1).
      const partes = lines.filter((l) => l.kind === 'PIS_COFINS').map((l) => ({ amountCents: l.amountCents, ...separarCreditoPisCofins(l, razao) }));
      if (partes.length === 0) continue;
      out.push({
        payableId: row.id,
        documentNumber: row.documentNumber,
        issueDate: row.issueDate.toISOString().slice(0, 10),
        amountCents: partes.reduce((a, p) => a + p.amountCents, 0),
        baseCents: partes.every((p) => p.baseCents !== null) ? partes.reduce((a, p) => a + p.baseCents!, 0) : null,
        pisCents: partes.reduce((a, p) => a + p.pisCents, 0),
        cofinsCents: partes.reduce((a, p) => a + p.cofinsCents, 0),
        derivado: partes.some((p) => p.derivado),
      });
    }
    return out;
  }

  public async findIbsCbsCredits(scope: AccountingScope, ate: string, tx?: Prisma.TransactionClient): Promise<IbsCbsCreditoNota[]> {
    const rows = await (tx ?? prisma).payable.findMany({
      where: {
        ...accountingScopeWhere(scope),
        deletedAt: null,
        status: { not: 'CANCELLED' },
        issueDate: { lte: `${ate}T00:00:00.000Z` },
        recoverableTaxLines: { contains: '"tributo"' },
      },
      orderBy: [{ issueDate: 'asc' }, { createdAt: 'asc' }],
    });
    const out: IbsCbsCreditoNota[] = [];
    for (const row of rows) {
      const lines = JSON.parse(row.recoverableTaxLines!) as Array<{ tributo?: 'IBS' | 'CBS'; amountCents: number; status?: 'PENDENTE' | 'APROPRIADO'; apropriadoEm?: string; usoConsumoCents?: number }>;
      for (const l of lines) {
        if (!l.tributo || !l.status) continue;
        out.push({
          payableId: row.id,
          documentNumber: row.documentNumber,
          issueDate: row.issueDate.toISOString().slice(0, 10),
          tributo: l.tributo,
          amountCents: BigInt(l.amountCents),
          status: l.status,
          apropriadoEm: l.apropriadoEm ?? null,
          usoConsumoCents: BigInt(l.usoConsumoCents ?? 0),
        });
      }
    }
    return out;
  }
}
