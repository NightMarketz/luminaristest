/**
 * IbsCbsAssessmentService — apuração MENSAL de IBS/CBS no regime regular (IBS-CBS-2027 PR-2). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: reverseEntry da reclassificação viva de cada linha SUPERSEDED do (PJ, ano, mês, tributo) e depois
 *              postEntry(sourceType='ibs_cbs_assessment', sourceId=<id da apuração>) no último dia do mês: D receita de
 *              serviços (3.1) / D receita de revenda (3.3) / C IBS|CBS a recolher do perfil fiscal = débitos dos documentos
 *              (BRIEF item 12, F-IBS-8 c, F-IBS-14 a) e, no MESMO lançamento, a compensação dos créditos APROPRIADO do mês:
 *              D a recolher / C IBS|CBS a recuperar (PR-3 item 16; dono 21/10 "razão completo") — o a recolher sai líquido;
 *              a antecipação do pacote (itens 17–18) fica só na apuração (V7); gate de período dentro da tx do postEntry;
 *              a reclassificação é achada pela FONTE
 *              teste: ibsCbsProvision.integration.test.ts › "item 12 (commit 1 — razão): D receita de serviços + D receita de revenda / C a recolher = débitos; período fechado ⇒ a confirmação fica, pendente, nenhum lançamento"
 *              teste: ibsCbsProvision.integration.test.ts › "item 12 (substituição): estorna a reclassificação da substituída e posta a da nova — 1 viva por tributo"
 *              teste: ibsCbsCredito.integration.test.ts › "item 16 (compensação): crédito APROPRIADO no mês ⇒ D a recolher / C a recuperar no lançamento da apuração; saldo = débitos − créditos"
 *   commit 2 — subrazão: CAS provisaoEntryId `where null`, sem tx de razão
 *              teste: ibsCbsProvision.integration.test.ts › "item 12 (commit 2 — CAS): crash entre o postEntry e o CAS ⇒ pendente; reconcile reaproveita o lançamento (sem 2º)"
 *   reconcile — reconcileIbsCbsProvisao(): read-first, idempotente; fecha "commit 1 ok, commit 2 falhou" e a reclassificação pendente
 *              teste: ibsCbsProvision.integration.test.ts › "item 12 (reconcile): completa e é idempotente — 2ª chamada sem lançamento novo, mesmo provisaoEntryId"
 *   fora da tx — a confirmação (item 9) commita ANTES, em runTransaction próprio; falha da reclassificação não a desfaz
 *
 * BRIEF `docs/accounting/BE-INCR-IBS-CBS-2027-brief.md` itens 6–13 (F-IBS-2 a). Molde X7 Fase A / X8: a confirmação
 * recalcula FORA da tx e abre UMA `runTransaction` com os gates autoritativos dentro (memória `authoritative-gate-inside-tx`,
 * `tx` propagado ao repo): perfil da PJ igual ao lido, CAS de `expectedSupersedesId` (409), cascata (substituir M derruba
 * M+1.. do tributo, devolvidos em `reconfirmar`). Contas da receita: as dos papéis `receita-serviço` / `receita-revenda`
 * do binding ativo da unidade (mesma fonte do RevenueRecognitionArchetype; porta `RevenueAccountsPort`, adaptada no
 * factory — accounting não importa accountingBinding); sem binding, as do plano padrão (3.1 serviço, 3.3 revenda).
 *   teste: ibsCbsProvision.integration.test.ts › "lacuna #826-2: unidade com receita em outra conta (binding ativo) ⇒ debita as contas dos papéis receita-serviço / receita-revenda, não 3.1/3.3"
 * PR-5 (item 22): `resumo` lê a apuração confirmada e chama a função pura `resumoIbsCbs` (lib/ibsCbsApuracao.ts) — sem escrita.
 */
import type { CompanyFiscalProfile, ConsumptionTaxAssessment, Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IConsumptionTaxAssessmentRepository } from '../repositories/IConsumptionTaxAssessmentRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import { NOTA_VALIDA_STATUSES, statusDeAutorizacao, type IFiscalDocumentRepository } from '../repositories/IFiscalDocumentRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPayableRepository } from '../repositories/IPayableRepository';
import type { IIbsCbsPacoteRepository } from '../repositories/IIbsCbsPacoteRepository';
import type { IBankSettlementRepository } from '../repositories/IBankSettlementRepository';
import { daApuracaoComLancamento, describeApuracao, mesmaUnidade } from '../models/rotulosMensagem';
import { antecipacaoIbsCbsMes, CBS_RATE_PENDING_MESSAGE, CBS_RATE_PENDING_SENATE_RES } from '../models/ibsCbsAntecipacao';
import type { AuditService } from '../../platform/public/audit';
import type { PostingService } from './PostingService';
import { REVENDA_ACCOUNT_CODE, SERVICO_ACCOUNT_CODE } from './receitaBrutaPorAtividade';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { parametrosUsados, type ParametrosUsados } from '../../legalParameters/models/legalParameter';
import {
  IBS_CBS_ANTES_DE_2027,
  IbsCbsResumoSchema,
  MemoriaIbsCbsSchema,
  type IbsCbsResumo,
  type IbsCbsAssessmentConfirmInput,
  type IbsCbsAssessmentListQuery,
  type IbsCbsAssessmentPreviewInput,
} from '../dtos/IbsCbsAssessmentDto';
import { apurarIbsCbsMes, type IbsCbsDocumento, type ResultadoIbsCbs } from '../models/ibsCbsCompetencia';
import { antesDoInicioDaApuracaoIbsCbs, tabelaIbsCbsDe, tabelaProvisoriaCbsDe, vencimentoIbsCbsDe, type TributoConsumo } from '../models/ibsCbsParams';
import { resumoIbsCbs } from '../../../lib/ibsCbsApuracao';
import { fimDoMes } from '../models/taxAssessmentCalcAnual';
import { monthBounds } from '../../platform/public/dates';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import type { MemoriaLinha } from '../models/taxAssessmentCalc';

export const IBS_CBS_ASSESSMENT_CONFIRMED = 'tax.ibs_cbs_assessment.confirmed';
export const IBS_CBS_ASSESSMENT_SUPERSEDED = 'tax.ibs_cbs_assessment.superseded';
/** Item 12: fonte (chave de idempotência do `postEntry`) da reclassificação receita → IBS/CBS a recolher. */
export const IBS_CBS_PROVISION_SOURCE_TYPE = 'ibs_cbs_assessment';

/** Item 10 (ADR D1; LC 214 art. 41 § 1º [D08]): Simples/MEI recolhem IBS/CBS no DAS. */
export const IBS_CBS_SIMPLES_MEI = 'IBS/CBS de optante pelo Simples Nacional/MEI é recolhido no DAS — apuração do regime regular não se aplica (LC 214/2025 art. 41 § 1º; ADR-INCR-IBS-CBS-2027 D1)';

export interface IbsCbsPreviewView {
  /** `CALCULATED_PROVISIONAL` quando alguma alíquota veio da tabela provisória (só na prévia). */
  status: 'CALCULATED' | 'CALCULATED_PROVISIONAL';
  warnings: { code: string; message: string }[];
  anoCalendario: number;
  mes: number;
  tributo: string;
  debitosCents: string;
  creditosCents: string;
  saldoCents: string;
  documentosSemGrupo: number;
  memoria: MemoriaLinha[];
}

export interface IbsCbsAssessmentView extends Omit<IbsCbsPreviewView, 'documentosSemGrupo' | 'status' | 'warnings'> {
  id: string;
  unitId: string;
  regime: string;
  status: string;
  supersedesId: string | null;
  provisaoEntryId: string | null;
  parametrosSha256: string;
  avisoParametroLegal: string | null;
  confirmedAt: string;
}

/** PR-5 item 22 — `IbsCbsResumo` com os centavos em string (JSON). */
export type IbsCbsResumoView = Omit<IbsCbsResumo, 'saldoARecolherCents'> & { saldoARecolherCents: string };

export interface IbsCbsConfirmView {
  assessment: IbsCbsAssessmentView;
  /** Meses posteriores do tributo que a substituição derrubou (MM/AAAA) — reconfirmar. */
  reconfirmar: string[];
}

/** Lacuna #826-2: códigos das contas dos papéis `receita-serviço` / `receita-revenda` do binding ativo da unidade (null = sem binding). */
export interface RevenueAccountsPort {
  contasDeReceita(scope: AccountingScope): Promise<{ servico: string | null; revenda: string | null }>;
}

interface Calculo {
  perfil: CompanyFiscalProfile;
  resultado: ResultadoIbsCbs;
  parametros: ParametrosUsados;
  /** A antecipação usou a taxa provisória da CBS (só possível na prévia). */
  provisoria: boolean;
}

export class IbsCbsAssessmentService {
  constructor(
    private readonly repo: IConsumptionTaxAssessmentRepository,
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalDocumentRepo: Pick<IFiscalDocumentRepository, 'findForIbsCbs' | 'saleIdsWithAuthorizedDocument'>,
    private readonly journalEntryRepo: Pick<IJournalEntryRepository, 'findSourceIdsInWindow'>,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    /** Item 12: a reclassificação em 2 commits (contas do perfil fiscal; razão pelo PostingService). */
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly postingService: Pick<PostingService, 'postEntry' | 'reverseEntry' | 'findEntryBySource'>,
    private readonly revenueAccounts: RevenueAccountsPort,
    /** PR-3 (item 16): créditos das notas de entrada; (itens 17–18): pacote pré-pago (razão + subrazão do saldo). */
    private readonly payableRepo: Pick<IPayableRepository, 'findIbsCbsCredits'>,
    private readonly pacoteRepo: IIbsCbsPacoteRepository,
    /** PR-4 (item 20): recibos de split da competência (F7). O razão já recebeu o D a recolher no recibo — aqui só memória. */
    private readonly splitRepo: Pick<IBankSettlementRepository, 'findIbsCbsSplits'>,
  ) {}

  /** Item 9 — calcula e não persiste. */
  async preview(scope: AccountingScope, input: IbsCbsAssessmentPreviewInput): Promise<IbsCbsPreviewView> {
    this.assertRead(scope);
    const c = await this.calcular(scope, input, { taxaProvisoria: true });
    return toPreview(input, c.resultado, c.provisoria);
  }

  /**
   * CICLO-FISCAL PR-1 (item 8) — a mesma prévia, SEM a policy de usuário (autor PLATFORM), com o saldo a recolher do item 22
   * (sem o split já extinto, nunca negativo). Só o adaptador do ciclo chama.
   */
  async previewPeloSistema(scope: AccountingScope, input: IbsCbsAssessmentPreviewInput): Promise<IbsCbsPreviewView & { saldoARecolherCents: string; parametrosSha256: string }> {
    const c = await this.calcular(scope, input, { taxaProvisoria: true });
    const liquido = c.resultado.saldoCents - c.resultado.splitCents;
    return { ...toPreview(input, c.resultado, c.provisoria), saldoARecolherCents: (liquido > 0n ? liquido : 0n).toString(), parametrosSha256: c.parametros.sha256 };
  }

  /** Item 13 — GET por ano (todas as linhas vivas, CONFIRMED e SUPERSEDED). */
  async list(scope: AccountingScope, q: IbsCbsAssessmentListQuery): Promise<IbsCbsAssessmentView[]> {
    this.assertRead(scope);
    await this.assertCompetenciaApuravel(`${q.anoCalendario}-12`); // o ano inteiro antes do marco ⇒ 400
    const perfil = await this.companyProfileRepo.findByYear(scope, q.anoCalendario);
    if (perfil) assertRegime(perfil.regime);
    return (await this.repo.findMany(scope.ownerUserId, q.anoCalendario)).map(toView);
  }

  /**
   * PR-5 item 22 — resumo de uma apuração: saldo a recolher (saldo − split extinto, nunca negativo), vencimento pela linha
   * `IBS_CBS/<tributo>/VENCIMENTO` (sem linha publicada ⇒ `null` + aviso, não 400) e memória. Feriados = os do município da
   * unidade da apuração (dono, 23/10: no lugar do domicílio da matriz). Simples/MEI ⇒ 400 (item 10).
   */
  async resumo(scope: AccountingScope, id: string): Promise<IbsCbsResumoView> {
    this.assertRead(scope);
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (!row) throw new NotFoundError(`Apuração de IBS/CBS '${id}' não encontrada.`);
    const perfil = await this.companyProfileRepo.findByYear(scope, row.anoCalendario);
    if (perfil) assertRegime(perfil.regime);
    const tributo = row.tributo as TributoConsumo;
    const [linhas, fp] = await Promise.all([
      this.legalParams.fotografia(['IBS_CBS', 'FERIADO_NACIONAL', 'FERIADO_LOCAL']),
      this.fiscalProfileRepo.findByScope({ ...scope, unitId: row.unitId }),
    ]);
    const r = IbsCbsResumoSchema.parse(
      resumoIbsCbs({
        apuracao: { id: row.id, tributo, anoCalendario: row.anoCalendario, mes: row.mes, saldoCents: row.saldoCents, memoria: MemoriaIbsCbsSchema.parse(row.memoria), avisoParametroLegal: row.avisoParametroLegal, substituida: row.status === 'SUPERSEDED' },
        vencimento: vencimentoIbsCbsDe(linhas, tributo, `${row.anoCalendario}-${mm(row.mes)}`),
        feriados: linhas,
        codMun: fp?.codMun ?? null,
      }),
    );
    return { ...r, saldoARecolherCents: r.saldoARecolherCents.toString() };
  }

  /** Item 9 — confirmação (commit único); a reclassificação do item 12 vem depois, em 2 commits. */
  async confirm(scope: AccountingScope, input: IbsCbsAssessmentConfirmInput): Promise<IbsCbsConfirmView> {
    this.assertManage(scope);
    return this.confirmar(scope, input, null);
  }

  /**
   * CICLO-FISCAL item 17 — a confirmação da rotina, SEM a policy de usuário (autor PLATFORM). Nunca substitui uma viva, e só
   * vale se o saldo ainda for o da prévia que a rotina viu. Só o adaptador do ciclo chama.
   */
  async confirmarPeloSistema(scope: AccountingScope, input: IbsCbsAssessmentPreviewInput, expectedSaldoCents: string): Promise<IbsCbsConfirmView> {
    return this.confirmar(scope, { ...input, expectedSupersedesId: null }, expectedSaldoCents);
  }

  private async confirmar(scope: AccountingScope, input: IbsCbsAssessmentConfirmInput, expectedSaldoCents: string | null): Promise<IbsCbsConfirmView> {
    const c = await this.calcular(scope, input);
    if (expectedSaldoCents !== null && c.resultado.saldoCents.toString() !== expectedSaldoCents) {
      throw new ConflictError(`o saldo de ${input.tributo} mudou desde a prévia — refaça a prévia.`, 'IBS_CBS_ASSESSMENT_STALE');
    }
    const { anoCalendario: ano, mes, tributo } = input;
    const owner = scope.ownerUserId;

    const { row, cair, reconfirmar } = await this.repo.runTransaction(async (tx) => {
      const perfilTx = await this.companyProfileRepo.findByYear(scope, ano, tx);
      if (!perfilTx || perfilTx.updatedAt.getTime() !== c.perfil.updatedAt.getTime()) {
        throw new ConflictError(`o perfil fiscal da empresa de ${ano} mudou durante a confirmação — refaça a prévia.`, 'IBS_CBS_ASSESSMENT_STALE');
      }
      const confirmados = await this.repo.findConfirmedFrom(owner, tributo, ano, mes, tx);
      const vivo = confirmados.find((r) => r.anoCalendario === ano && r.mes === mes) ?? null;
      const posteriores = confirmados.filter((r) => r !== vivo);
      // CAS (item 9): o id vivo do mês tem de ser o esperado — null ⇔ nenhum.
      if ((vivo?.id ?? null) !== input.expectedSupersedesId) {
        throw new ConflictError(
          `${tributo} ${mm(mes)}/${ano}: a apuração confirmada viva é ${vivo?.id ?? 'nenhuma'}, diferente de expectedSupersedesId (${input.expectedSupersedesId ?? 'null'}) — refaça a prévia.`,
          'IBS_CBS_ASSESSMENT_CAS',
        );
      }
      // Confirmar um mês NOVO por trás de um posterior confirmado ⇒ 409 (molde X8 item 14); substituir derruba os posteriores.
      if (!vivo && posteriores.length > 0) {
        throw new ConflictError(
          `${posteriores.map((r) => `${mm(r.mes)}/${r.anoCalendario}`).join(', ')} já confirmado depois de ${mm(mes)}/${ano} (${tributo}) — confirme na ordem ou substitua o posterior.`,
          'IBS_CBS_ASSESSMENT_ORDER',
        );
      }
      const cair = vivo ? [vivo, ...posteriores] : [];
      const mudou = await this.repo.markSuperseded(owner, cair.map((r) => r.id), tx);
      if (mudou !== cair.length) {
        throw new ConflictError(`apuração substituída em paralelo em ${mm(mes)}/${ano} — refaça a prévia.`, 'IBS_CBS_ASSESSMENT_STALE');
      }

      const r = c.resultado;
      const row = await this.repo.create(
        {
          userId: owner,
          unitId: scope.unitId,
          anoCalendario: ano,
          mes,
          tributo,
          regime: perfilTx.regime,
          debitosCents: r.debitosCents,
          creditosCents: r.creditosCents,
          saldoCents: r.saldoCents,
          memoria: MemoriaIbsCbsSchema.parse(r.memoria) as Prisma.InputJsonValue,
          parametrosIds: c.parametros.ids,
          parametrosSha256: c.parametros.sha256,
          status: 'CONFIRMED',
          supersedesId: vivo?.id ?? null,
          confirmedById: scope.actorUserId,
          confirmedAt: new Date(),
        },
        tx,
      );
      // Item 13: ids, ano, mês, tributo, saldo — sem PII (memória "allowlist de auditoria"); a memória fica FORA.
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: IBS_CBS_ASSESSMENT_CONFIRMED,
        targetType: 'consumption_tax_assessment',
        targetId: row.id,
        payload: { assessmentId: row.id, anoCalendario: String(ano), mes: String(mes), tributo, saldoCents: row.saldoCents.toString() },
      });
      for (const sub of cair) {
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: IBS_CBS_ASSESSMENT_SUPERSEDED,
          targetType: 'consumption_tax_assessment',
          targetId: sub.id,
          payload: { assessmentId: sub.id, supersededById: row.id, anoCalendario: String(sub.anoCalendario), mes: String(sub.mes), tributo, saldoCents: sub.saldoCents.toString() },
        });
      }
      return { row, cair, reconfirmar: posteriores.map((p) => `${mm(p.mes)}/${p.anoCalendario}`) };
    });
    // Item 12 — DEPOIS do commit da confirmação, best-effort: estorna a reclassificação do que caiu e lança a da nova.
    for (const sub of cair) await this.bestEffort(sub.id, () => this.estornarViva(scope, sub));
    const final = (await this.bestEffort(row.id, () => this.provisionar(scope, row))) ?? row;
    return { assessment: toView(final), reconfirmar };
  }

  /**
   * Item 12 — reconcile: completa o que faltar (estorno da substituída, lançamento, CAS). Idempotente: estorno e
   * `postEntry` são idempotentes pela fonte e o CAS só vincula se estiver nulo. Os erros (período fechado, conta não
   * configurada) sobem ao chamador — não há confirmação a proteger.
   */
  async reconcileIbsCbsProvisao(scope: AccountingScope, id: string): Promise<IbsCbsAssessmentView> {
    this.assertManage(scope);
    return this.completarProvisao(scope, id);
  }

  /** CICLO-FISCAL item 17 — o mesmo reconcile, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama. */
  async reconcileProvisaoPeloSistema(scope: AccountingScope, id: string): Promise<IbsCbsAssessmentView> {
    return this.completarProvisao(scope, id);
  }

  private async completarProvisao(scope: AccountingScope, id: string): Promise<IbsCbsAssessmentView> {
    const row = await this.repo.findById(scope.ownerUserId, id);
    if (!row) throw new NotFoundError(`Apuração de IBS/CBS '${id}' não encontrada.`);
    if (row.status !== 'CONFIRMED') {
      await this.estornarViva(scope, row);
      return toView(row);
    }
    return toView(await this.provisionar(scope, row));
  }

  /** "Falha em qualquer passo ⇒ a confirmação fica" (molde X7 item 15). O erro vai ao log; nunca relança. */
  private async bestEffort<T>(assessmentId: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      logger.warn('IBS/CBS: reclassificação pendente (a confirmação fica; reconcile em reconcileIbsCbsProvisao)', {
        assessmentId,
        motivo: error instanceof Error ? error.message : String(error),
        error,
      });
      return null;
    }
  }

  /**
   * Item 12: (1) estorna a reclassificação viva das SUPERSEDED do mesmo (PJ, ano, mês, tributo) — nunca duas vivas;
   * (2) pendente ⇒ reaproveita o lançamento achado pela fonte (crash entre post e CAS) ou posta D receita-serviço / D receita-revenda (binding; sem binding 3.1 / 3.3) / C a recolher
   * pelas linhas RECLASSIFICACAO_* da memória (soma = Σ DEBITO_DOC_n) e, com crédito APROPRIADO (PR-3 item 16), D a recolher
   * / C a recuperar = `creditosCents` — o a recolher sai líquido — no último dia do mês; (3) CAS do `provisaoEntryId`.
   * Documentos 0 e créditos 0 ⇒ nada a lançar.
   */
  private async provisionar(scope: AccountingScope, row: ConsumptionTaxAssessment): Promise<ConsumptionTaxAssessment> {
    const owner = scope.ownerUserId;
    for (const sub of await this.repo.findSuperseded(owner, row.anoCalendario, row.mes, row.tributo)) await this.estornarViva(scope, sub);
    const memoriaRow = MemoriaIbsCbsSchema.parse(row.memoria);
    // PR-3: a reclassificação tira da receita só o débito dos DOCUMENTOS — a antecipação do pacote não muda o razão (V7).
    const documentos = memoriaRow.filter((l) => /^DEBITO_DOC_\d+$/.test(l.codigo)).reduce((a, l) => a + BigInt(l.valorCents), 0n);
    if (row.provisaoEntryId || (documentos === 0n && row.creditosCents === 0n)) return row;

    const s: AccountingScope = { ...scope, unitId: row.unitId };
    let entry = await this.postingService.findEntryBySource(s, IBS_CBS_PROVISION_SOURCE_TYPE, row.id);
    if (entry && (entry.reversedById || entry.status !== 'Posted')) {
      throw new ValidationError(`A reclassificação ${daApuracaoComLancamento(scope, row, entry)} foi estornada fora do fluxo — substitua a apuração para lançar de novo.`);
    }
    if (!entry) {
      const fp = await this.fiscalProfileRepo.findByScope(s);
      const rotulo = `${row.tributo} a recolher`;
      const recolher = await this.contaDoPerfil(s, row.tributo === 'IBS' ? fp?.ibsRecolherAccountId : fp?.cbsRecolherAccountId, rotulo);
      const valor = (codigo: string) => BigInt(memoriaRow.find((l) => l.codigo === codigo)?.valorCents ?? '0');
      const servico = valor('RECLASSIFICACAO_SERVICO');
      const revenda = valor('RECLASSIFICACAO_REVENDA');
      if (servico + revenda !== documentos) {
        throw new ValidationError(
          mesmaUnidade(scope, row)
            ? `${describeApuracao(scope, row)}: reclassificação (${servico} + ${revenda}) difere dos débitos dos documentos (${documentos}).`
            : 'outra apuração: a reclassificação difere dos débitos dos documentos.',
        );
      }
      const creditos = row.creditosCents;
      const recuperar = creditos > 0n
        ? await this.contaDoPerfil(s, row.tributo === 'IBS' ? fp?.ibsRecuperarAccountId : fp?.cbsRecuperarAccountId, `${row.tributo} a recuperar`)
        : null;
      const receita = await this.revenueAccounts.contasDeReceita(s);
      const recolherLiquido = documentos - creditos; // < 0 ⇒ saldo credor: o a recolher fica devedor
      const lines = [
        ...(servico !== 0n ? [{ accountCode: receita.servico ?? SERVICO_ACCOUNT_CODE, debitCents: Number(servico), creditCents: 0 }] : []),
        ...(revenda !== 0n ? [{ accountCode: receita.revenda ?? REVENDA_ACCOUNT_CODE, debitCents: Number(revenda), creditCents: 0 }] : []),
        ...(recolherLiquido > 0n ? [{ accountCode: recolher, debitCents: 0, creditCents: Number(recolherLiquido) }] : []),
        ...(recolherLiquido < 0n ? [{ accountCode: recolher, debitCents: Number(-recolherLiquido), creditCents: 0 }] : []),
        ...(recuperar ? [{ accountCode: recuperar, debitCents: 0, creditCents: Number(creditos) }] : []),
      ];
      entry = await this.postingService.postEntry(s, {
        unitId: s.unitId,
        date: fimDoMes(row.anoCalendario, row.mes),
        description: `${row.tributo} ${mm(row.mes)}/${row.anoCalendario}: receita → ${rotulo} (apuração ${row.id})`,
        sourceType: IBS_CBS_PROVISION_SOURCE_TYPE,
        automaticWriter: true,
        sourceId: row.id,
        lines,
      });
    }
    await this.repo.setProvisaoEntryId(owner, row.id, entry.id); // false ⇒ outra chamada já vinculou; a releitura mostra
    return (await this.repo.findById(owner, row.id)) ?? row;
  }

  /** Estorna a reclassificação da linha (achada pela fonte), se viva. Já estornada ou inexistente ⇒ nada. */
  private async estornarViva(scope: AccountingScope, row: ConsumptionTaxAssessment): Promise<void> {
    const s: AccountingScope = { ...scope, unitId: row.unitId };
    const entry = await this.postingService.findEntryBySource(s, IBS_CBS_PROVISION_SOURCE_TYPE, row.id);
    if (!entry || entry.reversedById || entry.status !== 'Posted') return;
    await this.postingService.reverseEntry(s, {
      unitId: s.unitId,
      lancamentoId: entry.id,
      reversalPostingDate: fimDoMes(row.anoCalendario, row.mes),
      reason: `apuração ${row.id} substituída`,
      automaticWriter: true,
    });
  }

  /** F-TA-7 (a): conta ausente ⇒ erro com o motivo (a confirmação fica pendente; o reconcile o devolve). */
  private async contaDoPerfil(scope: AccountingScope, id: string | null | undefined, rotulo: string): Promise<string> {
    if (!id) throw new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade (F-TA-7).`, null, 'PROVISION_ACCOUNT_INVALID');
    const account = await this.accountRepo.findById(scope, id);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${rotulo} não encontrada na unidade da apuração.`, null, 'PROVISION_ACCOUNT_INVALID');
    return account.code;
  }

  /** Lê perfil da PJ, documentos e vendas do mês e chama a função pura. Recusas do item 10 (400). */
  private async calcular(scope: AccountingScope, input: IbsCbsAssessmentPreviewInput, opts: { taxaProvisoria?: boolean } = {}): Promise<Calculo> {
    const { anoCalendario: ano, mes, tributo } = input;
    await this.assertCompetenciaApuravel(`${ano}-${mm(mes)}`);
    const perfil = await this.companyProfileRepo.findByYear(scope, ano);
    if (!perfil) throw new ValidationError(`perfil fiscal da empresa de ${ano} ausente — cadastre-o antes de apurar IBS/CBS.`, null, 'COMPANY_PROFILE_MISSING');
    assertRegime(perfil.regime);

    const de = `${ano}-${mm(mes)}-01`;
    const ate = fimDoMes(ano, mes);
    // Dono 22/10: a prévia também lê a taxa PROVISÓRIA da CBS; a confirmação não (a fotografia nem a carrega).
    const linhasLegais = await this.legalParams.fotografia(opts.taxaProvisoria ? ['IBS_CBS', 'IBS_CBS_PROVISORIA'] : ['IBS_CBS']);
    // Achado 5 do #861: o vencimento é lido na hora pelo resumo, não entra no cálculo — fora do parametrosSha256.
    const parametros = parametrosUsados(linhasLegais.filter((l) => !(l.tabela === 'IBS_CBS' && l.discriminador === 'VENCIMENTO')), de, ate);
    const tabela = tabelaIbsCbsDe(linhasLegais);

    // X11 PR-3 (dono 07/11, "Apuração"): a nota em análise fiscal do cancelamento entra — só o e105104 a cancela.
    const docs = await this.fiscalDocumentRepo.findForIbsCbs(scope, de, ate, NOTA_VALIDA_STATUSES);
    const documentos: IbsCbsDocumento[] = docs.map((d) => ({
      fiscalDocumentId: d.id,
      dataEmissaoLocal: d.dCompet, // dia escrito (= sale.date), não ISO UTC
      natureza: d.kind === 'NFE' ? 'MERCADORIA' : 'SERVICO', // item 12: NFS-e = serviço, NF-e = mercadoria
      status: statusDeAutorizacao(d) as IbsCbsDocumento['status'], // CANCEL_ANALYSIS → o status de antes da análise
      ibsCents: d.vIbsCents,
      cbsCents: d.vCbsCents,
      baseCents: null, // o documento não persiste a base de IBS/CBS (nem o ADN a devolve) — CONFERENCIA_SEM_BASE (dono 21/10)
      cClassTrib: null,
    }));
    // Item 7 (dono 21/10): venda liquidada no mês (`sale.settled` não estornado) sem documento autorizado vivo em NENHUM mês.
    const liquidadas = await this.journalEntryRepo.findSourceIdsInWindow(scope, 'sale.settled', LEDGER_STATUSES, monthBounds(ano, mes));
    const comDocumento = new Set(await this.fiscalDocumentRepo.saleIdsWithAuthorizedDocument(scope, liquidadas));
    const vendasSemDocumento = liquidadas.filter((s) => !comDocumento.has(s));

    // PR-3 (item 16): créditos das notas até o fim do mês; (itens 17–18) antecipação e acerto do pacote — 400 nomeado se
    // houver pacote e faltar a alíquota (F-IBS-11 a; CBS 2027 DRAFT).
    const creditos = await this.payableRepo.findIbsCbsCredits(scope, ate);
    const pacote = await this.pacoteRepo.dadosDoMes(scope, de, ate);
    const antecipacao = antecipacaoIbsCbsMes({ ano, mes, tributo, tabela, ...pacote, ...(opts.taxaProvisoria ? { tabelaProvisoria: tabelaProvisoriaCbsDe(linhasLegais) } : {}) });
    const splits = await this.splitRepo.findIbsCbsSplits(scope, `${ano}-${mm(mes)}`, tributo);
    const resultado = apurarIbsCbsMes({ ano, mes, tributo, tabela, documentos, vendasSemDocumento, creditos, antecipacao, splits });
    return { perfil, resultado, parametros, provisoria: antecipacao.provisoria };
  }

  /**
   * F-IBS-7 (b): nada é apurado antes do início da apuração — Onda 3.2: o marco é a linha `OBRIGACAO_REGIME/IBS_CBS_APURACAO`
   * (`inicioApuracaoIbsCbs`), não `2027` em código/DTO. Sem linha ⇒ 400 `PARAMETRO_LEGAL_AUSENTE` (fail-closed).
   */
  private async assertCompetenciaApuravel(competencia: string): Promise<void> {
    const linhas = await this.legalParams.fotografia(['OBRIGACAO_REGIME']);
    if (antesDoInicioDaApuracaoIbsCbs(linhas, competencia)) throw new ValidationError(IBS_CBS_ANTES_DE_2027, null, 'IBS_CBS_ANTES_DE_2027');
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler a apuração de IBS/CBS.');
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para confirmar a apuração de IBS/CBS.');
  }
}

const mm = (m: number): string => String(m).padStart(2, '0');

function assertRegime(regime: string): void {
  if (regime === 'SIMPLES' || regime === 'MEI') throw new ValidationError(IBS_CBS_SIMPLES_MEI, null, 'IBS_CBS_SIMPLES_MEI');
}

function toPreview(input: IbsCbsAssessmentPreviewInput, r: ResultadoIbsCbs, provisoria: boolean): IbsCbsPreviewView {
  return {
    status: provisoria ? 'CALCULATED_PROVISIONAL' : 'CALCULATED',
    warnings: provisoria ? [{ code: CBS_RATE_PENDING_SENATE_RES, message: CBS_RATE_PENDING_MESSAGE }] : [],
    anoCalendario: input.anoCalendario,
    mes: input.mes,
    tributo: r.tributo,
    debitosCents: r.debitosCents.toString(),
    creditosCents: r.creditosCents.toString(),
    saldoCents: r.saldoCents.toString(),
    documentosSemGrupo: r.documentosSemGrupo,
    memoria: r.memoria,
  };
}

export function toView(row: ConsumptionTaxAssessment): IbsCbsAssessmentView {
  return {
    id: row.id,
    unitId: row.unitId,
    anoCalendario: row.anoCalendario,
    mes: row.mes,
    tributo: row.tributo,
    regime: row.regime,
    debitosCents: row.debitosCents.toString(),
    creditosCents: row.creditosCents.toString(),
    saldoCents: row.saldoCents.toString(),
    memoria: MemoriaIbsCbsSchema.parse(row.memoria),
    status: row.status,
    supersedesId: row.supersedesId,
    provisaoEntryId: row.provisaoEntryId,
    parametrosSha256: row.parametrosSha256,
    avisoParametroLegal: row.avisoParametroLegal,
    confirmedAt: row.confirmedAt.toISOString(),
  };
}
