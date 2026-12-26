/**
 * InterestOnEquityService — juros sobre o capital próprio (BE-INCR-IRRF-DISTRIBUICAO PR-3/PR-4). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='jcp.credit', sourceId=<id do cálculo>) na `dataCredito`; gate de período
 *              dentro da tx do postEntry e, antes do cálculo, a prévia `validateEntry` (período fechado ⇒ nada grava)
 *              teste: jcpConfirm.integration.test.ts › "item 28: período fechado ⇒ ACCOUNTING_PERIOD_NOT_OPEN e nada grava (nem cálculo, nem lançamento)"
 *              cancelamento: reverseEntry na `dataCredito` (idempotente e anterior ao gate de período), só depois da intenção gravada
 *              teste: jcpConfirm.integration.test.ts › "item 1.3: gate ⇒ nada persiste (JCP pago, período fechado e lançamento conciliado recusam antes da intenção e do estorno)"
 *   commit 2 — subrazão: CAS PENDING_POST → POSTED + entryId `where entryId null`; depois, numa tx própria, a Parte A
 *              `system` do e-Lalur/e-Lacs com o vínculo M312 ao lançamento + CAS de `lalurEntryIds` `where null` (item 29)
 *              teste: jcpConfirm.integration.test.ts › "item 28 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento e grava a Parte A"
 *              cancelamento (BE-INCR-CANCELAMENTO-CANCELLING PR-1, c4d3): CAS de INTENÇÃO POSTED → CANCELLING ANTES do estorno; CANCELLING →
 *              CANCELLED + arquivo da Parte A depois. Falha depois da intenção não compensa: o JCP fica CANCELLING
 *              teste: jcpConfirm.integration.test.ts › "item 1.3: queda ENTRE a intenção e o estorno ⇒ CANCELLING com o razão intacto; a nova chamada estorna uma vez e conclui"
 *              lançamento estornado à mão antes do vínculo (ec75; dono, 23/12, "Pode liberar"): sem efeito no razão, o cancelamento
 *              vincula e conclui numa tx só (cancelarPreso)
 *              teste: jcpConfirm.integration.test.ts › "200, um lançamento e um estorno antes e depois, vínculo, autor e uma trilha de cada; período fechado não impede; repetir dá o 409 de sempre"
 *   reconcile — reconcileLancamento() (POST /jcp/:id/lancamento): read-first pela fonte e pelo `lalurEntryIds`, idempotente
 *              teste: jcpConfirm.integration.test.ts › "item 28 (reconcile): 2ª chamada não lança nem grava a Parte A de novo"
 *              cancelamento preso: repetir cancel() ou redriveCancelling() (rescan da bandeja `jcp.cancel`); idempotente
 *              teste: jcpConfirm.integration.test.ts › "item 1.8: redriveCancelling conclui, classifica a falha e é no-op fora de CANCELLING; o rescan da bandeja o despacha por jcp.cancel"
 *   fora da tx — a confirmação (o cálculo PENDING_POST + alocações) commita ANTES em runTransaction próprio, com a prévia
 *              recalculada e o hash conferido dentro dela (item 27); falha do lançamento deixa o cálculo pendente (log)
 *              teste: jcpConfirm.integration.test.ts › "item 27: a confirmação recalcula na tx — prévia velha → 409 PREVIA_DESATUALIZADA; outra no mesmo período → 409"
 */
import { createHash } from 'crypto';
import type { Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { InterestOnEquityWithAlocacoes } from '../repositories/IInterestOnEquityRepository';
import type { ILalurRepository } from '../paises/br/repositories/ILalurRepository';
import type { AuditService } from '../../platform/public/audit';
import { numeroNoDiario, type EntryStanding, type PostingService } from './PostingService';
import { cancelFailureResult, type CancelRedriveResult, type ReconcilePendingRecorder } from './reconcilePendingRecorder';
import { deletedLalurCodigo } from '../paises/br/services/LalurService';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { exigirLinhaVigente, parametrosUsados, type LinhaLegal, type ParametrosUsados } from '../../legalParameters/models/legalParameter';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IInterestOnEquityRepository, MovimentoDiario } from '../repositories/IInterestOnEquityRepository';
import type { IPartnerRepository } from '../repositories/IPartnerRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { JcpBaseContas, JcpBaseGrupo } from '../dtos/CompanyFiscalProfileDto';
import type { JcpConfirmInput, JcpIrrf, JcpIrrfQuery, JcpPreview, JcpPreviewInput } from '../dtos/InterestOnEquityDto';
import { formaEfetiva } from './CompanyFiscalProfileService';
import { janelaDoPeriodo } from '../models/janelaApuracao';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import { CLOSING_SOURCE_TYPE } from '../models/closing';
import { linhasDoLivro, vigenteNoAno } from '../paises/br/models/Lalur.model';
import { PARTICIPACAO_TOTAL_BP, somaParticipacaoBp, vigenteEm } from '../models/partner';
import {
  chaveTjlp,
  diaAnterior,
  faixasJcp,
  irrfJcp,
  lalurPrevisto,
  limiteDedutivel,
  rateioPorParticipacao,
  taxaDiariaTexto,
  CODIGO_RECEITA_JCP,
  JCP_CANCEL_PENDING_SOURCE_TYPE,
  JCP_LANCAMENTO_PENDING_SOURCE_TYPE,
  JCP_STATUS_NO_IRRF,
  decendioDe,
  vencimentoIrrfJcp,
  type Faixa,
  type FormaJcp,
  type LinhaLalurPrevista,
} from '../models/interestOnEquity';

/** O cálculo inteiro, em `bigint` — a prévia (PR-3) o mostra; a confirmação (PR-4) o regrava dentro da tx. */
export interface CalculoJcp {
  unitId: string;
  anoCalendario: number;
  periodo: string;
  dataCredito: string;
  forma: FormaJcp;
  totalCents: bigint;
  faixas: Faixa[];
  jurosMaxTjlpCents: bigint;
  limite50LucroCents: bigint;
  limite50ReservasCents: bigint;
  limiteDedutivelCents: bigint;
  excessoIndedutivelCents: bigint;
  alocacoes: Array<{ partnerId: string; participacaoBp: number; brutoCents: bigint; irrfCents: bigint; liquidoCents: bigint }>;
  lalurPrevisto: LinhaLalurPrevista[];
  avisos: string[];
  aliquotaBp: number;
  parametros: ParametrosUsados;
}

export const JCP_SOURCE_TYPE = 'jcp.credit';
export const JCP_CONFIRMED = 'interest_on_equity.confirmed';
export const JCP_LALUR_RECORDED = 'interest_on_equity.lalur_recorded';
export const JCP_CANCEL_REQUESTED = 'jcp.cancel_requested';
export const JCP_CANCELLED = 'interest_on_equity.cancelled';
/** Falha do cancelamento que só o operador resolve (estorna a baixa e repete); as demais são transitórias. */
const JCP_CANCEL_POISON = ['JCP_JA_PAGO'] as const;
/** L-IRD-4 — a baixa que prova o pagamento: baixa já estornada não é pagamento (item 1.4: estornada a baixa, o cancelamento segue). */
const STATUS_DE_BAIXA_VIVA = LEDGER_STATUSES.filter((status) => status !== 'Reversed');
/** Item 29 (L-IRD-6) — histórico fixo das linhas `system` da Parte A; nunca texto do usuário. */
export const JCP_LALUR_HISTORICO = 'Juros sobre o capital próprio (IN 1.700 art. 75) — ajuste gerado pelo sistema na confirmação do JCP';

export interface JcpView {
  id: string;
  unitId: string;
  anoCalendario: number;
  periodo: string;
  dataCredito: string;
  forma: string;
  debitoAccountId: string;
  totalCents: number;
  irrfCents: number;
  liquidoCents: number;
  jurosMaxTjlpCents: number;
  limiteDedutivelCents: number;
  excessoCents: number;
  status: string;
  entryId: string | null;
  lalurEntryIds: string[] | null;
  alocacoes: Array<{ partnerId: string; participacaoBp: number; brutoCents: number; irrfCents: number; liquidoCents: number }>;
  memoria: unknown;
  previaSha256: string;
}

/** Item 29 — as linhas do catálogo L12 do ano (M300A/M350A), achadas pela descrição oficial, nunca pelo código literal. */
const DESCRICAO_EXCLUSAO_JCP = '(-) Juros sobre o capital próprio';
const DESCRICAO_ADICAO_EXCESSO_JCP = 'Excesso de juros sobre o capital próprio pagos ou creditados';

/**
 * BE-INCR-IRRF-DISTRIBUICAO PR-3 (BRIEF itens 22–26) — cálculo e prévia do JCP (Lei 9.249 art. 9º [D02]; IN 1.700
 * art. 75 [D11]). Só no lucro real (F-IRD-12), um cálculo por período de apuração (F-IRD-17), base pro rata die pelo
 * saldo diário das contas do mapa do PL (F-IRD-15/16) e TJLP mensal ÷ dias do mês (F-IRD-18). Lacunas decididas pelo
 * dono em 23/10 ([[D-2026-10-23-IRRF-DISTRIBUICAO-LACUNAS]]): L-IRD-2 (saldo do limite no início do período) e L-IRD-3
 * (`dataCredito` dentro do período, TJLP até ela). O razão lido é o da unidade (`unitId`), como o mapa do PL (item 8).
 * Nada grava: a prévia não chama `postEntry`.
 */
export class InterestOnEquityService {
  constructor(
    private readonly repo: IInterestOnEquityRepository,
    private readonly partnerRepo: Pick<IPartnerRepository, 'list'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly companyRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    private readonly policy: IAccountingPolicy,
    private readonly postingService: Pick<PostingService, 'postEntry' | 'validateEntry' | 'reverseEntry' | 'findEntryBySource' | 'findEntryStanding' | 'assertPeriodOpenFor'>,
    private readonly lalurRepo: Pick<ILalurRepository, 'createEntry' | 'replaceEntryJournalLinks' | 'findEntryById' | 'updateEntry'>,
    private readonly auditService: AuditService,
    private readonly pendingRecorder: ReconcilePendingRecorder,
  ) {}

  /** Item 26 — a prévia: base por faixa, limites, rateio por sócio com IRRF de 17,5%, excesso e Parte A prevista. */
  async preview(scope: AccountingScope, input: JcpPreviewInput): Promise<JcpPreview> {
    this.assertRead(scope);
    return toPreview(await this.calcular({ ...scope, unitId: input.unitId }, input));
  }

  /**
   * Item 27 (L-IRD-5: "Hash da prévia") — confirma: recalcula DENTRO da tx e recusa com 409 se o hash mudou ou se já há
   * um cálculo vivo no período; grava o cálculo (PENDING_POST) e as alocações; depois lança (item 28) e grava a Parte A
   * (item 29). Período fechado ⇒ a prévia do lançamento recusa antes de gravar qualquer coisa.
   */
  async confirm(scope: AccountingScope, input: JcpConfirmInput): Promise<JcpView> {
    this.assertManage(scope);
    const s: AccountingScope = { ...scope, unitId: input.unitId };
    const fora = await this.calcular(s, input);
    const contas = await this.contasDoLancamento(s, input);
    await this.postingService.validateEntry(s, {
      unitId: s.unitId,
      date: input.dataCredito,
      description: 'prévia do lançamento do JCP',
      sourceType: JCP_SOURCE_TYPE,
      lines: await this.linhas(s, contas, fora.totalCents, somaIrrf(fora)),
    });

    const row = await this.repo.runTransaction(async (tx) => {
      const c = await this.calcular(s, input, tx);
      if (previaSha256(c) !== input.previaSha256) {
        throw new ConflictError('A prévia mudou desde que foi calculada (saldo, TJLP, sócios ou perfil): refaça a prévia e confirme de novo.', 'PREVIA_DESATUALIZADA');
      }
      const vivo = await this.repo.findVivo(s.ownerUserId, input.anoCalendario, input.periodo, tx);
      if (vivo) throw new ConflictError(`Já há ${describeJcp(vivo)} confirmado: cancele-o antes.`, 'JCP_JA_CONFIRMADO_NO_PERIODO');
      const irrf = somaIrrf(c);
      const created = await this.repo.create(
        s.ownerUserId,
        s.actorUserId,
        {
          unitId: s.unitId,
          anoCalendario: c.anoCalendario,
          periodo: c.periodo,
          dataCredito: c.dataCredito,
          forma: c.forma,
          debitoAccountId: contas.debitoAccountId,
          memoria: memoriaDe(c) as unknown as Prisma.InputJsonValue,
          jurosMaxTjlpCents: c.jurosMaxTjlpCents,
          limite50LucroCents: c.limite50LucroCents,
          limite50ReservasCents: c.limite50ReservasCents,
          limiteDedutivelCents: c.limiteDedutivelCents,
          totalCents: c.totalCents,
          irrfCents: irrf,
          liquidoCents: c.totalCents - irrf,
          excessoCents: c.excessoIndedutivelCents,
          parametrosIds: c.parametros.ids,
          parametrosSha256: c.parametros.sha256,
          previaSha256: input.previaSha256,
          alocacoes: c.alocacoes.map((a) => ({ partnerId: a.partnerId, participacaoBp: a.participacaoBp, brutoCents: a.brutoCents, irrfCents: a.irrfCents, liquidoCents: a.liquidoCents })),
        },
        tx,
      );
      await this.auditService.append(tx, s, {
        actorUserId: s.actorUserId,
        eventType: JCP_CONFIRMED,
        targetType: 'interest_on_equity',
        targetId: created.id,
        payload: {
          calculationId: created.id,
          anoCalendario: String(created.anoCalendario),
          periodo: created.periodo,
          forma: created.forma,
          dataCredito: created.dataCredito,
          totalCents: String(created.totalCents),
          irrfCents: String(created.irrfCents),
          limiteDedutivelCents: String(created.limiteDedutivelCents),
          excessoCents: String(created.excessoCents),
        },
      });
      return created;
    });

    try {
      return toView(await this.lancar(scope, row));
    } catch (error) {
      logger.warn('JCP: lançamento ou Parte A pendente (o cálculo fica; reconcile em POST /jcp/:id/lancamento)', {
        calculationId: row.id,
        motivo: error instanceof Error ? error.message : String(error),
        error,
      });
      return toView((await this.repo.findById(scope.ownerUserId, row.id)) ?? row); // o lançamento pode ter entrado
    }
  }

  /** Item 28 — reconcile: completa o lançamento e a Parte A que faltarem. Idempotente; os erros sobem ao chamador. */
  async reconcileLancamento(scope: AccountingScope, id: string): Promise<JcpView> {
    this.assertManage(scope);
    const row = await this.carregar(scope, id);
    if (row.status === 'CANCELLED' || row.status === 'CANCELLING') return toView(row); // em cancelamento não relança (item 1.6)
    return toView(await this.lancar(scope, row));
  }

  /**
   * Item 30 — cancela o cálculo: estorna o lançamento e arquiva as linhas `system` da Parte A. JCP pago (L-IRD-4: débito
   * na conta de JCP a pagar com data ≥ `dataCredito`, fora do próprio lançamento e do estorno de qualquer JCP) → 409. A INTENÇÃO é
   * gravada antes do estorno (BE-INCR-CANCELAMENTO-CANCELLING PR-1, lacuna c4d3; dono, 25/11, F-CX-2 a):
   *   1. gate e pré-cheque de LEITURA (pago, período, conciliação): nada mutou;
   *   2. tx: gate de novo + CAS `POSTED → CANCELLING` + `jcp.cancel_requested`;
   *   3. estorno na `dataCredito` (idempotente);
   *   4. tx: pago de novo + arquivo da Parte A + CAS `CANCELLING → CANCELLED` + `interest_on_equity.cancelled`.
   * Falha em 3 ou 4 não compensa: o JCP fica `CANCELLING`, o erro sobe e a pendência é gravada; repetir a chamada retoma.
   * `PENDING_POST` com o lançamento já estornado à mão não tem o que estornar: vai por `cancelarPreso`.
   */
  async cancel(scope: AccountingScope, id: string): Promise<JcpView> {
    this.assertManage(scope);
    const lida = await this.carregar(scope, id);
    if (lida.status === 'PENDING_POST') return toView(await this.repo.runTransaction((tx) => this.cancelarPreso(scope, id, tx)));
    if (lida.status !== 'CANCELLING') {
      await this.assertCancelavel(scope, lida);
      await this.assertEstornavel(scope, lida);
    }
    const row = await this.repo.runTransaction((tx) => this.iniciarCancelamento(scope, id, tx));
    return toView(await this.concluirCancelamento(scope, row));
  }

  /**
   * Re-drive de UM JCP preso em `CANCELLING` (rescan da bandeja e, no PR-2, o job; sem rota própria). Não lança por falha do
   * efeito: classifica e grava a pendência. Fora de `CANCELLING` não há o que concluir.
   */
  async redriveCancelling(scope: AccountingScope, id: string): Promise<CancelRedriveResult> {
    this.assertManage(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (row?.status !== 'CANCELLING') return { outcome: 'completed' };
    try {
      await this.concluirCancelamento(scope, row);
      return { outcome: 'completed' };
    } catch (error) {
      return cancelFailureResult(error, JCP_CANCEL_POISON);
    }
  }

  /**
   * CANCELLING PR-2 (2.11, F-RD-3 b; dono, 25/11) — re-drive de UM JCP que a queda deixou em `PENDING_POST`: posta o que falta ou vincula o
   * lançamento vivo. `completed` também quando não há o que o job possa fazer: o lançamento estornado à mão só sai pela ação da pessoa
   * (`cancel`), então não vira pendência. A falha é classificada e gravada, sem lançar.
   */
  async redriveLancamento(scope: AccountingScope, id: string): Promise<CancelRedriveResult> {
    this.assertManage(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (!row || !faltaLancar(row)) return { outcome: 'completed' };
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    try {
      await this.lancar(scope, row);
      return { outcome: 'completed' };
    } catch (error) {
      if (!(await this.aindaFaltaLancar(s, id))) {
        await this.pendingRecorder.resolve(s, JCP_LANCAMENTO_PENDING_SOURCE_TYPE, id);
        return { outcome: 'completed' };
      }
      await this.pendingRecorder.recordCancelFailure(s, { sourceType: JCP_LANCAMENTO_PENDING_SOURCE_TYPE, sourceId: id }, error, []);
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
      const achado = await this.postingService.findEntryStanding(s, JCP_SOURCE_TYPE, id);
      return !!agora && faltaLancar(agora) && (!achado || achado.standing === 'LIVE');
    } catch (releitura) {
      logger.warn('JCP: não deu para reler o registro depois da falha do lançamento (a pendência é gravada)', { id, error: releitura });
      return true;
    }
  }

  /** Item 31 (L13, L16) — DARF 5706 da competência, um por decêndio do crédito. */
  async irrfMensal(scope: AccountingScope, query: JcpIrrfQuery): Promise<JcpIrrf> {
    this.assertRead(scope);
    const calcs = await this.repo.listDaCompetencia(scope.ownerUserId, query.competencia, JCP_STATUS_NO_IRRF);
    const feriados = await this.legalParams.fotografia(['FERIADO_NACIONAL']);
    const porDecendio = new Map<number, { decendio: number; vencimento: string; totalCents: number; calculos: string[] }>();
    for (const c of calcs) {
      const d = decendioDe(c.dataCredito);
      const g = porDecendio.get(d) ?? { decendio: d, vencimento: vencimentoIrrfJcp(c.dataCredito, feriados), totalCents: 0, calculos: [] };
      g.totalCents += Number(c.irrfCents);
      g.calculos.push(c.id);
      porDecendio.set(d, g);
    }
    const darfs = [...porDecendio.values()].sort((a, b) => a.decendio - b.decendio);
    return { competencia: query.competencia, codigoReceita: CODIGO_RECEITA_JCP, totalCents: darfs.reduce((t, d) => t + d.totalCents, 0), darfs };
  }

  async get(scope: AccountingScope, id: string): Promise<JcpView> {
    this.assertRead(scope);
    return toView(await this.carregar(scope, id));
  }

  /** Item 28 (L9, L11, F-IRD-11) — a conta debitada (despesa de JCP ou a de PL), JCP a pagar e IRRF a recolher. */
  private async contasDoLancamento(s: AccountingScope, input: Pick<JcpPreviewInput, 'forma' | 'debitoPlAccountId'>) {
    const fp = await this.fiscalProfileRepo.findByScope(s);
    const exigir = (id: string | null | undefined, rotulo: string): string => {
      if (!id) throw new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade (F-TA-7).`);
      return id;
    };
    return {
      debitoAccountId: input.forma === 'PL' ? (input.debitoPlAccountId as string) : exigir(fp?.jcpDespesaAccountId, 'despesa de JCP'),
      jcpPagarAccountId: exigir(fp?.jcpPagarAccountId, 'JCP a pagar'),
      irrfRecolherAccountId: exigir(fp?.irrfRecolherAccountId, 'IRRF a recolher'),
    };
  }

  /** Item 28 — D conta debitada total / C JCP a pagar líquido / C IRRF a recolher (o crédito individualizado do § 10). */
  private async linhas(
    s: AccountingScope,
    contas: { debitoAccountId: string; jcpPagarAccountId: string; irrfRecolherAccountId: string },
    total: bigint,
    irrf: bigint,
  ): Promise<Array<{ accountCode: string; debitCents: number; creditCents: number }>> {
    // Os três ids vêm do cálculo gravado ou do perfil fiscal (nunca do pedido): conta sumida nomeia o papel dela, não o cuid.
    const codigo = async (id: string, papel: string) => {
      const conta = await this.accountRepo.findById(s, id);
      if (!conta || conta.deletedAt) throw new NotFoundError(`Conta de ${papel} não encontrada nesta unidade.`);
      return conta.code;
    };
    const lines = [
      { accountCode: await codigo(contas.debitoAccountId, 'débito do JCP'), debitCents: Number(total), creditCents: 0 },
      { accountCode: await codigo(contas.jcpPagarAccountId, 'JCP a pagar'), debitCents: 0, creditCents: Number(total - irrf) },
    ];
    if (irrf > 0n) lines.push({ accountCode: await codigo(contas.irrfRecolherAccountId, 'IRRF a recolher'), debitCents: 0, creditCents: Number(irrf) });
    return lines;
  }

  /** Itens 28 e 29 — commit 2 + CAS do lançamento; depois a Parte A + CAS de `lalurEntryIds` numa tx própria. */
  private async lancar(scope: AccountingScope, row: InterestOnEquityWithAlocacoes): Promise<InterestOnEquityWithAlocacoes> {
    const owner = scope.ownerUserId;
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    let atual = row;
    if (atual.status === 'PENDING_POST') {
      const achado = await this.postingService.findEntryStanding(s, JCP_SOURCE_TYPE, atual.id);
      if (achado) assertVinculavel(atual, achado);
      let entry = achado?.entry;
      if (!entry) {
        const contas = await this.contasDoLancamento(s, { forma: atual.forma as FormaJcp, debitoPlAccountId: atual.debitoAccountId });
        entry = await this.postingService.postEntry(s, {
          unitId: s.unitId,
          date: atual.dataCredito,
          description: `Juros sobre o capital próprio ${atual.periodo}/${atual.anoCalendario} (${atual.forma}) — cálculo ${atual.id}`,
          sourceType: JCP_SOURCE_TYPE,
          automaticWriter: true,
          sourceId: atual.id,
          lines: await this.linhas(s, { ...contas, debitoAccountId: atual.debitoAccountId }, atual.totalCents, atual.irrfCents),
        });
      }
      await this.vincular(s, atual, entry.id);
      atual = (await this.repo.findById(owner, atual.id)) ?? atual;
    }
    if (atual.status === 'POSTED' && atual.lalurEntryIds === null && atual.entryId) await this.gravarParteA(s, atual, atual.entryId);
    return (await this.repo.findById(owner, atual.id)) ?? atual;
  }

  /**
   * O vínculo decide sobre a releitura do razão na MESMA tx que grava: um estorno manual entre a leitura e aqui não pode virar `POSTED`
   * (CANCELLING PR-2, 2.11). A pendência do lançamento fica para `gravarParteA`: sem a Parte A o JCP ainda não está completo.
   */
  private async vincular(s: AccountingScope, row: InterestOnEquityWithAlocacoes, entryId: string): Promise<void> {
    await this.repo.runTransaction(async (tx) => {
      if ((await this.repo.findById(s.ownerUserId, row.id, tx))?.status !== 'PENDING_POST') return; // outra chamada vinculou ou cancelou; a releitura mostra
      const agora = await this.postingService.findEntryStanding(s, JCP_SOURCE_TYPE, row.id, tx);
      if (agora) assertVinculavel(row, agora);
      await this.repo.markPosted(s.ownerUserId, row.id, entryId, tx);
    });
  }

  /**
   * Item 29 (F-IRD-11; L-IRD-6: "Conta debitada") — linhas `system` da Parte A em `lalur` e `lacs`, IND_RELACAO 2 com a
   * conta debitada no lançamento do JCP e o vínculo M312 a ele. Os códigos vêm do catálogo L12 do ano. Tudo numa tx com o
   * CAS de `lalurEntryIds`: ou grava tudo, ou nada. O razão é relido na mesma tx: lançamento estornado à mão não ganha Parte A (o conciliado
   * ganha, ele vale no razão). É o último passo do lançamento, então fecha a pendência dele.
   */
  private async gravarParteA(s: AccountingScope, row: InterestOnEquityWithAlocacoes, entryId: string): Promise<void> {
    const previstas = lalurPrevisto(row.forma as FormaJcp, row.totalCents, row.limiteDedutivelCents, (livro) => codigosJcp(livro, row.anoCalendario));
    await this.repo.runTransaction(async (tx) => {
      const agora = await this.postingService.findEntryStanding(s, JCP_SOURCE_TYPE, row.id, tx);
      if (agora) assertVivo(row, agora);
      const ids: string[] = [];
      for (const l of previstas) {
        const e = await this.lalurRepo.createEntry(
          {
            userId: s.ownerUserId,
            unitId: s.unitId,
            year: row.anoCalendario,
            quarter: row.periodo,
            livro: l.livro,
            codigo: l.codigo,
            valorCents: l.valorCents,
            indRelacao: '2',
            histLancamento: JCP_LALUR_HISTORICO,
            parteBId: null,
            accountId: row.debitoAccountId,
            createdById: s.actorUserId,
            origem: 'system',
          },
          tx,
        );
        await this.lalurRepo.replaceEntryJournalLinks(e.id, [entryId], tx);
        ids.push(e.id);
      }
      if (!(await this.repo.setLalurEntryIds(s.ownerUserId, row.id, ids, tx))) throw new ConflictError(`A Parte A do ${describeJcp(row)} já foi gravada.`);
      await this.auditService.append(tx, s, {
        actorUserId: s.actorUserId,
        eventType: JCP_LALUR_RECORDED,
        targetType: 'interest_on_equity',
        targetId: row.id,
        payload: { calculationId: row.id, lalurEntryIds: ids.join(',') },
      });
      await this.pendingRecorder.resolve(s, JCP_LANCAMENTO_PENDING_SOURCE_TYPE, row.id, tx);
    });
  }

  private async carregar(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<InterestOnEquityWithAlocacoes> {
    const row = await this.repo.findById(scope.ownerUserId, id, tx);
    if (!row) throw new NotFoundError(`JCP '${id}' não encontrado.`);
    return row;
  }

  /** Item 30 — gate do cancelamento: POSTED e não pago (L-IRD-4; emenda do dono de 23/12: estorno de JCP, deste ou de outro, não é baixa). */
  private async assertCancelavel(scope: AccountingScope, row: InterestOnEquityWithAlocacoes, tx?: Prisma.TransactionClient): Promise<void> {
    if (row.status !== 'POSTED') throw new ConflictError(`Só um JCP lançado (POSTED) pode ser cancelado; este está ${row.status}.`, 'JCP_NAO_POSTADO');
    await this.assertNaoPago(scope, row, tx);
  }

  private async assertNaoPago(scope: AccountingScope, row: InterestOnEquityWithAlocacoes, tx?: Prisma.TransactionClient): Promise<void> {
    const fp = await this.fiscalProfileRepo.findByScope({ ...scope, unitId: row.unitId }, tx);
    if (!fp?.jcpPagarAccountId || !row.entryId) return;
    const pago = await this.repo.debitosNaContaDesde(scope.ownerUserId, fp.jcpPagarAccountId, new Date(row.dataCredito), { entryId: row.entryId, fonte: JCP_SOURCE_TYPE }, STATUS_DE_BAIXA_VIVA, tx);
    if (pago > 0n) throw new ConflictError(`JCP já pago: há baixa de ${pago} centavos no JCP a pagar desde ${row.dataCredito}. Estorne a baixa antes.`, 'JCP_JA_PAGO');
  }

  /**
   * F-CX-2 (a) — pré-cheque de LEITURA do estorno, para o `CANCELLING` evitável não nascer: o gate autoritativo segue dentro
   * do `reverseEntry`. Lançamento já estornado não tem o que checar (o replay é idempotente e anterior ao gate de período).
   */
  private async assertEstornavel(scope: AccountingScope, row: InterestOnEquityWithAlocacoes): Promise<void> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    const entry = await this.postingService.findEntryBySource(s, JCP_SOURCE_TYPE, row.id);
    if (!entry || entry.reversedById || entry.status === 'Reversed') return;
    if (entry.status === 'Reconciled') throw new ValidationError(`O lançamento do ${describeJcp(row)} está conciliado: desfaça a conciliação antes de cancelar.`);
    await this.postingService.assertPeriodOpenFor(s, row.dataCredito);
  }

  /**
   * Lacuna ec75 (dono, 23/12/2026: "Pode liberar") — JCP preso em `PENDING_POST` (queda antes do vínculo) com o lançamento
   * estornado à mão. O razão já está desfeito e nada novo nasce nele: vínculo, gate (pago), intenção e conclusão numa tx só, sobre
   * a mesma leitura do razão; quem lê de fora vê `PENDING_POST` ou `CANCELLED`, nunca o meio.
   */
  private async cancelarPreso(scope: AccountingScope, id: string, tx: Prisma.TransactionClient): Promise<InterestOnEquityWithAlocacoes> {
    const row = await this.carregar(scope, id, tx);
    if (row.status !== 'PENDING_POST') throw mudouDeStatus(row);
    const achado = await this.postingService.findEntryStanding({ ...scope, unitId: row.unitId }, JCP_SOURCE_TYPE, id, tx);
    if (!achado || achado.standing === 'LIVE') {
      throw new ConflictError(`O ${describeJcp(row)} ainda não foi lançado: conclua o lançamento dele e depois o cancele.`, 'JCP_NAO_POSTADO');
    }
    if (achado.standing === 'REINSTATED') throw new ConflictError(valorVoltou(row, achado), 'JCP_NAO_POSTADO');
    if (!(await this.repo.markPosted(scope.ownerUserId, id, achado.entry.id, tx))) throw mudouDeStatus(row);
    await this.iniciarCancelamento(scope, id, tx, achado.last.date.toISOString().slice(0, 10));
    return this.concluirNaTx(scope, id, tx);
  }

  /**
   * Passo 2 do `cancel` — gate autoritativo e intenção na mesma tx. Já em `CANCELLING` (item 1.5): retoma o que está gravado.
   * `dataDoEstorno` só vem quando o estorno já existe (`cancelarPreso`); fora disso ele sai na `dataCredito`. Em cancelamento o lançamento não
   * tem mais o que concluir: a pendência dele fecha aqui.
   */
  private async iniciarCancelamento(scope: AccountingScope, id: string, tx: Prisma.TransactionClient, dataDoEstorno?: string): Promise<InterestOnEquityWithAlocacoes> {
    const row = await this.carregar(scope, id, tx);
    if (row.status === 'CANCELLING') return row;
    await this.assertCancelavel(scope, row, tx);
    if (!(await this.repo.casStartCancelling(scope.ownerUserId, id, scope.actorUserId, tx))) throw mudouDeStatus(row);
    await this.auditService.append(tx, { ...scope, unitId: row.unitId }, {
      actorUserId: scope.actorUserId,
      eventType: JCP_CANCEL_REQUESTED,
      targetType: 'interest_on_equity',
      targetId: id,
      payload: { calculationId: id, reversalDate: dataDoEstorno ?? row.dataCredito },
    });
    await this.pendingRecorder.resolve({ ...scope, unitId: row.unitId }, JCP_LANCAMENTO_PENDING_SOURCE_TYPE, id, tx);
    return row;
  }

  /** Passos 3 e 4 com o registro da pendência; o erro original sobe intacto. */
  private async concluirCancelamento(scope: AccountingScope, row: InterestOnEquityWithAlocacoes): Promise<InterestOnEquityWithAlocacoes> {
    try {
      return await this.estornarEConcluir(scope, row);
    } catch (error) {
      // Outra chamada concluiu enquanto esta falhava: está cancelado, e gravar a pendência agora a deixaria órfã na bandeja.
      const agora = await this.repo.findById(scope.ownerUserId, row.id).catch((releitura: unknown) => {
        logger.warn('JCP: não deu para reler o status depois da falha do cancelamento (a pendência é gravada)', { id: row.id, error: releitura });
        return null;
      });
      if (agora?.status === 'CANCELLED') return agora;
      await this.pendingRecorder.recordCancelFailure(
        { ...scope, unitId: row.unitId },
        { sourceType: JCP_CANCEL_PENDING_SOURCE_TYPE, sourceId: row.id },
        error,
        JCP_CANCEL_POISON,
      );
      throw error;
    }
  }

  /** Cada passo é idempotente: serve à 1ª chamada, à retomada e ao re-drive. */
  private async estornarEConcluir(scope: AccountingScope, row: InterestOnEquityWithAlocacoes): Promise<InterestOnEquityWithAlocacoes> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    await this.assertNaoPago(scope, row); // baixa lançada depois da intenção: recusa antes do estorno
    if (row.entryId) {
      await this.postingService.reverseEntry(s, {
        unitId: s.unitId,
        lancamentoId: row.entryId,
        reversalPostingDate: row.dataCredito,
        reason: `JCP ${row.id} cancelado`,
        automaticWriter: true,
      });
    }
    return this.repo.runTransaction((tx) => this.concluirNaTx(scope, row.id, tx));
  }

  /** Passo 4 — pago de novo + arquivo da Parte A + `CANCELLING → CANCELLED` + trilha + pendência resolvida. */
  private async concluirNaTx(scope: AccountingScope, id: string, tx: Prisma.TransactionClient): Promise<InterestOnEquityWithAlocacoes> {
    const atual = await this.carregar(scope, id, tx);
    if (atual.status === 'CANCELLED') return atual; // outra chamada concluiu: sem 2ª trilha
    const s: AccountingScope = { ...scope, unitId: atual.unitId };
    await this.assertNaoPago(scope, atual, tx);
    const ids = (atual.lalurEntryIds as string[] | null) ?? [];
    for (const lid of ids) {
      const e = await this.lalurRepo.findEntryById(s, lid, tx);
      if (e && !e.deletedAt) await this.lalurRepo.updateEntry(s, lid, { deletedAt: new Date(), codigo: deletedLalurCodigo(lid, e.codigo) }, tx);
    }
    if (!(await this.repo.markCancelled(scope.ownerUserId, id, tx))) throw mudouDeStatus(atual);
    await this.auditService.append(tx, s, {
      actorUserId: scope.actorUserId,
      eventType: JCP_CANCELLED,
      targetType: 'interest_on_equity',
      targetId: id,
      payload: { calculationId: id, entryId: atual.entryId ?? '', lalurEntryIds: ids.join(',') },
    });
    await this.pendingRecorder.resolve(s, JCP_CANCEL_PENDING_SOURCE_TYPE, id, tx);
    return this.carregar(scope, id, tx);
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler o JCP.');
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para confirmar ou cancelar o JCP.');
  }

  async calcular(s: AccountingScope, input: JcpPreviewInput, tx?: Prisma.TransactionClient): Promise<CalculoJcp> {
    // Item 22 (F-IRD-12) e item 23 (F-IRD-17): só no Real; o período segue a forma do perfil, como no X7.
    const perfil = await this.companyRepo.findByYear(s, input.anoCalendario, tx);
    if (!perfil || perfil.regime !== 'REAL') {
      throw new ValidationError(
        'JCP só no lucro real (F-IRD-12): fora dele não há dedução, e o IRRF de 17,5% é definitivo ao sócio PF.',
        null,
        'JCP_SO_NO_LUCRO_REAL',
      );
    }
    const forma = formaEfetiva(perfil.regime, perfil.formaApuracaoIrpjCsll);
    if ((forma === 'ANUAL') !== (input.periodo === 'A00')) {
      throw new ValidationError(`Período ${input.periodo} não serve ao Real ${forma ?? 'sem forma'}: trimestral usa T01..T04; anual usa A00.`, null, 'PERIODO_INCOMPATIVEL_COM_A_FORMA');
    }
    const janela = janelaDoPeriodo(input.anoCalendario, input.periodo);
    if (input.dataCredito < janela.de || input.dataCredito > janela.ate) {
      throw new ValidationError(`dataCredito ${input.dataCredito} fora do período ${input.periodo} (${janela.de} a ${janela.ate}) — L-IRD-3.`, null, 'DATA_CREDITO_FORA_DO_PERIODO');
    }

    // Item 22 (F-IRD-14, F-IRD-7): participações vigentes somam 100% e nenhum sócio no exterior.
    const socios = (await this.partnerRepo.list(s, tx)).filter((p) => vigenteEm(p, input.dataCredito));
    if (socios.some((p) => !p.residenteBrasil)) {
      throw new ValidationError('Há sócio não residente no Brasil: o JCP a residente no exterior está fora do escopo (F-IRD-7).', null, 'SOCIO_NAO_RESIDENTE_FORA_DO_ESCOPO');
    }
    const soma = somaParticipacaoBp(socios);
    if (soma !== PARTICIPACAO_TOTAL_BP) {
      throw new ValidationError(`As participações vigentes em ${input.dataCredito} somam ${soma} bp; o JCP exige ${PARTICIPACAO_TOTAL_BP} (item 22).`, null, 'SOMA_PARTICIPACOES_INVALIDA');
    }

    const mapa = perfil.jcpBaseContas as JcpBaseContas | null;
    if (!mapa) throw new ValidationError('Mapa das contas do PL (jcpBaseContas) não configurado no perfil da empresa (item 8).', null, 'JCP_MAPA_PL_NAO_CONFIGURADO');
    if (input.forma === 'PL') {
      const conta = await this.accountRepo.findById(s, input.debitoPlAccountId as string, tx);
      if (!conta || conta.deletedAt) throw new NotFoundError(`Conta '${input.debitoPlAccountId}' não encontrada nesta unidade.`);
      if (conta.nature !== 'Equity') throw new ValidationError(`A conta debitada no JCP em PL tem de ser Equity; '${conta.code}' é ${conta.nature}.`);
    }

    // Item 22 (L-IRD-3): TJLP vigente do início do período até a dataCredito; sem linha → PARAMETRO_LEGAL_AUSENTE.
    const linhas: LinhaLegal[] = await this.legalParams.fotografia(['TJLP', 'IRRF_DISTRIBUICAO']);
    const taxaDoDia = (dia: string) => exigirLinhaVigente(linhas, 'TJLP', chaveTjlp(dia), dia).valorInt as number;
    const aliquotaBp = exigirLinhaVigente(linhas, 'IRRF_DISTRIBUICAO', 'ALIQUOTA_JCP_BP', input.dataCredito).valorInt as number;

    // Item 24 — base pro rata die pelo saldo do fim do dia anterior.
    const grupos = Object.entries(mapa) as Array<[JcpBaseGrupo, string[]]>;
    const grupoDe = new Map<string, JcpBaseGrupo>();
    for (const [g, ids] of grupos) for (const id of ids) grupoDe.set(id, g);
    const movs = await this.repo.movimentosDasContas(s.ownerUserId, [...grupoDe.keys()], new Date(input.dataCredito), LEDGER_STATUSES, tx);
    const saldoAte = saldosPorGrupo(movs, grupoDe);
    const fimAnoAnterior = `${input.anoCalendario - 1}-12-31`;
    const lucrosAnoAnterior = saldoAte(fimAnoAnterior, ['LUCROS_ACUMULADOS']);
    const baseNoFimDoDia = (dia: string): bigint => {
      // § 1º VI (L12): lucros acumulados só até o saldo apurado no exercício anterior.
      const la = saldoAte(dia, ['LUCROS_ACUMULADOS']);
      return saldoAte(dia, ['CAPITAL_INTEGRALIZADO', 'RESERVAS_CAPITAL', 'RESERVAS_LUCROS', 'ACOES_TESOURARIA']) + (la < lucrosAnoAnterior ? la : lucrosAnoAnterior);
    };
    const { faixas, jurosMaxTjlpCents } = faixasJcp(janela.de, input.dataCredito, baseNoFimDoDia, taxaDoDia);

    // Item 25 — limites: lucro do período antes do JCP, após a CSLL e antes do IRPJ (§§ 2º I e 3º), e lucros + reservas
    // no início do período (L-IRD-2).
    const fp = await this.fiscalProfileRepo.findByScope(s, tx);
    const fora = new Set([fp?.jcpDespesaAccountId, fp?.irpjDespesaAccountId].filter((id): id is string => !!id));
    const doPeriodo = await this.repo.totaisDaUnidade(s.ownerUserId, s.unitId, {
      de: new Date(janela.de),
      ate: new Date(janela.ate),
      status: LEDGER_STATUSES,
      excluirFontes: [CLOSING_SOURCE_TYPE],
    }, tx);
    const lucro = doPeriodo
      .filter((t) => (t.nature === 'Revenue' || t.nature === 'Expense') && !fora.has(t.accountId))
      .reduce((acc, t) => acc + t.creditCents - t.debitCents, 0n);
    const lucrosReservas = saldoAte(diaAnterior(janela.de), ['LUCROS_ACUMULADOS', 'RESERVAS_LUCROS']);
    const limites = limiteDedutivel(jurosMaxTjlpCents, lucro, lucrosReservas);

    const total = BigInt(input.totalCents);
    const alocacoes = this.alocar(input, socios, total).map((a) => {
      const irrf = irrfJcp(a.brutoCents, aliquotaBp);
      return { ...a, irrfCents: irrf, liquidoCents: a.brutoCents - irrf };
    });

    // Item 8 — conta de PL com saldo e fora do mapa aparece como aviso.
    const avisos: string[] = [];
    const naData = await this.repo.totaisDaUnidade(s.ownerUserId, s.unitId, { ate: new Date(diaAnterior(input.dataCredito)), status: LEDGER_STATUSES, excluirFontes: [] }, tx);
    const foraDoMapa = naData.filter((t) => t.nature === 'Equity' && t.creditCents !== t.debitCents && !grupoDe.has(t.accountId)).map((t) => t.code).sort();
    if (foraDoMapa.length > 0) {
      avisos.push(`Contas de PL com saldo fora do mapa da base do JCP (jcpBaseContas): ${foraDoMapa.join(', ')}. Confira se alguma entra no art. 75 I–V.`);
    }

    return {
      unitId: s.unitId,
      anoCalendario: input.anoCalendario,
      periodo: input.periodo,
      dataCredito: input.dataCredito,
      forma: input.forma,
      totalCents: total,
      faixas,
      jurosMaxTjlpCents,
      ...limites,
      excessoIndedutivelCents: total > limites.limiteDedutivelCents ? total - limites.limiteDedutivelCents : 0n,
      alocacoes,
      lalurPrevisto: lalurPrevisto(input.forma, total, limites.limiteDedutivelCents, (livro) => codigosJcp(livro, input.anoCalendario)),
      avisos,
      aliquotaBp,
      parametros: parametrosUsados(
        linhas.filter((l) => l.tabela === 'TJLP' || l.chave === 'ALIQUOTA_JCP_BP'),
        janela.de,
        input.dataCredito,
      ),
    };
  }

  /** Item 26 — rateio pela participação, ou o do corpo: só sócios vigentes, e a soma bate com o total. */
  private alocar(
    input: JcpPreviewInput,
    socios: ReadonlyArray<{ id: string; participacaoBp: number }>,
    total: bigint,
  ): Array<{ partnerId: string; participacaoBp: number; brutoCents: bigint }> {
    const bp = new Map(socios.map((p) => [p.id, p.participacaoBp]));
    if (!input.rateio) {
      return rateioPorParticipacao(total, socios.map((p) => ({ partnerId: p.id, participacaoBp: p.participacaoBp }))).map((r) => ({
        ...r,
        participacaoBp: bp.get(r.partnerId) as number,
      }));
    }
    const fora = input.rateio.filter((r) => !bp.has(r.partnerId)).map((r) => r.partnerId);
    if (fora.length > 0) throw new ValidationError(`Rateio com quem não é sócio vigente em ${input.dataCredito}: ${fora.join(', ')}.`, null, 'RATEIO_INVALIDO');
    const soma = input.rateio.reduce((acc, r) => acc + BigInt(r.brutoCents), 0n);
    if (soma !== total) throw new ValidationError(`O rateio soma ${soma} centavos; o total é ${total}.`, null, 'RATEIO_INVALIDO');
    return input.rateio.map((r) => ({ partnerId: r.partnerId, participacaoBp: bp.get(r.partnerId) as number, brutoCents: BigInt(r.brutoCents) }));
  }
}

/** Saldo credor (crédito − débito) acumulado até o fim de `dia`, somado nos grupos pedidos. */
function saldosPorGrupo(movs: readonly MovimentoDiario[], grupoDe: ReadonlyMap<string, JcpBaseGrupo>) {
  const ordenados = [...movs].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  return (dia: string, grupos: readonly JcpBaseGrupo[]): bigint => {
    let s = 0n;
    for (const m of ordenados) {
      if (m.dia > dia) break;
      if (grupos.includes(grupoDe.get(m.accountId) as JcpBaseGrupo)) s += m.creditCents - m.debitCents;
    }
    return s;
  };
}

/** Item 29 — os códigos da exclusão e da adição do JCP no catálogo L12 vigente no ano. */
export function codigosJcp(livro: 'lalur' | 'lacs', ano: number): { exclusao: string; adicaoExcesso: string } {
  const achar = (descricao: string, tipoLanc: string) => {
    const linha = linhasDoLivro(livro).find((l) => l.descricao === descricao && l.tipoLanc === tipoLanc && vigenteNoAno(l, ano));
    if (!linha) throw new ValidationError(`Catálogo L12 sem a linha "${descricao}" (${livro}) vigente em ${ano}.`);
    return linha.codigo;
  };
  return { exclusao: achar(DESCRICAO_EXCLUSAO_JCP, 'E'), adicaoExcesso: achar(DESCRICAO_ADICAO_EXCESSO_JCP, 'A') };
}

/** FIX-MENSAGENS-ID-INTERNO lote 3 (F-MSG-2 a1; dono, chat, 05/11): o JCP não tem tela; é nomeado por período/ano/forma, como no histórico do lançamento. */
function describeJcp(row: { periodo: string; anoCalendario: number; forma: string }): string {
  return `JCP ${row.periodo}/${row.anoCalendario} (${row.forma})`;
}

/** O estorno à mão foi estornado: concluir vincularia um lançamento marcado como estornado, e cancelar deixaria valor vivo no razão. */
function valorVoltou(row: { periodo: string; anoCalendario: number; forma: string }, { last }: EntryStanding): string {
  return `O ${describeJcp(row)} não pode ser lançado nem cancelado agora, porque o estorno do lançamento foi estornado e o valor voltou ao razão: estorne o lançamento ${numeroNoDiario(last) ?? 'que o trouxe de volta'} e depois o cancele.`;
}

/** O que o re-drive do lançamento ainda tem a fazer: postar ou vincular, e depois gravar a Parte A. */
function faltaLancar(row: InterestOnEquityWithAlocacoes): boolean {
  return row.status === 'PENDING_POST' || (row.status === 'POSTED' && row.lalurEntryIds === null && row.entryId !== null);
}

/** O lançamento ainda vale no razão, conciliado ou não; a recusa diz a saída. */
function assertVivo(row: { periodo: string; anoCalendario: number; forma: string }, achado: EntryStanding): void {
  if (achado.standing === 'REINSTATED') throw new ValidationError(valorVoltou(row, achado));
  if (achado.standing === 'REVERSED' || achado.entry.status === 'Reversed') {
    throw new ValidationError(`O lançamento do ${describeJcp(row)} foi estornado fora do fluxo: cancele o JCP.`);
  }
}

/** Item 28 — só o lançamento vivo e não conciliado é vinculado. */
function assertVinculavel(row: { periodo: string; anoCalendario: number; forma: string }, achado: EntryStanding): void {
  assertVivo(row, achado);
  if (achado.entry.status !== 'Posted') throw new ValidationError(`O lançamento do ${describeJcp(row)} está conciliado: desfaça a conciliação e conclua de novo.`);
}

function mudouDeStatus(row: { periodo: string; anoCalendario: number; forma: string }): ConflictError {
  return new ConflictError(`O ${describeJcp(row)} mudou de status durante o cancelamento.`);
}

function somaIrrf(c: CalculoJcp): bigint {
  return c.alocacoes.reduce((t, a) => t + a.irrfCents, 0n);
}

/** L-IRD-5 — hash do cálculo inteiro (o que a prévia mostra + a proveniência dos parâmetros). */
export function previaSha256(c: CalculoJcp): string {
  const { previaSha256: _vazio, ...semHash } = toPreviewSemHash(c);
  return createHash('sha256').update(JSON.stringify({ ...semHash, parametros: c.parametros.sha256 })).digest('hex');
}

function memoriaDe(c: CalculoJcp) {
  const p = toPreviewSemHash(c);
  return { faixas: p.faixas, limite50LucroCents: p.limite50LucroCents, limite50ReservasCents: p.limite50ReservasCents, lalurPrevisto: p.lalurPrevisto, avisos: p.avisos };
}

function toPreview(c: CalculoJcp): JcpPreview {
  return { ...toPreviewSemHash(c), previaSha256: previaSha256(c) };
}

function toView(row: InterestOnEquityWithAlocacoes): JcpView {
  return {
    id: row.id,
    unitId: row.unitId,
    anoCalendario: row.anoCalendario,
    periodo: row.periodo,
    dataCredito: row.dataCredito,
    forma: row.forma,
    debitoAccountId: row.debitoAccountId,
    totalCents: Number(row.totalCents),
    irrfCents: Number(row.irrfCents),
    liquidoCents: Number(row.liquidoCents),
    jurosMaxTjlpCents: Number(row.jurosMaxTjlpCents),
    limiteDedutivelCents: Number(row.limiteDedutivelCents),
    excessoCents: Number(row.excessoCents),
    status: row.status,
    entryId: row.entryId,
    lalurEntryIds: (row.lalurEntryIds as string[] | null) ?? null,
    alocacoes: row.alocacoes.map((a) => ({
      partnerId: a.partnerId,
      participacaoBp: a.participacaoBp,
      brutoCents: Number(a.brutoCents),
      irrfCents: Number(a.irrfCents),
      liquidoCents: Number(a.liquidoCents),
    })),
    memoria: row.memoria,
    previaSha256: row.previaSha256,
  };
}

function toPreviewSemHash(c: CalculoJcp): JcpPreview {
  return {
    previaSha256: '',
    faixas: c.faixas.map((f) => ({ de: f.de, ate: f.ate, baseCents: Number(f.baseCents), taxaDiaria: taxaDiariaTexto(f), jurosCents: Number(f.jurosCents) })),
    jurosMaxTjlpCents: Number(c.jurosMaxTjlpCents),
    limite50LucroCents: Number(c.limite50LucroCents),
    limite50ReservasCents: Number(c.limite50ReservasCents),
    limiteDedutivelCents: Number(c.limiteDedutivelCents),
    excessoIndedutivelCents: Number(c.excessoIndedutivelCents),
    alocacoes: c.alocacoes.map((a) => ({
      partnerId: a.partnerId,
      participacaoBp: a.participacaoBp,
      brutoCents: Number(a.brutoCents),
      irrfCents: Number(a.irrfCents),
      liquidoCents: Number(a.liquidoCents),
    })),
    lalurPrevisto: c.lalurPrevisto.map((l) => ({ livro: l.livro, codigo: l.codigo, valorCents: Number(l.valorCents) })),
    avisos: c.avisos,
  };
}
