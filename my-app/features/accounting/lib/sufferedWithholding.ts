import type { RegisterReceiptPayload } from '../../../lib/services/accountsReceivable.service';
import { parseBrl } from './parseBrl';

type Withholding = NonNullable<RegisterReceiptPayload['withholdings']>[number];
export type SufferedTributo = Withholding['tributo'];

/** Ordem do contrato (`SufferedWithholdingInput`). O ISS fica fora: a dedução é na emissão da NFS-e. */
export const SUFFERED_TRIBUTOS: readonly SufferedTributo[] = ['IRRF', 'CSLL', 'COFINS', 'PIS', 'INSS'];

export interface WithholdingRow {
  tributo: SufferedTributo;
  amount: string;
  documento: string;
}

export type WithholdingRowsError = 'withholdingIncomplete' | 'withholdingExceeds';

export interface WithholdingBuild {
  withholdings: Withholding[];
  totalCents: number;
  /** O que entra no banco: o saldo do título menos o que o cliente reteve. */
  cashCents: number;
  error: WithholdingRowsError | null;
}

/** Linhas digitadas → corpo do recebimento. O servidor soma caixa + retenções para abater o saldo, então o caixa sai líquido. */
export function buildWithholdings(rows: readonly WithholdingRow[], remainingCents: number): WithholdingBuild {
  const withholdings = rows.map((r) => ({ tributo: r.tributo, amountCents: parseBrl(r.amount), documento: r.documento.trim() }));
  const totalCents = withholdings.reduce((s, w) => s + w.amountCents, 0);
  const cashCents = remainingCents - totalCents;
  const incomplete = withholdings.some((w) => w.amountCents <= 0 || w.documento === '');
  return { withholdings, totalCents, cashCents, error: incomplete ? 'withholdingIncomplete' : cashCents <= 0 ? 'withholdingExceeds' : null };
}

/** Próxima linha: o primeiro tributo ainda não informado (o servidor recusa repetido); o comprovante costuma ser um só. */
export function nextWithholdingRow(rows: readonly WithholdingRow[]): WithholdingRow | null {
  const tributo = SUFFERED_TRIBUTOS.find((x) => !rows.some((r) => r.tributo === x));
  return tributo ? { tributo, amount: '', documento: rows[rows.length - 1]?.documento ?? '' } : null;
}
