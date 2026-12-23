import type { TaxAssessment } from 'generated/prisma';
import type { AccountingScope } from './AccountingScope';

/**
 * FIX-TESTES item 5, lotes 6 e 7 — o nome pelo qual a mensagem de erro cita um registro (F-MSG-2 a1): nunca o id interno.
 * Registro lido fora da unidade do pedido sai sem nome nem número: quem pediu pode não ter acesso à outra unidade.
 */

/** Dia-calendário ('AAAA-MM-DD' ou Date à meia-noite UTC) em dd/mm/aaaa. Instante real passa antes por `scopeDay`. */
export const dataBr = (dia: string | Date): string => (typeof dia === 'string' ? dia : dia.toISOString()).slice(0, 10).split('-').reverse().join('/');

/** 'T01' → "do 1º trimestre/2026"; 'A00' → "do ajuste anual/2026"; 'A02', 'M02' → "de 02/2026". */
export function periodoDaApuracao(ano: number, periodo: string): string {
  if (periodo.startsWith('T')) return `do ${Number(periodo.slice(1))}º trimestre/${ano}`;
  return periodo === 'A00' ? `do ajuste anual/${ano}` : `de ${periodo.slice(1)}/${ano}`;
}

/** Apuração de IRPJ, CSLL, PIS ou COFINS (`periodo`) ou de IBS/CBS (`mes`): tributo + período. */
type ApuracaoCitada = Pick<TaxAssessment, 'unitId' | 'tributo' | 'anoCalendario'> & ({ periodo: string } | { mes: number });

export const mesmaUnidade = (scope: Pick<AccountingScope, 'unitId'>, row: { unitId: string }): boolean => row.unitId === scope.unitId;

export function describeApuracao(scope: Pick<AccountingScope, 'unitId'>, row: ApuracaoCitada): string {
  if (!mesmaUnidade(scope, row)) return 'outra apuração';
  const periodo = 'mes' in row ? `M${String(row.mes).padStart(2, '0')}` : row.periodo;
  return `apuração de ${row.tributo} ${periodoDaApuracao(row.anoCalendario, periodo)}`;
}

/**
 * "da apuração … (lançamento nº 3 de 31/03/2026 — Provisão de IRPJ — T01/2026)": a apuração e o lançamento que ela gerou.
 * A descrição gravada no Diário termina em "(apuração <id>)"; o sufixo sai só daqui, o lançamento não muda.
 */
export function daApuracaoComLancamento(
  scope: Pick<AccountingScope, 'unitId'>,
  row: ApuracaoCitada & { id: string },
  entry: { entryNumber: number | null; date: Date; description: string },
): string {
  if (!mesmaUnidade(scope, row)) return 'de outra apuração';
  const numero = entry.entryNumber === null ? 'lançamento sem número' : `lançamento nº ${entry.entryNumber}`;
  return `da ${describeApuracao(scope, row)} (${numero} de ${dataBr(entry.date)} — ${entry.description.replace(` (apuração ${row.id})`, '')})`;
}
