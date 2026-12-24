import type { TaxAssessment } from 'generated/prisma';
import { AppError, MitNadaAExportarError } from '../../../../../../lib/errors';
import { anosDoPa, apuracoesDoPa } from '../../../../../../lib/mit';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { ICompanyFiscalProfileRepository } from '../../../../repositories/ICompanyFiscalProfileRepository';
import type { ITaxAssessmentRepository } from '../../../../repositories/ITaxAssessmentRepository';
import type { ObligationCalendarPort } from '../../../../ports/ObligationCalendarPort';
import type { FileOutcome, ObligationFilePort, OccurrenceRef } from '../../../../ports/ObligationHandlerPort';
import type { MitExportService } from '../../../../services/MitExportService';
import { TRIBUTO_DA_GUIA } from './entrega';

const PASSO_HUMANO = 'Arquivo do MIT gerado: importe no MIT, encerre a DCTFWeb no portal e marque aqui como entregue.';
const TROCA = 'Saiu um arquivo novo no lugar do anterior: se você já tinha importado o anterior, importe este.';

const esperando = (code: string, detail: string): FileOutcome => ({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code, detail }] });

/** CICLO-FISCAL PR-3 (item 20) — a DCTFWeb do mês pelo arquivo do MIT. Quem encerra no portal é a pessoa. */
export class MitObrigacaoAdapter implements ObligationFilePort {
  readonly family = 'MIT';
  readonly obligations = ['DCTFWEB'];

  constructor(
    private readonly service: Pick<MitExportService, 'gerarPeloSistema' | 'vigentePeloSistema'>,
    private readonly assessments: Pick<ITaxAssessmentRepository, 'findConfirmedByYear'>,
    private readonly companyProfiles: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly calendar: Pick<ObligationCalendarPort, 'expectedOccurrences'>,
  ) {}

  async generateFile(scope: AccountingScope, { period }: OccurrenceRef): Promise<FileOutcome> {
    const [ano, mes] = period.split('-').map(Number);
    if (mes === 13) return { kind: 'AWAITING_PREREQUISITE', prerequisites: [] }; // a do 13º vem da folha, sem MIT
    const perfil = await this.companyProfiles.findByYear(scope, ano);
    // Simples e MEI não informam no MIT (IN 2.237 art. 8º § 4º): a DCTFWeb deles não tem arquivo nosso.
    if (perfil && perfil.regime !== 'PRESUMIDO' && perfil.regime !== 'REAL') return { kind: 'AWAITING_PREREQUISITE', prerequisites: [] };

    const faltam = await this.porConfirmar(scope.ownerUserId, ano, mes);
    if (faltam.length > 0) return esperando('MIT_APURACAO_PENDENTE', `Falta confirmar a apuração: ${faltam.join(', ')}.`);

    // A troca sai do que está gravado (há outro arquivo no mês): o aviso é o mesmo em toda passada.
    const gerado = (id: string, created: boolean, substituiu: boolean): FileOutcome =>
      ({ kind: 'GENERATED', record: { sourceType: 'mit_export', sourceId: id }, created, humanStep: substituiu ? `${PASSO_HUMANO} ${TROCA}` : PASSO_HUMANO });
    const atual = await this.service.vigentePeloSistema(scope.ownerUserId, ano, mes);
    if (atual && !atual.defasado) return gerado(atual.id, false, atual.substituiu);
    try {
      return gerado((await this.service.gerarPeloSistema(scope, { unitId: scope.unitId, anoCalendario: ano, mes })).id, true, atual !== null);
    } catch (error) {
      // Sem débito do MIT não é dispensa: a DCTFWeb ainda pode ter débito vindo do eSocial ou da Reinf.
      if (error instanceof MitNadaAExportarError) return esperando('MIT_SEM_DEBITO', `${error.message} Não há arquivo do MIT; confira a DCTFWeb no portal.`);
      if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
      return esperando(error.errorCode === 'MIT_LC224_LIMINAR' ? error.errorCode : 'MIT_CADASTRO_INCOMPLETO', error.message);
    }
  }

  /** As guias do calendário que caem neste PA e ainda não têm apuração confirmada. Quem diz o que cai é o `apuracoesDoPa`. */
  private async porConfirmar(ownerUserId: string, ano: number, mes: number): Promise<string[]> {
    const chave = (a: Pick<TaxAssessment, 'tributo' | 'anoCalendario' | 'periodo'>) => `${a.tributo} ${a.anoCalendario}-${a.periodo}`;
    const esperadas: Array<Pick<TaxAssessment, 'tributo' | 'anoCalendario' | 'periodo' | 'status' | 'deletedAt'>> = [];
    const confirmadas: TaxAssessment[] = [];
    for (const a of anosDoPa(ano, mes)) {
      const { occurrences, failures } = (await this.calendar.expectedOccurrences(ownerUserId, a)) ?? { occurrences: [], failures: [] };
      // Sem saber as guias que caem no mês, o MIT sairia incompleto.
      const semPrazo = failures.find((f) => TRIBUTO_DA_GUIA[f.obligation]);
      if (semPrazo) throw semPrazo.error;
      for (const o of occurrences) {
        const tributo = TRIBUTO_DA_GUIA[o.obligation];
        if (!tributo) continue;
        const sufixo = o.period.slice(5);
        // PIS e Cofins são competência no calendário (`01`) e `M01` na apuração.
        const periodo = /^\d{2}$/.test(sufixo) ? `M${sufixo}` : sufixo;
        esperadas.push({ tributo, anoCalendario: a, periodo, status: 'CONFIRMED', deletedAt: null });
      }
      confirmadas.push(...(await this.assessments.findConfirmedByYear(ownerUserId, a)));
    }
    const temos = new Set(apuracoesDoPa(confirmadas, ano, mes).map(chave));
    return apuracoesDoPa(esperadas, ano, mes).map(chave).filter((k) => !temos.has(k));
  }
}
