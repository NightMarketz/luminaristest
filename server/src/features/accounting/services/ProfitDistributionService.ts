/**
 * ProfitDistributionService — distribuição de lucros com IRRF (BE-INCR-IRRF-DISTRIBUICAO PR-2). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='profit.distribution', sourceId=<id do evento>) na `dataEvento`; gate de período
 *              dentro da tx do postEntry e, antes do evento, a prévia `validateEntry` (período fechado ⇒ nada grava)
 *              teste: profitDistribution.integration.test.ts › "item 17: período fechado ⇒ ACCOUNTING_PERIOD_NOT_OPEN e nada grava (nem evento, nem lançamento)"
 *              cancelamento: reverseEntry na `dataEvento` (idempotente e anterior ao gate de período), só depois da intenção gravada
 *              teste: profitDistribution.integration.test.ts › "item 1.3: gate ⇒ nada persiste (não é o último, período fechado e lançamento conciliado recusam antes da intenção e do estorno)"
 *   commit 2 — subrazão: CAS PENDING_POST → POSTED + entryId `where entryId null`, sem tx de razão
 *              teste: profitDistribution.integration.test.ts › "item 17 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 *              cancelamento (BE-INCR-CANCELAMENTO-CANCELLING PR-1, c4d3): CAS de INTENÇÃO POSTED → CANCELLING ANTES do estorno; CANCELLING →
 *              CANCELLED depois. Falha depois da intenção não compensa: o evento fica CANCELLING
 *              teste: profitDistribution.integration.test.ts › "item 1.3: queda ENTRE a intenção e o estorno ⇒ CANCELLING com o razão intacto; a nova chamada estorna uma vez e conclui com a data e o motivo gravados"
 *              lançamento estornado à mão antes do vínculo (bfe4; dono, 23/12, "Pode liberar"): sem efeito no razão, o cancelamento
 *              vincula e conclui numa tx só (cancelarPresa)
 *              teste: profitDistribution.integration.test.ts › "200, um lançamento e um estorno antes e depois, vínculo, autor, motivo e uma trilha de cada; período fechado não impede; repetir dá o 409 de sempre"
 *   reconcile — reconcileLancamento() (POST /profit-distributions/:id/lancamento): read-first pela fonte, idempotente
 *              teste: profitDistribution.integration.test.ts › "item 17 (reconcile): 2ª chamada não lança de novo e devolve o mesmo entryId"
 *              cancelamento preso: repetir cancel() ou redriveCancelling() (rescan da bandeja `profit_distribution.cancel`); idempotente
 *              teste: profitDistribution.integration.test.ts › "item 1.8: redriveCancelling conclui, classifica a falha e é no-op fora de CANCELLING; o rescan da bandeja o despacha por profit_distribution.cancel"
 *   fora da tx — o evento (commit "0", PENDING_POST) commita ANTES em runTransaction próprio, com a soma do mês e o
 *              aviso de saldo dentro dela; falha do lançamento deixa o evento pendente (log), sem desfazê-lo
 *              teste: profitDistribution.integration.test.ts › "item 17 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 */
import type { Account, Prisma, ProfitDistributionEvent } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, RetencaoExcedePagamentoError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { exigirLinhaVigente, parametrosUsados, type LinhaLegal } from '../../legalParameters/models/legalParameter';
import { anoTerminaAntesDoMarco, dataDoMarco } from '../models/marcoLegal';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IProfitDistributionRepository, TotalPorConta } from '../repositories/IProfitDistributionRepository';
import type { IPartnerRepository } from '../repositories/IPartnerRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { AuditService } from '../../platform/public/audit';
import { numeroNoDiario, type EntryStanding, type PostingService } from './PostingService';
import { cancelFailureResult, type CancelRedriveResult, type ReconcilePendingRecorder } from './reconcilePendingRecorder';
import type {
  CancelProfitDistributionInput,
  IrrfMensal,
  IrrfMensalQuery,
  MemoriaDistribuicao,
  ProfitDistributionInput,
  ProfitDistributionPreview,
} from '../dtos/ProfitDistributionDto';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import { LUCROS_ACUMULADOS_GRUPO_CODE, RESERVAS_LUCROS_GRUPO_CODE, isCodeUnder } from '../fixtures/ChartOfAccountsFixture';
import {
  CODIGO_RECEITA_DIVIDENDOS,
  PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE,
  PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE,
  STATUS_QUE_SOMAM,
  brutoMinimo,
  calcularMes,
  sugestao,
  tetoSemRetencao,
  vencimentoIrrfDividendos,
  type CalculoMes,
  type EventoDoMes,
  type ParametrosIrrf,
} from '../models/profitDistribution';

export const PROFIT_DISTRIBUTION_SOURCE_TYPE = 'profit.distribution';
export const PROFIT_DISTRIBUTION_CREATED = 'profit_distribution.created';
export const PROFIT_DISTRIBUTION_CANCEL_REQUESTED = 'profit_distribution.cancel_requested';
export const PROFIT_DISTRIBUTION_CANCELLED = 'profit_distribution.cancelled';

/** Item 18 (dono, questionário de 2026-10-23: "Plano padrão") — lucros acumulados (2.3.1) e reservas de lucros (2.3.3). */
export const PREFIXOS_SALDO_LUCRO = [LUCROS_ACUMULADOS_GRUPO_CODE, RESERVAS_LUCROS_GRUPO_CODE] as const;
const AVISO_SALDO_LUCRO =
  'distribuição acima do lucro apurado: risco de devolução ou de tributação; IN 1.500 art. 8º § 1º';

export interface ProfitDistributionView {
  id: string;
  unitId: string;
  partnerId: string;
  evento: string;
  dataEvento: string;
  competencia: string;
  debitoAccountId: string;
  contraAccountId: string;
  brutoCents: number;
  irrfCents: number;
  liquidoCents: number;
  origemLucro: string;
  anoResultado: number | null;
  aprovadoEm: string | null;
  atoSourceDocumentId: string | null;
  memoria: MemoriaDistribuicao;
  parametrosSha256: string;
  avisoSaldoLucro: string | null;
  status: string;
  entryId: string | null;
  cancelledAt: string | null;
}

/** O que a prévia e a gravação compartilham: sócio, contas e parâmetros já validados. */
interface Preparo {
  s: AccountingScope;
  taxId: string;
  tipoPessoa: string;
  competencia: string;
  contraAccountId: string;
  irrfRecolherAccountId: string | null;
  params: ParametrosIrrf;
  linhas: LinhaLegal[];
  transicao: { linhaId: string; valor: string } | null;
}

/**
 * BE-INCR-IRRF-DISTRIBUICAO PR-2 (BRIEF itens 10–21) — evento de distribuição de lucros (crédito, pagamento, emprego ou
 * entrega: F-IRD-4, o primeiro evento) com o IRRF do art. 6º-A da Lei 9.250 [D05]. A soma do mês é por `taxId` na PJ
 * inteira (todas as unidades), dentro da tx que grava o evento (item 12). Policy: a régua da apuração de tributos
 * (`canManageTaxAssessment`/`canReadTaxAssessment`) — o evento gera retenção e DARF.
 */
export class ProfitDistributionService {
  constructor(
    private readonly repo: IProfitDistributionRepository,
    private readonly partnerRepo: Pick<IPartnerRepository, 'findById'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly postingService: Pick<PostingService, 'postEntry' | 'validateEntry' | 'reverseEntry' | 'findEntryBySource' | 'findEntryStanding' | 'assertPeriodOpenFor'>,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    private readonly pendingRecorder: ReconcilePendingRecorder,
  ) {}

  /** Item 15 (F-IRD-5R) — teto sem retenção, IRRF que o evento geraria e a sugestão. Nada grava. */
  async preview(scope: AccountingScope, input: ProfitDistributionInput): Promise<ProfitDistributionPreview> {
    this.assertRead(scope);
    const p = await this.preparar(scope, input);
    const outros = (await this.repo.listDoMes(scope.ownerUserId, p.taxId, p.competencia, STATUS_QUE_SOMAM)).map(toEventoDoMes);
    const bruto = BigInt(input.brutoCents);
    const calc = calcularMes(outros, { brutoCents: bruto, origemLucro: input.origemLucro }, p.params, p.tipoPessoa);
    const excede = calc.irrfEventoCents > bruto;
    return {
      competencia: p.competencia,
      somaMesCents: Number(calc.somaMesCents),
      baseMesCents: Number(calc.baseMesCents),
      devidoMesCents: Number(calc.devidoMesCents),
      jaRetidoCents: Number(calc.jaRetidoCents),
      irrfEventoCents: Number(calc.irrfEventoCents),
      liquidoCents: Number(bruto - calc.irrfEventoCents),
      tetoSemRetencaoCents: p.tipoPessoa === 'PJ' ? Number(p.params.limiteMensalCents) : Number(tetoSemRetencao(outros, p.params)),
      brutoMinimoCents: excede ? Number(brutoMinimo(outros, input.origemLucro, p.params, p.tipoPessoa)) : null,
      sugestao: sugestao(outros, calc, bruto, p.params, p.tipoPessoa),
      avisoSaldoLucro: await this.avisoSaldoLucro(scope.ownerUserId, input.dataEvento, bruto),
    };
  }

  /**
   * Itens 12, 16, 17 e 18 — grava o evento (`PENDING_POST`) com a soma do mês recalculada DENTRO da tx e lança em
   * seguida. Período fechado ⇒ a prévia do lançamento recusa antes de gravar qualquer coisa.
   */
  async create(scope: AccountingScope, input: ProfitDistributionInput): Promise<ProfitDistributionView> {
    this.assertManage(scope);
    const p = await this.preparar(scope, input);
    const bruto = BigInt(input.brutoCents);

    // Prévia do lançamento fora da tx (período, contas que aceitam lançamento), com o IRRF de agora: a soma autoritativa
    // é refeita dentro da tx abaixo.
    const prevista = calcularMes(
      (await this.repo.listDoMes(scope.ownerUserId, p.taxId, p.competencia, STATUS_QUE_SOMAM)).map(toEventoDoMes),
      { brutoCents: bruto, origemLucro: input.origemLucro },
      p.params,
      p.tipoPessoa,
    );
    if (prevista.irrfEventoCents <= bruto) {
      await this.postingService.validateEntry(p.s, {
        unitId: p.s.unitId,
        date: input.dataEvento,
        description: 'prévia da distribuição de lucros',
        sourceType: PROFIT_DISTRIBUTION_SOURCE_TYPE,
        lines: await this.linhas(p, input.debitoAccountId, bruto, prevista.irrfEventoCents),
      });
    }

    const row = await this.repo.runTransaction(async (tx) => {
      const outros = (await this.repo.listDoMes(scope.ownerUserId, p.taxId, p.competencia, STATUS_QUE_SOMAM, tx)).map(toEventoDoMes);
      const calc = calcularMes(outros, { brutoCents: bruto, origemLucro: input.origemLucro }, p.params, p.tipoPessoa);
      if (calc.irrfEventoCents > bruto) {
        const minimo = brutoMinimo(outros, input.origemLucro, p.params, p.tipoPessoa);
        throw new RetencaoExcedePagamentoError(
          `O IRRF do mês que cabe a este evento (${calc.irrfEventoCents} centavos) passa do bruto (${bruto}): o menor bruto que cobre a retenção é ${minimo} centavos (F-IRD-5R).`,
          { brutoMinimoCents: Number(minimo), irrfEventoCents: Number(calc.irrfEventoCents) },
        );
      }
      if (calc.irrfEventoCents > 0n && !p.irrfRecolherAccountId) throw contaNaoConfigurada('IRRF a recolher');
      const memoria = this.memoria(p, outros, calc);
      const avisoSaldoLucro = await this.avisoSaldoLucro(scope.ownerUserId, input.dataEvento, bruto, tx);
      const usados = parametrosUsados(p.linhas, input.dataEvento, input.dataEvento);
      const created = await this.repo.create(
        scope.ownerUserId,
        scope.actorUserId,
        {
          unitId: p.s.unitId,
          partnerId: input.partnerId,
          taxId: p.taxId,
          evento: input.evento,
          dataEvento: input.dataEvento,
          competencia: p.competencia,
          debitoAccountId: input.debitoAccountId,
          contraAccountId: p.contraAccountId,
          brutoCents: bruto,
          irrfCents: calc.irrfEventoCents,
          liquidoCents: bruto - calc.irrfEventoCents,
          origemLucro: input.origemLucro,
          anoResultado: input.anoResultado ?? null,
          aprovadoEm: input.aprovadoEm ?? null,
          atoSourceDocumentId: input.atoSourceDocumentId ?? null,
          memoria: memoria as unknown as Prisma.InputJsonValue,
          parametrosIds: usados.ids,
          parametrosSha256: usados.sha256,
          avisoSaldoLucro,
          status: 'PENDING_POST',
        },
        tx,
      );
      await this.auditService.append(tx, p.s, {
        actorUserId: scope.actorUserId,
        eventType: PROFIT_DISTRIBUTION_CREATED,
        targetType: 'profit_distribution',
        targetId: created.id,
        payload: {
          distributionId: created.id,
          partnerId: created.partnerId,
          evento: created.evento,
          dataEvento: created.dataEvento,
          origemLucro: created.origemLucro,
          brutoCents: String(created.brutoCents),
          irrfCents: String(created.irrfCents),
          liquidoCents: String(created.liquidoCents),
        },
      });
      return created;
    });

    try {
      return toView(await this.lancar(scope, row));
    } catch (error) {
      logger.warn('Distribuição de lucros: lançamento pendente (o evento fica; reconcile em POST /profit-distributions/:id/lancamento)', {
        distributionId: row.id,
        motivo: error instanceof Error ? error.message : String(error),
        error,
      });
      return toView(row);
    }
  }

  /** Item 17 — reconcile: completa o lançamento que faltar. Idempotente; os erros (período, conta) sobem ao chamador. */
  async reconcileLancamento(scope: AccountingScope, id: string): Promise<ProfitDistributionView> {
    this.assertManage(scope);
    const row = await this.carregar(scope, id);
    if (row.status !== 'PENDING_POST') return toView(row);
    return toView(await this.lancar(scope, row));
  }

  /**
   * Item 20 (F-IRD-8, emenda de 23/12) — cancela só o ÚLTIMO evento REGISTRADO do `taxId` na competência (`createdAt`, depois
   * `id`), entre os que somam no mês. A INTENÇÃO é gravada antes do estorno (BE-INCR-CANCELAMENTO-CANCELLING PR-1, lacuna c4d3; dono, 25/11, F-CX-2 a):
   *   1. gate e pré-cheque de LEITURA (último registrado, período, conciliação): nada mutou;
   *   2. tx: gate de novo + CAS `POSTED → CANCELLING` com o motivo + `profit_distribution.cancel_requested`;
   *   3. estorno na `dataEvento` (idempotente);
   *   4. tx: último de novo + CAS `CANCELLING → CANCELLED` + `profit_distribution.cancelled`.
   * Falha em 3 ou 4 não compensa: o evento fica `CANCELLING`, o erro sobe e a pendência é gravada; repetir a chamada retoma
   * com o motivo já gravado (o do corpo novo não o substitui).
   * `PENDING_POST` com o lançamento já estornado à mão não tem o que estornar: vai por `cancelarPresa`.
   */
  async cancel(scope: AccountingScope, id: string, input: CancelProfitDistributionInput): Promise<ProfitDistributionView> {
    this.assertManage(scope);
    const motivo = input.motivo ?? null;
    const lida = await this.carregar(scope, id);
    if (lida.status === 'PENDING_POST') return toView(await this.repo.runTransaction((tx) => this.cancelarPresa(scope, id, motivo, tx)));
    if (lida.status !== 'CANCELLING') {
      await this.assertCancelavel(scope, lida);
      await this.assertEstornavel(scope, lida);
    }
    const row = await this.repo.runTransaction((tx) => this.iniciarCancelamento(scope, id, motivo, tx));
    return toView(await this.concluirCancelamento(scope, row));
  }

  /**
   * Re-drive de UMA distribuição presa em `CANCELLING` (rescan da bandeja e, no PR-2, o job; sem rota própria). Não lança por
   * falha do efeito: classifica e grava a pendência. Fora de `CANCELLING` não há o que concluir.
   */
  async redriveCancelling(scope: AccountingScope, id: string): Promise<CancelRedriveResult> {
    this.assertManage(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (row?.status !== 'CANCELLING') return { outcome: 'completed' };
    try {
      await this.concluirCancelamento(scope, row);
      return { outcome: 'completed' };
    } catch (error) {
      return cancelFailureResult(error, []);
    }
  }

  /**
   * CANCELLING PR-2 (2.11, F-RD-3 b; dono, 25/11) — re-drive de UMA distribuição que a queda deixou em `PENDING_POST`: posta o que falta ou
   * vincula o lançamento vivo. `completed` também quando não há o que o job possa fazer: o lançamento estornado à mão só sai pela ação da
   * pessoa (`cancel`), então não vira pendência. A falha é classificada e gravada, sem lançar.
   */
  async redriveLancamento(scope: AccountingScope, id: string): Promise<CancelRedriveResult> {
    this.assertManage(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (row?.status !== 'PENDING_POST') return { outcome: 'completed' };
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    try {
      await this.lancar(scope, row);
      return { outcome: 'completed' };
    } catch (error) {
      if (!(await this.aindaFaltaLancar(s, id))) {
        await this.pendingRecorder.resolve(s, PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE, id);
        return { outcome: 'completed' };
      }
      await this.pendingRecorder.recordCancelFailure(s, { sourceType: PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE, sourceId: id }, error, []);
      return cancelFailureResult(error, []);
    }
  }

  /**
   * Relido depois de uma falha: se outra chamada concluiu ou cancelou, ou se o lançamento foi estornado à mão, a pendência ficaria sem objeto.
   * Quando nem a releitura responde, ainda falta, e a pendência sai com o erro original.
   */
  private async aindaFaltaLancar(s: AccountingScope, id: string): Promise<boolean> {
    try {
      const agora = await this.repo.findById(s.ownerUserId, id);
      const achado = await this.postingService.findEntryStanding(s, PROFIT_DISTRIBUTION_SOURCE_TYPE, id);
      return agora?.status === 'PENDING_POST' && (!achado || achado.standing === 'LIVE');
    } catch (releitura) {
      logger.warn('Distribuição de lucros: não deu para reler o registro depois da falha do lançamento (a pendência é gravada)', { id, error: releitura });
      return true;
    }
  }

  /** Item 21 (L8) — DARF 1841 do mês: total retido na PJ, eventos com retenção e vencimento. */
  async irrfMensal(scope: AccountingScope, query: IrrfMensalQuery): Promise<IrrfMensal> {
    this.assertRead(scope);
    const eventos = (await this.repo.listDaCompetencia(scope.ownerUserId, query.competencia, STATUS_QUE_SOMAM)).filter((e) => e.irrfCents > 0n);
    const feriados = await this.legalParams.fotografia(['FERIADO_NACIONAL']);
    return {
      competencia: query.competencia,
      codigoReceita: CODIGO_RECEITA_DIVIDENDOS,
      totalCents: Number(eventos.reduce((s, e) => s + e.irrfCents, 0n)),
      vencimento: vencimentoIrrfDividendos(query.competencia, feriados),
      eventos: eventos.map((e) => e.id),
    };
  }

  async get(scope: AccountingScope, id: string): Promise<ProfitDistributionView> {
    this.assertRead(scope);
    return toView(await this.carregar(scope, id));
  }

  /** Itens 4, 11, 14 e 5 — sócio, contas por natureza, transição e parâmetros legais vigentes na `dataEvento`. */
  private async preparar(scope: AccountingScope, input: ProfitDistributionInput): Promise<Preparo> {
    const s: AccountingScope = { ...scope, unitId: input.unitId };
    const partner = await this.partnerRepo.findById(scope, input.partnerId);
    if (!partner) throw new NotFoundError(`Sócio '${input.partnerId}' não encontrado.`);
    if (!partner.residenteBrasil) {
      throw new ValidationError(
        'Sócio não residente no Brasil: a distribuição a residente no exterior (Lei 9.249 art. 10 §§ 4º–5º) está fora do escopo (F-IRD-7).',
        null,
        'SOCIO_NAO_RESIDENTE_FORA_DO_ESCOPO',
      );
    }

    await this.contaComNatureza(s, input.debitoAccountId, 'Equity', 'debitoAccountId (lucros acumulados ou reserva)');
    const fp = await this.fiscalProfileRepo.findByScope(s);
    let contraAccountId: string;
    if (input.evento === 'CREDITO') {
      // Item 11 (F-IRD-9): o líquido vai ao passivo do sócio configurado no perfil (F-TA-7).
      if (!fp?.dividendosPagarAccountId) throw contaNaoConfigurada('dividendos a pagar');
      contraAccountId = (await this.contaComNatureza(s, fp.dividendosPagarAccountId, 'Liability', 'dividendos a pagar', true)).id;
    } else {
      const natureza = input.evento === 'EMPREGO' ? 'Equity' : 'Asset';
      const rotulo = input.evento === 'EMPREGO' ? 'contraAccountId (capital social)' : 'contraAccountId (banco, caixa ou o bem entregue)';
      contraAccountId = (await this.contaComNatureza(s, input.contraAccountId as string, natureza, rotulo)).id;
    }

    const linhas = await this.legalParams.fotografia(['IRRF_DISTRIBUICAO']);
    const params: ParametrosIrrf = {
      aliquotaBp: exigirLinhaVigente(linhas, 'IRRF_DISTRIBUICAO', 'ALIQUOTA_PF_BP', input.dataEvento).valorInt as number,
      limiteMensalCents: BigInt(exigirLinhaVigente(linhas, 'IRRF_DISTRIBUICAO', 'LIMITE_MENSAL_PF_CENTS', input.dataEvento).valorInt as number),
    };

    let transicao: Preparo['transicao'] = null;
    if (input.origemLucro === 'TRANSICAO') {
      // Item 14 (L4) e PAIS-NA-BORDA-F3 item 20: o resultado é de ano que terminou antes do marco (Lei 9.250 art. 6º-A § 3º I).
      // Fotografia à parte: o marco só barra a entrada, não é parâmetro do cálculo gravado na memória do evento.
      const fimResultado = dataDoMarco(await this.legalParams.fotografia(['MARCO_LEGAL']), 'FIM_RESULTADO_TRANSICAO_LUCROS', input.dataEvento);
      if (!anoTerminaAntesDoMarco(input.anoResultado as number, fimResultado)) {
        throw new ValidationError(`TRANSICAO exige anoResultado ≤ ${Number(fimResultado.slice(0, 4)) - 1}`);
      }
      // Item 14 (L4, L4a): aprovação até a linha vigente de TRANSICAO_APROVACAO_ATE (hoje 2026-01-31, liminar das ADIs
      // 7.912/7.914) e o ato anexado, do escopo.
      const linha = exigirLinhaVigente(linhas, 'IRRF_DISTRIBUICAO', 'TRANSICAO_APROVACAO_ATE', input.dataEvento);
      const ate = linha.valorTexto as string;
      if ((input.aprovadoEm as string) > ate) {
        throw new ValidationError(
          `Lucro da transição aprovado em ${input.aprovadoEm}, depois do prazo vigente ${ate} (Lei 9.250 art. 6º-A § 3º II; ${linha.fonte}).`,
          null,
          'TRANSICAO_FORA_DO_PRAZO',
        );
      }
      if (!(await this.repo.findSourceDocument(scope.ownerUserId, s.unitId, input.atoSourceDocumentId as string))) {
        throw new NotFoundError(`Ato de aprovação '${input.atoSourceDocumentId}' não encontrado nesta unidade.`);
      }
      transicao = { linhaId: linha.id, valor: ate };
    }

    return {
      s,
      taxId: partner.taxId,
      tipoPessoa: partner.tipoPessoa,
      competencia: input.dataEvento.slice(0, 7),
      contraAccountId,
      irrfRecolherAccountId: fp?.irrfRecolherAccountId ?? null,
      params,
      linhas,
      transicao,
    };
  }

  private memoria(p: Preparo, outros: readonly EventoDoMes[], calc: CalculoMes): MemoriaDistribuicao {
    return {
      competencia: p.competencia,
      tipoPessoa: p.tipoPessoa === 'PJ' ? 'PJ' : 'PF',
      eventos: outros.map((e) => ({ id: e.id, brutoCents: Number(e.brutoCents), irrfCents: Number(e.irrfCents), origemLucro: e.origemLucro as 'CORRENTE' | 'TRANSICAO' })),
      somaMesCents: Number(calc.somaMesCents),
      limiteMensalCents: Number(p.params.limiteMensalCents),
      aliquotaBp: p.params.aliquotaBp,
      baseMesCents: Number(calc.baseMesCents),
      devidoMesCents: Number(calc.devidoMesCents),
      jaRetidoCents: Number(calc.jaRetidoCents),
      irrfEventoCents: Number(calc.irrfEventoCents),
      transicaoAprovacaoAte: p.transicao,
    };
  }

  /**
   * Item 18 (F-IRD-10; dono, questionário de 2026-10-23: "Plano padrão") — aviso, nunca bloqueio. Compara o bruto vivo do
   * ano até `dataEvento` (este incluído) com o saldo credor de 2.3.1 + 2.3.3 mais o resultado (receita − despesa) do ano
   * até a data, na PJ inteira. Os lançamentos das distribuições e os estornos deles ficam fora do saldo: o bruto já as
   * conta.
   */
  private async avisoSaldoLucro(owner: string, dataEvento: string, bruto: bigint, tx?: Prisma.TransactionClient): Promise<string | null> {
    const ano = dataEvento.slice(0, 4);
    const distribuido =
      (await this.repo.listNoIntervalo(owner, `${ano}-01-01`, dataEvento, STATUS_QUE_SOMAM, tx)).reduce((s, e) => s + e.brutoCents, 0n) + bruto;
    const ate = new Date(dataEvento);
    const filtro = { ate, status: LEDGER_STATUSES, excluirFonte: PROFIT_DISTRIBUTION_SOURCE_TYPE };
    const pl = somaCredora(await this.repo.totaisPorConta(owner, filtro, tx), (t) => PREFIXOS_SALDO_LUCRO.some((p) => isCodeUnder(t.code, p)));
    const resultado = somaCredora(
      await this.repo.totaisPorConta(owner, { ...filtro, de: new Date(`${ano}-01-01`) }, tx),
      (t) => t.nature === 'Revenue' || t.nature === 'Expense',
    );
    return distribuido > pl + resultado ? AVISO_SALDO_LUCRO : null;
  }

  /** Item 17 — commit 2 + CAS: reaproveita o lançamento já postado pela fonte (crash entre post e CAS) ou posta. */
  private async lancar(scope: AccountingScope, row: ProfitDistributionEvent): Promise<ProfitDistributionEvent> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    const achado = await this.postingService.findEntryStanding(s, PROFIT_DISTRIBUTION_SOURCE_TYPE, row.id);
    if (achado) await this.assertVinculavel(scope, row, achado);
    let entry = achado?.entry;
    if (!entry) {
      const fp = await this.fiscalProfileRepo.findByScope(s);
      const p = { s, contraAccountId: row.contraAccountId, irrfRecolherAccountId: fp?.irrfRecolherAccountId ?? null };
      entry = await this.postingService.postEntry(s, {
        unitId: s.unitId,
        date: row.dataEvento,
        description: `Distribuição de lucros (${row.evento}) — sócio ${row.partnerId}, evento ${row.id}`,
        sourceType: PROFIT_DISTRIBUTION_SOURCE_TYPE,
        automaticWriter: true,
        sourceId: row.id,
        lines: await this.linhas(p, row.debitoAccountId, row.brutoCents, row.irrfCents),
      });
    }
    await this.vincular(s, row, entry.id);
    return (await this.repo.findById(scope.ownerUserId, row.id)) ?? row;
  }

  /**
   * O vínculo decide sobre a releitura do razão na MESMA tx que grava: um estorno manual entre a leitura e aqui não pode virar `POSTED`
   * (CANCELLING PR-2, 2.11). Fecha a pendência do lançamento, se houver.
   */
  private async vincular(s: AccountingScope, row: ProfitDistributionEvent, entryId: string): Promise<void> {
    await this.repo.runTransaction(async (tx) => {
      if ((await this.repo.findById(s.ownerUserId, row.id, tx))?.status !== 'PENDING_POST') return; // outra chamada vinculou ou cancelou; a releitura mostra
      const agora = await this.postingService.findEntryStanding(s, PROFIT_DISTRIBUTION_SOURCE_TYPE, row.id, tx);
      if (agora) await this.assertVinculavel(s, row, agora);
      await this.repo.markPosted(s.ownerUserId, row.id, entryId, tx);
      await this.pendingRecorder.resolve(s, PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE, row.id, tx);
    });
  }

  /** Item 17 — só o lançamento vivo e não conciliado é vinculado; a recusa diz a saída. */
  private async assertVinculavel(scope: AccountingScope, row: ProfitDistributionEvent, achado: EntryStanding): Promise<void> {
    if (achado.standing === 'LIVE' && achado.entry.status === 'Posted') return;
    const qual = await this.describeEvento(scope, row);
    if (achado.standing === 'REINSTATED') throw new ValidationError(valorVoltou(qual, achado));
    if (achado.standing === 'REVERSED' || achado.entry.status === 'Reversed') {
      throw new ValidationError(`O lançamento da ${qual} foi estornado fora do fluxo: cancele a distribuição.`);
    }
    throw new ValidationError(`O lançamento da ${qual} está conciliado: desfaça a conciliação e conclua de novo.`);
  }

  /** Item 17 (F-IRD-9) — D débito bruto / C contrapartida líquido / C IRRF a recolher (só se > 0). */
  private async linhas(
    p: { s: AccountingScope; contraAccountId: string; irrfRecolherAccountId: string | null },
    debitoAccountId: string,
    bruto: bigint,
    irrf: bigint,
  ): Promise<Array<{ accountCode: string; debitCents: number; creditCents: number }>> {
    const codigo = async (id: string, papel: string) => (await this.contaDoEscopo(p.s, id, papel)).code;
    const lines = [
      { accountCode: await codigo(debitoAccountId, 'débito da distribuição'), debitCents: Number(bruto), creditCents: 0 },
      { accountCode: await codigo(p.contraAccountId, 'contrapartida da distribuição'), debitCents: 0, creditCents: Number(bruto - irrf) },
    ];
    if (irrf > 0n) {
      if (!p.irrfRecolherAccountId) throw contaNaoConfigurada('IRRF a recolher');
      lines.push({ accountCode: await codigo(p.irrfRecolherAccountId, 'IRRF a recolher'), debitCents: 0, creditCents: Number(irrf) });
    }
    return lines;
  }

  private async carregar(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<ProfitDistributionEvent> {
    const row = await this.repo.findById(scope.ownerUserId, id, tx);
    if (!row) throw new NotFoundError(`Distribuição '${id}' não encontrada.`);
    return row;
  }

  /** Item 20 — gate do cancelamento: POSTED e o último registrado do `taxId` na competência. */
  private async assertCancelavel(scope: AccountingScope, row: ProfitDistributionEvent, tx?: Prisma.TransactionClient): Promise<void> {
    if (row.status !== 'POSTED') throw new ConflictError(`Só uma distribuição lançada (POSTED) pode ser cancelada; esta está ${row.status}.`, 'DISTRIBUICAO_NAO_POSTADA');
    await this.assertUltimoRegistrado(scope, row, tx);
  }

  /**
   * F-IRD-8, emenda do dono de 23/12 — só o último REGISTRADO entre os que somam no mês. Cada evento de PF grava o IRRF contando
   * todos os que já existiam (item 12); desfazer na ordem inversa deixa nos que ficam o mesmo imposto de recalcular o mês do
   * zero. `PENDING_POST` já somou e por isso conta; `CANCELLING` ainda é o último e não libera o anterior até virar `CANCELLED`
   * (item 1.6). Sócio PJ não retém: a ordem não muda imposto, e a regra é a mesma. A saída indicada depende do razão: `PENDING_POST`
   * com o lançamento estornado à mão não se conclui, cancela-se (`cancelarPresa`).
   */
  private async assertUltimoRegistrado(scope: AccountingScope, row: ProfitDistributionEvent, tx?: Prisma.TransactionClient): Promise<void> {
    const doMes = await this.repo.listDoMes(scope.ownerUserId, row.taxId, row.competencia, STATUS_QUE_SOMAM, tx);
    const ultimo = doMes[doMes.length - 1];
    if (!ultimo || ultimo.id === row.id) return;
    const qual = await this.describeEvento(scope, ultimo);
    const achado = ultimo.status === 'PENDING_POST' ? await this.postingService.findEntryStanding({ ...scope, unitId: ultimo.unitId }, PROFIT_DISTRIBUTION_SOURCE_TYPE, ultimo.id, tx) : null;
    const concluir = ultimo.status === 'PENDING_POST' && (!achado || achado.standing === 'LIVE');
    const saida = concluir ? `conclua o lançamento da ${qual} e depois a cancele` : `cancele antes a ${qual}`;
    throw new ConflictError(`Só a última distribuição registrada do sócio no mês pode ser cancelada (F-IRD-8): ${saida}.`, 'NAO_E_O_ULTIMO_DO_MES');
  }

  /**
   * F-CX-2 (a) — pré-cheque de LEITURA do estorno, para o `CANCELLING` evitável não nascer: o gate autoritativo segue dentro
   * do `reverseEntry`. Lançamento já estornado não tem o que checar (o replay é idempotente e anterior ao gate de período).
   */
  private async assertEstornavel(scope: AccountingScope, row: ProfitDistributionEvent): Promise<void> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    const entry = await this.postingService.findEntryBySource(s, PROFIT_DISTRIBUTION_SOURCE_TYPE, row.id);
    if (!entry || entry.reversedById || entry.status === 'Reversed') return;
    if (entry.status === 'Reconciled') {
      throw new ValidationError(`O lançamento da ${await this.describeEvento(scope, row)} está conciliado: desfaça a conciliação antes de cancelar.`);
    }
    await this.postingService.assertPeriodOpenFor(s, row.dataEvento);
  }

  /**
   * Lacuna bfe4 (dono, 23/12/2026: "Pode liberar") — distribuição presa em `PENDING_POST` (queda antes do vínculo) com o lançamento
   * estornado à mão. O razão já está desfeito e nada novo nasce nele: vínculo, gate (último registrado), intenção e conclusão numa
   * tx só, sobre a mesma leitura do razão; quem lê de fora vê `PENDING_POST` ou `CANCELLED`, nunca o meio.
   */
  private async cancelarPresa(scope: AccountingScope, id: string, motivo: string | null, tx: Prisma.TransactionClient): Promise<ProfitDistributionEvent> {
    const row = await this.carregar(scope, id, tx);
    if (row.status !== 'PENDING_POST') throw await this.mudouDeStatus(scope, row);
    const achado = await this.postingService.findEntryStanding({ ...scope, unitId: row.unitId }, PROFIT_DISTRIBUTION_SOURCE_TYPE, id, tx);
    if (!achado || achado.standing === 'LIVE') {
      throw new ConflictError(`A ${await this.describeEvento(scope, row)} ainda não foi lançada: conclua o lançamento dela e depois a cancele.`, 'DISTRIBUICAO_NAO_POSTADA');
    }
    if (achado.standing === 'REINSTATED') throw new ConflictError(valorVoltou(await this.describeEvento(scope, row), achado), 'DISTRIBUICAO_NAO_POSTADA');
    if (!(await this.repo.markPosted(scope.ownerUserId, id, achado.entry.id, tx))) throw await this.mudouDeStatus(scope, row);
    await this.pendingRecorder.resolve({ ...scope, unitId: row.unitId }, PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE, id, tx);
    await this.iniciarCancelamento(scope, id, motivo, tx, achado.last.date.toISOString().slice(0, 10));
    return this.concluirNaTx(scope, id, tx);
  }

  /**
   * Passo 2 do `cancel` — gate autoritativo e intenção na mesma tx. Já em `CANCELLING` (item 1.5): retoma o que está gravado.
   * `dataDoEstorno` só vem quando o estorno já existe (`cancelarPresa`); fora disso ele sai na `dataEvento`.
   */
  private async iniciarCancelamento(scope: AccountingScope, id: string, motivo: string | null, tx: Prisma.TransactionClient, dataDoEstorno?: string): Promise<ProfitDistributionEvent> {
    const row = await this.carregar(scope, id, tx);
    if (row.status === 'CANCELLING') return row;
    await this.assertCancelavel(scope, row, tx);
    if (!(await this.repo.casStartCancelling(scope.ownerUserId, id, { cancelledById: scope.actorUserId, cancelReason: motivo }, tx))) throw await this.mudouDeStatus(scope, row);
    await this.auditService.append(tx, { ...scope, unitId: row.unitId }, {
      actorUserId: scope.actorUserId,
      eventType: PROFIT_DISTRIBUTION_CANCEL_REQUESTED,
      targetType: 'profit_distribution',
      targetId: id,
      // Sem texto livre (PII): o motivo só entra como "informado ou não".
      payload: { distributionId: id, reversalDate: dataDoEstorno ?? row.dataEvento, reasonPresent: Boolean(motivo) },
    });
    return row;
  }

  /** Passos 3 e 4 com o registro da pendência; o erro original sobe intacto. */
  private async concluirCancelamento(scope: AccountingScope, row: ProfitDistributionEvent): Promise<ProfitDistributionEvent> {
    try {
      return await this.estornarEConcluir(scope, row);
    } catch (error) {
      // Outra chamada concluiu enquanto esta falhava: está cancelado, e gravar a pendência agora a deixaria órfã na bandeja.
      const agora = await this.repo.findById(scope.ownerUserId, row.id).catch((releitura: unknown) => {
        logger.warn('Distribuição de lucros: não deu para reler o status depois da falha do cancelamento (a pendência é gravada)', { id: row.id, error: releitura });
        return null;
      });
      if (agora?.status === 'CANCELLED') return agora;
      await this.pendingRecorder.recordCancelFailure(
        { ...scope, unitId: row.unitId },
        { sourceType: PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE, sourceId: row.id },
        error,
        [],
      );
      throw error;
    }
  }

  /**
   * Cada passo é idempotente: serve à 1ª chamada, à retomada e ao re-drive. O "último registrado" é relido antes do estorno e na
   * conclusão: evento lançado depois da intenção somou este no IRRF dele (F-CX-3 a) e tem de sair antes (F-IRD-8).
   */
  private async estornarEConcluir(scope: AccountingScope, row: ProfitDistributionEvent): Promise<ProfitDistributionEvent> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    await this.assertUltimoRegistrado(scope, row);
    if (row.entryId) {
      await this.postingService.reverseEntry(s, {
        unitId: s.unitId,
        lancamentoId: row.entryId,
        reversalPostingDate: row.dataEvento,
        reason: `distribuição de lucros ${row.id} cancelada`,
        automaticWriter: true,
      });
    }
    return this.repo.runTransaction((tx) => this.concluirNaTx(scope, row.id, tx));
  }

  /** Passo 4 — último de novo + `CANCELLING → CANCELLED` + trilha + pendência resolvida. */
  private async concluirNaTx(scope: AccountingScope, id: string, tx: Prisma.TransactionClient): Promise<ProfitDistributionEvent> {
    const atual = await this.carregar(scope, id, tx);
    if (atual.status === 'CANCELLED') return atual; // outra chamada concluiu: sem 2ª trilha
    const s: AccountingScope = { ...scope, unitId: atual.unitId };
    await this.assertUltimoRegistrado(scope, atual, tx);
    if (!(await this.repo.markCancelled(scope.ownerUserId, id, tx))) throw await this.mudouDeStatus(scope, atual);
    await this.auditService.append(tx, s, {
      actorUserId: scope.actorUserId,
      eventType: PROFIT_DISTRIBUTION_CANCELLED,
      targetType: 'profit_distribution',
      targetId: id,
      payload: { distributionId: id, partnerId: atual.partnerId, entryId: atual.entryId ?? '', irrfCents: String(atual.irrfCents) },
    });
    await this.pendingRecorder.resolve(s, PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE, id, tx);
    return this.carregar(scope, id, tx);
  }

  private async mudouDeStatus(scope: AccountingScope, row: ProfitDistributionEvent): Promise<ConflictError> {
    return new ConflictError(`A ${await this.describeEvento(scope, row)} mudou de status durante o cancelamento.`);
  }

  /**
   * `papel` só vem quando o id NÃO foi digitado no pedido (perfil fiscal, linha já gravada): conta sumida nomeia o papel dela.
   * Sem `papel` o id é o eco do corpo do pedido e fica na mensagem (F-MSG-1 a).
   */
  private async contaDoEscopo(s: AccountingScope, id: string, papel?: string): Promise<Account> {
    const conta = await this.accountRepo.findById(s, id);
    if (!conta || conta.deletedAt) {
      throw new NotFoundError(papel ? `Conta de ${papel} não encontrada nesta unidade.` : `Conta '${id}' não encontrada nesta unidade.`);
    }
    return conta;
  }

  private async contaComNatureza(s: AccountingScope, id: string, natureza: string, rotulo: string, interna = false): Promise<Account> {
    const conta = await this.contaDoEscopo(s, id, interna ? rotulo : undefined);
    if (conta.nature !== natureza) throw new ValidationError(`A conta de ${rotulo} tem de ser ${natureza}; '${conta.code}' é ${conta.nature}.`);
    return conta;
  }

  /**
   * FIX-MENSAGENS-ID-INTERNO lote 3 (F-MSG-2 a1; dono, chat, 05/11): a distribuição não tem tela; é nomeada por sócio + data
   * ("distribuição a Fulano em 10/03/2026"), nunca pelo cuid. Só é montada no caminho de erro, então o sócio é lido aqui.
   */
  private async describeEvento(scope: AccountingScope, row: Pick<ProfitDistributionEvent, 'partnerId' | 'dataEvento'>): Promise<string> {
    const partner = await this.partnerRepo.findById(scope, row.partnerId);
    const [ano, mes, dia] = row.dataEvento.split('-');
    return `distribuição a ${partner?.nome?.trim() || 'sócio sem cadastro'} em ${dia}/${mes}/${ano}`;
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler as distribuições de lucros.');
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para registrar distribuições de lucros.');
  }
}

/** F-TA-7 — conta ausente no perfil fiscal da unidade ⇒ 400 com o rótulo. */
/** O estorno à mão foi estornado: concluir vincularia um lançamento marcado como estornado, e cancelar deixaria valor vivo no razão. */
function valorVoltou(qual: string, { last }: EntryStanding): string {
  return `A ${qual} não pode ser lançada nem cancelada agora, porque o estorno do lançamento foi estornado e o valor voltou ao razão: estorne o lançamento ${numeroNoDiario(last) ?? 'que o trouxe de volta'} e depois a cancele.`;
}

function contaNaoConfigurada(rotulo: string): ValidationError {
  return new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade (F-TA-7).`);
}

function somaCredora(totais: readonly TotalPorConta[], filtro: (t: TotalPorConta) => boolean): bigint {
  return totais.filter(filtro).reduce((s, t) => s + t.creditCents - t.debitCents, 0n);
}

function toEventoDoMes(e: ProfitDistributionEvent): EventoDoMes {
  return { id: e.id, brutoCents: e.brutoCents, irrfCents: e.irrfCents, origemLucro: e.origemLucro };
}

function toView(row: ProfitDistributionEvent): ProfitDistributionView {
  return {
    id: row.id,
    unitId: row.unitId,
    partnerId: row.partnerId,
    evento: row.evento,
    dataEvento: row.dataEvento,
    competencia: row.competencia,
    debitoAccountId: row.debitoAccountId,
    contraAccountId: row.contraAccountId,
    brutoCents: Number(row.brutoCents),
    irrfCents: Number(row.irrfCents),
    liquidoCents: Number(row.liquidoCents),
    origemLucro: row.origemLucro,
    anoResultado: row.anoResultado,
    aprovadoEm: row.aprovadoEm,
    atoSourceDocumentId: row.atoSourceDocumentId,
    memoria: row.memoria as unknown as MemoriaDistribuicao,
    parametrosSha256: row.parametrosSha256,
    avisoSaldoLucro: row.avisoSaldoLucro,
    status: row.status,
    entryId: row.entryId,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
  };
}
