import type { TaxAssessment } from 'generated/prisma';
import { apuracoesDoPa } from '../../../../../../lib/mit';
import type { AssessmentDeliveryPort } from '../../../../ports/AssessmentDeliveryPort';
import type { MarkedObligation } from '../../../../ports/ObligationHandlerPort';
import type { IMitExportRepository } from '../../../../repositories/IMitExportRepository';
import type { ITaxObligationOccurrenceRepository } from '../../../../repositories/ITaxObligationOccurrenceRepository';
import { ATOR_PLATAFORMA, AVISO_VALOR_MUDOU_APOS_ENTREGA, entrouNoMit } from '../../../../services/TaxAssessmentRecalcService';
import { AVISO_VALOR_MUDOU_APOS_MARCACAO } from './comum';

/** A guia do calendário → o tributo da apuração que ela paga. */
export const TRIBUTO_DA_GUIA: Readonly<Record<string, string>> = { DARF_IRPJ: 'IRPJ', DARF_CSLL: 'CSLL', PIS: 'PIS', COFINS: 'COFINS' };

/**
 * Dono, 23/12/2026: o que conta como entrega. O arquivo do MIT que uma pessoa gerou (o da própria rotina, sem marcação,
 * não conta) ou a marcação de cumprida na guia ou na DCTFWeb que leva o período. `versoes` = as linhas do período.
 */
export async function avisoDeEntregue(
  mit: Pick<IMitExportRepository, 'findByYear'>,
  ownerUserId: string,
  versoes: readonly TaxAssessment[],
  tributos: Readonly<Record<string, string>>,
  marked: readonly MarkedObligation[],
): Promise<string | null> {
  const dePessoa: Pick<IMitExportRepository, 'findByYear'> = { findByYear: async (dono, ano) => (await mit.findByYear(dono, ano)).filter((m) => m.geradoPorId !== ATOR_PLATAFORMA) };
  if (await entrouNoMit(dePessoa, ownerUserId, versoes)) return AVISO_VALOR_MUDOU_APOS_ENTREGA;
  // PIS e Cofins são `M11` na apuração e `11` no calendário.
  const periodos = new Set(versoes.map((v) => `${v.anoCalendario}-${v.periodo.replace(/^M/, '')}`));
  // A versão que a DCTFWeb levou pode já ter sido substituída: aqui só interessa em que mês o período é declarado.
  const declaraveis = versoes.map(({ anoCalendario, periodo }) => ({ anoCalendario, periodo, status: 'CONFIRMED', deletedAt: null }));
  const levou = (m: MarkedObligation): boolean => {
    if (m.obligation !== 'DCTFWEB') return periodos.has(m.period) && m.obligation in tributos;
    const [ano, mes] = m.period.split('-').map(Number);
    return apuracoesDoPa(declaraveis, ano, mes).length > 0;
  };
  return marked.some(levou) ? AVISO_VALOR_MUDOU_APOS_MARCACAO : null;
}

/** A mesma regra para o recálculo por lei, que não parte de uma ocorrência: ele lê as marcadas da PJ. */
export class EntregaDaApuracaoBr implements AssessmentDeliveryPort {
  constructor(
    private readonly mit: Pick<IMitExportRepository, 'findByYear'>,
    private readonly occurrences: Pick<ITaxObligationOccurrenceRepository, 'findByYear'>,
  ) {}

  async deliveryNotice(ownerUserId: string, replaced: readonly TaxAssessment[]): Promise<string | null> {
    // A DCTFWeb do fim do ano pode ser um período do ano seguinte, como no MIT.
    const anos = [...new Set(replaced.flatMap((r) => [r.anoCalendario, r.anoCalendario + 1]))];
    const linhas = (await Promise.all(anos.map((ano) => this.occurrences.findByYear(ownerUserId, ano, { state: 'COMPLETED' })))).flat();
    const tributos = Object.fromEntries(Object.entries(TRIBUTO_DA_GUIA).filter(([, t]) => replaced.some((r) => r.tributo === t)));
    return avisoDeEntregue(this.mit, ownerUserId, replaced, tributos, linhas.filter((l) => l.markedById !== null));
  }
}
