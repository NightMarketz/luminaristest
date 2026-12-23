import type { TaxAssessment } from 'generated/prisma';
import { apuracoesDoPa } from '../../../../../../lib/mit';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { ConfirmedAssessment, MarkedObligation, ObligationConfirmationPort, OccurrenceRef } from '../../../../ports/ObligationHandlerPort';
import type { IMitExportRepository } from '../../../../repositories/IMitExportRepository';
import type { ITaxAssessmentRepository } from '../../../../repositories/ITaxAssessmentRepository';
import type { OccurrencePreview } from '../../../../models/complianceCycle';
import { ATOR_PLATAFORMA, AVISO_VALOR_MUDOU_APOS_ENTREGA, entrouNoMit, mesmosValores } from '../../../../services/TaxAssessmentRecalcService';
import type { RecalculoView, TaxAssessmentService } from '../../../../services/TaxAssessmentService';
import { AVISO_VALOR_MUDOU_APOS_MARCACAO } from './comum';

export interface Confirmacao<P, C> {
  chain: ObligationConfirmationPort['chain'];
  /** Obrigação do calendário → tributo da apuração. */
  tributos: Readonly<Record<string, string>>;
  /** "2026-T03" → o ano e o período do serviço dono. */
  alvo(period: string): { anoCalendario: number; periodo: string };
  previewSchema: { parse(raw: unknown): P };
  confirmSchema: { parse(raw: unknown): C };
  service: {
    recalcularPeloSistema(scope: AccountingScope, input: P): Promise<RecalculoView>;
    confirmarPeloSistema(scope: AccountingScope, input: C, aviso: string | null): Promise<unknown>;
  };
  provisao: Pick<TaxAssessmentService, 'reconcileProvisaoPeloSistema'>;
  repo: Pick<ITaxAssessmentRepository, 'findMany'>;
  mit: Pick<IMitExportRepository, 'findByYear'>;
}

/** CICLO-FISCAL PR-2 (itens 17 e 18) — IRPJ e CSLL, ou PIS e Cofins: duas linhas de `TaxAssessment` confirmadas numa chamada. */
export class ConfirmacaoDeDoisTributos<P, C> implements ObligationConfirmationPort {
  readonly joint = true;
  readonly chain: ObligationConfirmationPort['chain'];

  constructor(private readonly de: Confirmacao<P, C>) {
    this.chain = de.chain;
  }

  async find(ownerUserId: string, { period }: OccurrenceRef): Promise<ConfirmedAssessment | null> {
    const versoes = await this.versoes(ownerUserId, period);
    const vivas = versoes.filter((r) => r.status === 'CONFIRMED');
    const linhas = vivas.length > 0 ? vivas : this.ultimas(versoes);
    if (linhas.length === 0) return null;
    return {
      live: vivas.length > 0,
      unitId: linhas[0].unitId,
      input: linhas[0].entradaInformada as Record<string, unknown> | null,
      records: Object.fromEntries(
        Object.entries(this.de.tributos).flatMap(([obrigacao, tributo]) =>
          linhas.filter((r) => r.tributo === tributo).map((r) => [obrigacao, { sourceType: 'tax_assessment', sourceId: r.id, preview: valores(r) }]),
        ),
      ),
      confirmedByPersonAt: ultimaPessoa(versoes),
      notice: linhas.find((r) => r.avisoParametroLegal)?.avisoParametroLegal ?? null,
      provisionPending: vivas.length < versoes.length || vivas.some((r) => !r.provisaoEntryId),
    };
  }

  async confirm(scope: AccountingScope, items: Parameters<ObligationConfirmationPort['confirm']>[1]): Promise<void> {
    const { informedInput, period } = items[0].occurrence;
    const valor = Object.assign({}, ...items.map((i) => i.preview.taxes)) as OccurrencePreview['taxes'];
    await this.confirmar(scope, period, informedInput, (tributo) => valor[tributo]?.payableCents);
  }

  async provision(scope: AccountingScope, { records }: ConfirmedAssessment): Promise<void> {
    for (const { sourceId } of Object.values(records)) await this.de.provisao.reconcileProvisaoPeloSistema(scope, sourceId);
  }

  async changed(scope: AccountingScope, { period }: OccurrenceRef, { input }: ConfirmedAssessment): Promise<boolean> {
    const vivas = (await this.versoes(scope.ownerUserId, period)).filter((r) => r.status === 'CONFIRMED');
    return !mesmosValores(await this.recalcular(scope, period, input), vivas);
  }

  async delivered(ownerUserId: string, { period }: OccurrenceRef, marked: readonly MarkedObligation[]): Promise<string | null> {
    const versoes = await this.versoes(ownerUserId, period);
    // Dono, 23/12/2026: o arquivo que a própria rotina gerou, sem marcação de entregue, não é entrega; o de uma pessoa é.
    const dePessoa: Pick<IMitExportRepository, 'findByYear'> = { findByYear: async (dono, ano) => (await this.de.mit.findByYear(dono, ano)).filter((m) => m.geradoPorId !== ATOR_PLATAFORMA) };
    if (await entrouNoMit(dePessoa, ownerUserId, versoes)) return AVISO_VALOR_MUDOU_APOS_ENTREGA;
    // A versão que a DCTFWeb levou pode já ter sido substituída: aqui só interessa em que mês o período é declarado.
    const declaraveis = versoes.map(({ anoCalendario, periodo }) => ({ anoCalendario, periodo, status: 'CONFIRMED', deletedAt: null }));
    const levou = (m: MarkedObligation): boolean => {
      if (m.obligation !== 'DCTFWEB') return m.period === period && m.obligation in this.de.tributos;
      const [ano, mes] = m.period.split('-').map(Number);
      return apuracoesDoPa(declaraveis, ano, mes).length > 0;
    };
    return marked.some(levou) ? AVISO_VALOR_MUDOU_APOS_MARCACAO : null;
  }

  async reconfirm(scope: AccountingScope, { period }: OccurrenceRef, { input, records }: ConfirmedAssessment): Promise<void> {
    const { linhas } = await this.recalcular(scope, period, input);
    await this.confirmar(scope, period, input, (tributo) => linhas[tributo].aPagarCents.toString(), Object.values(records).map((r) => r.sourceId));
  }

  private recalcular(scope: AccountingScope, period: string, input: unknown): Promise<RecalculoView> {
    return this.de.service.recalcularPeloSistema(scope, this.de.previewSchema.parse({ ...(input as object), unitId: scope.unitId, ...this.de.alvo(period) }));
  }

  private async confirmar(scope: AccountingScope, period: string, input: unknown, aPagar: (tributo: string) => string | undefined, supersedesIds?: string[]): Promise<void> {
    const expectedAPagarCents = Object.fromEntries(Object.values(this.de.tributos).map((t) => [t, aPagar(t)]));
    const pedido = { ...((input ?? {}) as object), unitId: scope.unitId, ...this.de.alvo(period), expectedAPagarCents, ...(supersedesIds ? { supersedesIds } : {}) };
    await this.de.service.confirmarPeloSistema(scope, this.de.confirmSchema.parse(pedido), null);
  }

  private async versoes(ownerUserId: string, period: string): Promise<TaxAssessment[]> {
    const tributos = Object.values(this.de.tributos);
    return (await this.de.repo.findMany(ownerUserId, this.de.alvo(period))).filter((r) => tributos.includes(r.tributo));
  }

  /** A última versão de cada tributo. */
  private ultimas(versoes: readonly TaxAssessment[]): TaxAssessment[] {
    const recentes = [...versoes].sort((a, b) => b.confirmedAt.getTime() - a.confirmedAt.getTime());
    return Object.values(this.de.tributos).flatMap((t) => recentes.filter((r) => r.tributo === t).slice(0, 1));
  }
}

const valores = ({ tributo, baseCents, devidoCents, aPagarCents, parametrosSha256, confirmedAt }: TaxAssessment): OccurrencePreview | null =>
  parametrosSha256 === null
    ? null
    : {
        taxes: { [tributo]: { baseCents: baseCents.toString(), dueCents: devidoCents.toString(), payableCents: aPagarCents.toString() } },
        parametersSha256: parametrosSha256,
        notices: [],
        calculatedAt: confirmedAt.toISOString(),
      };

/** A última confirmação que não foi da plataforma. */
export function ultimaPessoa(versoes: ReadonlyArray<{ confirmedById: string; confirmedAt: Date }>): Date | null {
  const datas = versoes.filter((r) => r.confirmedById !== ATOR_PLATAFORMA).map((r) => r.confirmedAt.getTime());
  return datas.length > 0 ? new Date(Math.max(...datas)) : null;
}
