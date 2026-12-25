import { createHash } from 'crypto';
import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import { AccountingPeriodNotOpenError, AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { ComplianceCycleRunResult, TaxObligationListQuery, TaxObligationMark, TaxObligationView } from '../dtos/ComplianceCycleDto';
import { ComplianceCycleRunResultSchema, TaxObligationViewSchema } from '../dtos/ComplianceCycleDto';
import { assertCatalogued, autoConfirmBlock, autoConfirmReach, canProvisionEstimate, dueStatusOf, hasMovement, isFinal, OCCURRENCE_TRANSITIONS, type AutoConfirmBlock, type AutoConfirmFacts, type ExpectedOccurrence, type OccurrenceState, type Prerequisite } from '../models/complianceCycle';
import { scopeDay, scopeToday } from '../../platform/public/dates';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { ObligationCalendarPort } from '../ports/ObligationCalendarPort';
import type { UnitRowPort } from '../ports/OriginPorts';
import type { ConfirmedAssessment, ObligationConfirmationPort, ObligationDeclarationPort, ObligationFilePort, ObligationHandlerPort, ObligationRecordPort, PreviewOutcome } from '../ports/ObligationHandlerPort';
import type { IComplianceFactRepository } from '../repositories/IComplianceFactRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IReconcilePendingRepository } from '../repositories/IReconcilePendingRepository';
import type { ITaxObligationOccurrenceRepository, OccurrenceTransitionData } from '../repositories/ITaxObligationOccurrenceRepository';
import type { AuditService } from '../../platform/public/audit';
import { ComplianceCycleFiles } from './ComplianceCycleFiles';
import { ATOR_PLATAFORMA } from './TaxAssessmentRecalcService';

export interface ComplianceCycleSummary {
  companies: number;
  /** PJs em que alguma parte da passada falhou; o resto dela seguiu. */
  failures: number;
  /** Ocorrências criadas, retiradas ou com o prazo mudado. */
  materialized: number;
  /** Prévias gravadas. */
  previews: number;
  /** Ocorrências que ficaram à espera de um pré-requisito ou da pessoa. */
  awaiting: number;
  /** Ocorrências reavaliadas sem nada para gravar. */
  unchanged: number;
  /** Ocorrências concluídas porque o registro próprio apareceu. */
  completed: number;
  /** Apurações que a rotina confirmou, ou refez. */
  confirmed: number;
  /** Arquivos que a rotina gerou. */
  files: number;
}

interface Deps {
  repo: ITaxObligationOccurrenceRepository;
  companyProfiles: Pick<ICompanyFiscalProfileRepository, 'findOwnerIdsByYear' | 'findByYear'>;
  units: Pick<IFiscalProfileRepository, 'findManyByOwner'>;
  /** O perfil fiscal sobrevive à unidade apagada: quem diz se ela existe é o cadastro. */
  unitRows: Pick<UnitRowPort, 'findUnitRowState'>;
  pendings: Pick<IReconcilePendingRepository, 'countOpenSince'>;
  facts: IComplianceFactRepository;
  calendar: ObligationCalendarPort;
  handlers: readonly ObligationHandlerPort[];
  /** Quem só sabe do registro próprio, sem prévia. */
  records: readonly ObligationRecordPort[];
  /** PR-3 — quem gera arquivo (itens 19 a 21) e as declarações feitas no portal (item 22). */
  files: readonly ObligationFilePort[];
  declarations: readonly ObligationDeclarationPort[];
  audit: Pick<AuditService, 'append'>;
  policy: Pick<IAccountingPolicy, 'canReadTaxAssessment' | 'canManageTaxAssessment'>;
}

/** O ano da PJ como esta passada o leu, com a política de confirmação do perfil dele. */
interface FiscalYear {
  fiscalYear: number;
  rows: TaxObligationOccurrence[];
  hasProfile: boolean;
  /** AAAA-MM em que a empresa passou a usar o sistema; `null` = o ano inteiro. */
  trackingSince: string | null;
  /** Tudo que a lei espera no ano, com o que veio antes de `trackingSince`; `null` = o calendário não se pronunciou. */
  expected: readonly ExpectedOccurrence[] | null;
  /** Obrigações cujo prazo não saiu nesta passada: as linhas que elas já têm ficam como estão. */
  unresolved: ReadonlySet<string>;
  /** Já passou o último prazo e nada novo apareceu: a rotina não mexe nele, mas a ordem entre períodos ainda o enxerga. */
  idle: boolean;
  /** Ano vencido reaberto por fato novo: ao fim da passada se carimba que foi olhado. */
  woken?: boolean;
  /** Família → dia em que foi ligada; quem não está aqui não se confirma sozinha. */
  enabledSince: Readonly<Record<string, string>>;
  cutoffOf: (period: string) => string;
}

/** As obrigações que se confirmam de uma vez num período. */
interface PeriodGroup {
  year: FiscalYear;
  period: string;
  rows: TaxObligationOccurrence[];
  /** Quem ainda deve a confirmação deste período; `null` = ninguém, `undefined` = ainda não se olhou. */
  owedBy?: 'ROUTINE' | 'PERSON' | null;
}

/** O que acompanha um grupo durante a passada. `chain` = os grupos da mesma cadeia, na ordem em que se confirmam. */
interface GroupRun {
  handler: ObligationHandlerPort;
  port: ObligationConfirmationPort;
  ownerUserId: string;
  today: string;
  group: PeriodGroup;
  chain: readonly PeriodGroup[];
  /** O que uma pessoa marcou como pago ou entregue, de qualquer família: conta como entrega. */
  marked: readonly TaxObligationOccurrence[];
  /** Quantas obrigações o grupo tem quando está completo. */
  size: number;
  unitId: string | null;
  summary: ComplianceCycleSummary;
  /** A ocorrência que uma pessoa mandou reprocessar: a prévia das irmãs não se grava. */
  only?: string;
}

/** A conferência da apuração viva. `outdated` = ela, recalculada, dá outro valor; ausente = não deu para saber. */
interface Review {
  notice: string | null;
  redo: boolean;
  outdated?: boolean;
}

/** `notice` = o que a pessoa lê se a provisão não saiu; `failure` = o erro que o serviço dono não previu. */
interface ProvisionAttempt {
  notice: string | null;
  failure: unknown;
}

type Outcome = Omit<PreviewOutcome, 'preview'> & { preview: PreviewOutcome['preview'] | null };

/** O dia da plataforma, o mesmo de todo escopo contábil. */
const PLATFORM_CLOCK: Pick<AccountingScope, 'timeZone'> = resolveAccountingScopeInternal({ userId: 'PLATFORM' }, 'compliance-cycle');
/** Os estados que a rotina reavalia pela prévia. A confirmada (`sourceId`) ela confere pela apuração. */
const REEVALUATED: readonly string[] = ['EXPECTED', 'AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'AWAITING_HUMAN'];
/** Os estados de que a rotina confirma. Lista do que pode: estado novo fica de fora até alguém o pôr aqui. */
const CONFIRMABLE: readonly string[] = ['EXPECTED', 'AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'CONFIRMED'];
/** A que uma pessoa marcou como paga ou entregue (a concluída pelo registro próprio não tem `markedById`). */
const isMarked = (row: TaxObligationOccurrence): boolean => row.state === 'COMPLETED' && row.markedById !== null;
const PROVISION_NEEDS_OPEN_PERIOD = 'Reabra o período para lançar a provisão.';
const NOTHING_TO_PROVISION: ProvisionAttempt = { notice: null, failure: null };
const reevaluated = (row: TaxObligationOccurrence): boolean => row.sourceId === null && REEVALUATED.includes(row.state);

/**
 * BE-INCR-CICLO-FISCAL PR-1 (nó CICLO-FISCAL, BRIEF itens 6, 7, 9 e 11) — materializa o calendário de obrigações de cada PJ
 * e deixa pronta a prévia do que já pode ser apurado. O serviço só ordena chamadas: o que se espera e quando vence é da
 * `ObligationCalendarPort`; o cálculo é do serviço dono, atrás do `ObligationHandlerPort`. Não é motor de domínio
 * (ADR-DOMAIN-MOTOR-rejected §3): lista de tratadores e ordem são fixas no código.
 *
 * atomicUntil: a ocorrência acompanha a apuração, nunca o contrário; nenhum `postEntry` aqui, só pelos serviços donos.
 *   commit 1 — razão: é do serviço dono (`ObligationConfirmationPort.confirm`/`reconfirm`, `provisionEstimate`), com o
 *              cabeçalho dele;
 *   commit 2 — a ocorrência passa a `CONFIRMED` e aponta para a apuração, com controle de versão;
 *   reconcile — a passada seguinte: acha a apuração viva e a adota sem confirmar de novo, e completa a provisão que faltou;
 *   fora da tx — a prévia e a elegibilidade (`autoConfirmBlock`); o serviço dono confere o valor dentro da tx dele.
 */
export class ComplianceCycleService {
  /** As empresas com uma passada em curso neste processo. Entre réplicas, quem segura a escrita dupla é a versão da ocorrência. */
  private readonly running = new Set<string>();

  constructor(private readonly deps: Deps) {}

  async process(today = scopeToday(PLATFORM_CLOCK)): Promise<ComplianceCycleSummary> {
    const summary = emptySummary();
    const year = Number(today.slice(0, 4));
    // Os anos de antes do anterior só voltam por fato novo (`openYear`), e seguem valendo para a ordem entre períodos.
    const older = await this.deps.repo.findTrackedYears(year - this.deps.calendar.reviewableYears, year - 2);
    for (const ownerUserId of await this.companies([year - 1, year], older.keys())) {
      // Uma pessoa está atualizando esta empresa agora: a passada seguinte a pega.
      if (await this.processCompany(ownerUserId, [...(older.get(ownerUserId) ?? []), year - 1, year], today, summary)) summary.companies += 1;
    }
    return summary;
  }

  /** Nó AGENDA-FISCAL, PR-1 — a passada só da empresa do escopo, agora, pelo mesmo caminho e com os mesmos filtros da rotina. */
  async processNow(scope: AccountingScope): Promise<ComplianceCycleRunResult> {
    this.assertManage(scope);
    const { ownerUserId } = scope;
    const today = scopeToday(scope);
    const year = Number(today.slice(0, 4));
    const older = await this.deps.repo.findTrackedYears(year - this.deps.calendar.reviewableYears, year - 2, ownerUserId);
    const summary = emptySummary();
    if (!(await this.processCompany(ownerUserId, [...(older.get(ownerUserId) ?? []), year - 1, year], today, summary))) {
      throw new ConflictError('O calendário desta empresa já está sendo atualizado. Aguarde um momento e tente de novo.', 'TAX_OBLIGATION_RUN_IN_PROGRESS');
    }
    const { companies: _companies, ...result } = summary; // é sempre uma: a do escopo
    return ComplianceCycleRunResultSchema.parse(result);
  }

  /** A passada de uma empresa. `false` = já há outra em curso para ela, e nada foi feito. */
  private async processCompany(ownerUserId: string, fiscalYears: readonly number[], today: string, summary: ComplianceCycleSummary): Promise<boolean> {
    if (this.running.has(ownerUserId)) return false;
    this.running.add(ownerUserId);
    try {
      const lookedAt = new Date(); // antes de ler: fato gravado durante a passada é visto na seguinte
      const years: FiscalYear[] = [];
      let ok = true;
      for (const fiscalYear of fiscalYears) {
        ok = (await this.attempt({ ownerUserId, fiscalYear }, async () => void years.push(await this.openYear(ownerUserId, fiscalYear, today, summary)))) && ok;
      }
      if (years.some((y) => y.unresolved.size > 0)) ok = false;
      for (const handler of this.deps.handlers) {
        ok = (await this.undoEstimates(handler, ownerUserId, years)) && ok;
        ok = (await this.runFamily(handler, ownerUserId, years, today, summary)) && ok;
      }
      for (const port of this.deps.records) ok = (await this.runRecords(port, ownerUserId, years, today, summary)) && ok;
      const open = years.filter((y) => !y.idle);
      ok = (await this.files.run(ownerUserId, open.flatMap((y) => y.rows), new Set(open.filter((y) => y.hasProfile).map((y) => y.fiscalYear)), today, summary)) && ok;
      // Só o que deu certo se carimba: com falha, a passada seguinte tenta de novo.
      if (ok) for (const y of open.filter((o) => o.woken)) ok = (await this.attempt({ ownerUserId, fiscalYear: y.fiscalYear }, () => this.deps.repo.stampLooked(ownerUserId, y.fiscalYear, lookedAt))) && ok;
      if (!ok) summary.failures += 1;
      return true;
    } finally {
      this.running.delete(ownerUserId);
    }
  }

  /** PR-3 — os arquivos e as declarações do ciclo, com a escrita de estado e o escopo daqui. */
  private get files(): ComplianceCycleFiles<ComplianceCycleSummary> {
    return new ComplianceCycleFiles({
      ...this.deps,
      derive: (port, ownerUserId, row, summary) => this.deriveFromRecord(port, ownerUserId, row, summary),
      move: (...args) => this.move(...args),
      // O arquivo não tem apuração própria: serve a última unidade confirmada de qualquer família.
      unitFor: (ownerUserId, fiscalYear) => this.unitFor({ lastConfirmedUnit: (o, y) => this.lastUnitOfAnyFamily(o, y) }, ownerUserId, fiscalYear),
      scopeFor: platformScope,
      attempt: (context, step) => this.attempt(context, step),
    });
  }

  private async lastUnitOfAnyFamily(ownerUserId: string, fiscalYear: number): Promise<string | null> {
    for (const handler of this.deps.handlers) {
      const unitId = await handler.lastConfirmedUnit(ownerUserId, fiscalYear);
      if (unitId && (await this.isLiveUnit(ownerUserId, unitId))) return unitId;
    }
    return null;
  }

  /** Item 11 — o calendário da PJ no ano; a situação do prazo é derivada aqui e nunca gravada. */
  async list(scope: AccountingScope, { year, state, until }: TaxObligationListQuery): Promise<TaxObligationView[]> {
    if (!this.deps.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Sem permissão para ler as obrigações da empresa.');
    return this.views(scope, await this.deps.repo.findByYear(scope.ownerUserId, year, { state, until }));
  }

  /** Item 13 — só esta ocorrência, agora, pelo mesmo caminho da rotina (com os mesmos filtros: o que ela não faz, aqui também não). */
  async processOne(scope: AccountingScope, id: string): Promise<TaxObligationView> {
    this.assertManage(scope);
    const row = await this.find(scope, id);
    const today = scopeToday(scope);
    const handler = this.deps.handlers.find((h) => h.obligations.includes(row.obligation));
    const records = this.deps.records.find((r) => r.obligations.includes(row.obligation));
    const { ownerUserId } = scope;
    if (records && this.isDue(row, today)) await this.deriveFromRecord(records, ownerUserId, row, emptySummary());
    if (handler && this.isDue(row, today, handler)) {
      const years: FiscalYear[] = [];
      for (const fiscalYear of await this.yearsAround(row, today)) years.push(await this.readYear(ownerUserId, fiscalYear));
      await this.runFamily(handler, ownerUserId, years, today, emptySummary(), row);
    }
    const hasProfile = (await this.deps.companyProfiles.findByYear({ ownerUserId }, row.fiscalYear)) !== null;
    await this.files.run(ownerUserId, [row], new Set(hasProfile ? [row.fiscalYear] : []), today, emptySummary(), true);
    return (await this.views(scope, [await this.find(scope, id)]))[0];
  }

  /**
   * Item 14 — a pessoa diz o que cumpriu fora do sistema. Vale de qualquer estado não final; a obrigação com registro
   * próprio recusa, salvo quando a porta aceita a marcação. A marcação e a auditoria dela vão na mesma transação.
   */
  async mark(scope: AccountingScope, id: string, { state: to, kind, receipt, reason }: TaxObligationMark): Promise<TaxObligationView> {
    this.assertManage(scope);
    const marked = await this.deps.repo.runTransaction(async (tx) => {
      const row = await this.find(scope, id, tx);
      if ([...this.deps.handlers, ...this.deps.records, ...this.deps.files].some((p) => p.ownRecordState && !p.acceptsMark && p.obligations.includes(row.obligation))) {
        throw new ValidationError('Esta obrigação é concluída pelo registro dela no sistema (DAS registrado), não à mão.', null, 'TAX_OBLIGATION_HAS_OWN_RECORD');
      }
      if (to === 'COMPLETED' && this.deps.calendar.periodBounds(row.period).end >= scopeToday(scope)) {
        throw new ValidationError('O período desta obrigação ainda não acabou: ela só pode ser marcada como entregue ou paga depois dele. Se não é devida, dispense com o motivo.', null, 'TAX_OBLIGATION_PERIOD_OPEN');
      }
      const notice = kind === 'WAIVED' ? null : `${kind === 'FILED' ? 'Entregue' : 'Pago'}${receipt ? ` — recibo ${receipt.replace(/\s+/g, ' ')}` : ''}.`;
      const updated = await this.move(scope.ownerUserId, row, to, { prerequisites: [], notice, markedById: scope.actorUserId }, tx, reason);
      await this.deps.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'fiscal.tax_obligation.marked',
        targetType: 'tax_obligation_occurrence',
        targetId: row.id,
        payload: { occurrenceId: row.id, obligation: row.obligation, period: row.period, from: row.state, to, receipt: receipt ?? '' },
      });
      return updated;
    });
    return (await this.views(scope, [marked]))[0];
  }

  /**
   * Desfaz a marcação de uma pessoa (dono, 23/12/2026). A obrigação volta a `EXPECTED`, sem o que a marcação trouxe, e a
   * rotina refaz o resto na passada seguinte. O que o registro próprio concluiu só muda pelo registro.
   */
  async unmark(scope: AccountingScope, id: string): Promise<TaxObligationView> {
    this.assertManage(scope);
    const reopened = await this.deps.repo.runTransaction(async (tx) => {
      const row = await this.find(scope, id, tx);
      const from = row.state as OccurrenceState;
      if (!row.markedById || !isFinal(from)) throw new ConflictError('Não há marcação para desfazer nesta obrigação.', 'TAX_OBLIGATION_NOT_MARKED');
      const updated = await this.deps.repo.transition(
        scope.ownerUserId,
        row.id,
        { from, to: 'EXPECTED', version: row.version },
        { markedById: null, notice: null, sourceType: null, sourceId: null, lastRunAt: null },
        tx,
      );
      await this.deps.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'fiscal.tax_obligation.unmarked',
        targetType: 'tax_obligation_occurrence',
        targetId: row.id,
        payload: { occurrenceId: row.id, obligation: row.obligation, period: row.period, from, to: updated.state },
      });
      return updated;
    });
    return (await this.views(scope, [reopened]))[0];
  }

  /**
   * Item 15 — guarda o que a pessoa informa para a ocorrência (deduções, retenções, estimativas pagas, modo mensal); quem
   * confere é o tratador do país. Vale para a família inteira no período, porque a apuração dela é uma só (o IRPJ e a CSLL se
   * confirmam juntos). A que uma pessoa marcou também a guarda, sem mudar em mais nada: desfeita a marcação, ela volta ao
   * cálculo com a mesma entrada da irmã. A prévia é refeita com ela na passada seguinte, ou no reprocessamento.
   */
  async setInput(scope: AccountingScope, id: string, raw: unknown): Promise<TaxObligationView> {
    this.assertManage(scope);
    const row = await this.find(scope, id);
    if (!reevaluated(row)) throw new ConflictError('Esta obrigação já não é recalculada: a entrada não mudaria nada.', 'TAX_OBLIGATION_INPUT_CLOSED');
    const handler = this.deps.handlers.find((h) => h.obligations.includes(row.obligation));
    if (!handler?.parseInput) throw new ValidationError('Esta obrigação não aceita entrada.', null, 'TAX_OBLIGATION_INPUT_NOT_ACCEPTED');
    const informedInput = handler.parseInput(raw, row);
    const family = (await this.deps.repo.findByYear(scope.ownerUserId, row.fiscalYear)).filter((r) => handler.obligations.includes(r.obligation) && r.period === row.period && (reevaluated(r) || r.markedById !== null));
    await this.deps.repo.runTransaction(async (tx) => {
      for (const sibling of family) await this.deps.repo.refresh(scope.ownerUserId, sibling, { informedInput, lastRunAt: null }, tx);
      // A trilha diz quais campos vieram e o hash do conteúdo; os valores ficam na ocorrência.
      await this.deps.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'fiscal.tax_obligation.input_informed',
        targetType: 'tax_obligation_occurrence',
        targetId: row.id,
        payload: { occurrenceId: row.id, obligation: row.obligation, period: row.period, fields: Object.keys(informedInput).sort().join(','), inputSha256: createHash('sha256').update(JSON.stringify(informedInput)).digest('hex') },
      });
    });
    return (await this.views(scope, [await this.find(scope, id)]))[0];
  }

  /**
   * `true` = o registro próprio existe e a ocorrência está concluída. `settle` = acerta a provisão por ele antes e devolve o que
   * faltou, que fica no aviso até completar; a já concluída só volta aqui por isso. A provisão nunca segura a conclusão.
   */
  private async deriveFromRecord(port: ObligationRecordPort, ownerUserId: string, row: TaxObligationOccurrence, summary: ComplianceCycleSummary, settle?: () => Promise<ProvisionAttempt>): Promise<boolean> {
    const found = await port.ownRecordState?.(ownerUserId, row);
    if (!found) return false;
    const { provisionPending, ...record } = found;
    const done = row.state === 'COMPLETED';
    const { notice, failure } = settle && (!done || provisionPending || row.notice !== null) ? await settle() : NOTHING_TO_PROVISION;
    if (done && notice === row.notice && record.sourceId === row.sourceId) {
      if (failure) throw failure;
      summary.unchanged += 1;
      return true;
    }
    const data: OccurrenceTransitionData = { ...record, prerequisites: [], notice, lastRunAt: new Date() };
    if (done) await this.deps.repo.refresh(ownerUserId, row, data);
    else await this.deps.repo.runTransaction((tx) => this.move(ownerUserId, row, 'COMPLETED', data, tx));
    if (!done) summary.completed += 1;
    if (failure) throw failure;
    return true;
  }

  /** Leva a linha a `to`; o que a tabela não permite direto passa pelo estado do meio, na mesma transação. */
  private async move(ownerUserId: string, row: TaxObligationOccurrence, to: OccurrenceState, data: OccurrenceTransitionData, tx: Prisma.TransactionClient, reason?: string): Promise<TaxObligationOccurrence> {
    const from = row.state as OccurrenceState;
    const via = isFinal(from) || OCCURRENCE_TRANSITIONS[from].includes(to) ? undefined : OCCURRENCE_TRANSITIONS[from].find((state) => OCCURRENCE_TRANSITIONS[state].includes(to));
    const step = via ? await this.deps.repo.transition(ownerUserId, row.id, { from, to: via, version: row.version }, {}, tx) : row;
    return this.deps.repo.transition(ownerUserId, row.id, { from: step.state as OccurrenceState, to, version: step.version, reason }, data, tx);
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.deps.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Sem permissão para alterar as obrigações da empresa.');
  }

  /** Linha de outra PJ, apagada ou inexistente dá o mesmo 404. */
  private async find(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence> {
    const row = await this.deps.repo.findById(scope.ownerUserId, id, tx);
    if (!row) throw new NotFoundError('Obrigação não encontrada.');
    return row;
  }

  private async views(scope: AccountingScope, rows: readonly TaxObligationOccurrence[]): Promise<TaxObligationView[]> {
    const today = scopeToday(scope);
    const businessDaysTo = await this.deps.calendar.businessDayCounter(scope.ownerUserId, today);
    return rows.map((row) => toView(row, today, businessDaysTo(row.dueDate)));
  }

  /**
   * A rotina só olha a ocorrência cujo período já acabou: a que ainda é dela, a confirmada e a marcada (com quem confirme) e a
   * concluída pelo registro próprio cuja provisão ela completa.
   */
  private isDue(row: TaxObligationOccurrence, today: string, handler?: ObligationHandlerPort): boolean {
    const followed = (!!handler?.confirmation && (row.state === 'CONFIRMED' || isMarked(row))) || (!!handler?.settleProvision && row.state === 'COMPLETED' && !isMarked(row));
    return (reevaluated(row) || followed) && this.deps.calendar.periodBounds(row.period).end < today;
  }

  /** O que a rotina faz com uma ocorrência — o mesmo que o reprocessamento pedido por uma pessoa. */
  private async run(handler: ObligationHandlerPort, ownerUserId: string, unitId: string | null, row: TaxObligationOccurrence, year: FiscalYear, today: string, summary: ComplianceCycleSummary): Promise<void> {
    const reach = { today, enabledSince: year.enabledSince[handler.family] ?? null, cutoffDay: year.cutoffOf(row.period) };
    // Item 17b: a provisão desta obrigação só é da rotina com a família ligada, e no alcance dela.
    const scope = unitId && !autoConfirmReach({ ...reach, confirmedByPersonOn: null, confirmedByRoutine: false }) ? platformScope(ownerUserId, unitId) : null;
    if (row.state === 'COMPLETED' && !scope) return;
    const settle = scope && handler.settleProvision ? () => this.tryProvision(PROVISION_NEEDS_OPEN_PERIOD, () => handler.settleProvision!(scope, row)) : undefined;
    if ((await this.deriveFromRecord(handler, ownerUserId, row, summary, settle)) || row.state === 'COMPLETED') return;
    const outcome = await this.evaluate(handler, ownerUserId, unitId, row, year.hasProfile);
    const { preview } = outcome;
    const facts = { ...reach, prerequisites: outcome.prerequisites.map((p) => p.detail), blockingNotices: (preview?.notices ?? []).filter((n) => n.blocking).map((n) => n.detail) };
    const estimates = scope && preview && handler.provisionEstimate && canProvisionEstimate(facts);
    const { notice, failure } = estimates
      ? await this.tryProvision('Sem provisão estimada: o período está fechado.', () => handler.provisionEstimate!(scope, row, preview))
      : NOTHING_TO_PROVISION;
    await this.settle(ownerUserId, row, unitId, notice ? { ...outcome, humanStep: [outcome.humanStep, notice].filter(Boolean).join(' ') } : outcome, summary);
    if (failure) throw failure;
  }

  /** As famílias que a política de confirmação automática pode listar: as que a rotina calcula. */
  families(): readonly string[] {
    return this.deps.handlers.map((h) => h.family);
  }

  private async companies(years: number[], withOlderYears: Iterable<string>): Promise<string[]> {
    const found = await Promise.all(years.flatMap((y) => [this.deps.companyProfiles.findOwnerIdsByYear(y), this.deps.repo.findOwnerIdsWithOpen(y)]));
    return [...new Set([...found.flat(), ...withOlderYears])].sort();
  }

  /** Os anos que a rotina enxerga e os vizinhos da ocorrência: o que veio antes segura a ordem, o de depois cai se ela for refeita. */
  private async yearsAround({ userId, fiscalYear }: TaxObligationOccurrence, today: string): Promise<number[]> {
    const year = Number(today.slice(0, 4));
    const tracked = (await this.deps.repo.findTrackedYears(year - this.deps.calendar.reviewableYears, year, userId)).get(userId) ?? [];
    return [...new Set([...tracked, fiscalYear - 1, fiscalYear, fiscalYear + 1])].sort((a, b) => a - b);
  }

  /** Item 6 — materializa o ano e o lê. */
  private async openYear(ownerUserId: string, fiscalYear: number, today: string, summary: ComplianceCycleSummary): Promise<FiscalYear> {
    const calendar = await this.deps.calendar.expectedOccurrences(ownerUserId, fiscalYear);
    for (const { obligation, error } of calendar?.failures ?? []) this.failed({ ownerUserId, fiscalYear, obligation }, error);
    const unresolved = new Set(calendar?.failures.map((f) => f.obligation));
    const year = { ...(await this.readYear(ownerUserId, fiscalYear)), expected: calendar?.occurrences ?? null, unresolved };
    // Dono, 23/12/2026: o que acabou antes do mês de adoção foi cumprido fora do sistema; sai do calendário sem se dizer pago.
    const since = year.trackingSince;
    const expected = since ? (year.expected?.filter((o) => this.deps.calendar.periodBounds(o.period).end >= since) ?? null) : year.expected;
    // Vencido o último prazo, um ano que já passou só volta se uma pessoa gravou um fato dele depois da última olhada.
    const due = expected ? [...expected, ...year.rows.filter((r) => unresolved.has(r.obligation))] : year.rows;
    const over = fiscalYear < Number(today.slice(0, 4)) && due.every((o) => o.dueDate < today);
    if (over && !(await this.hasNewFacts(ownerUserId, fiscalYear, year.rows))) return { ...year, idle: true };
    const changes = expected ? await this.materialize(ownerUserId, fiscalYear, expected, unresolved, year.rows) : 0;
    summary.materialized += changes;
    return { ...year, woken: over, rows: changes > 0 ? await this.deps.repo.findByYear(ownerUserId, fiscalYear) : year.rows };
  }

  /**
   * A linha que a rotina ainda não olhou (nova, com entrada informada ou com a marcação desfeita) já é fato novo. Fora ela, vale
   * a olhada mais antiga entre as linhas do ano: o reprocessamento de uma só não esconde o fato das outras.
   */
  private async hasNewFacts(ownerUserId: string, fiscalYear: number, rows: readonly TaxObligationOccurrence[]): Promise<boolean> {
    if (rows.length === 0) return false;
    if (rows.some((r) => r.lastRunAt === null)) return true;
    const since = Math.min(...rows.map((r) => r.lastRunAt!.getTime()));
    return this.deps.facts.hasFactsSince(ownerUserId, fiscalYear, new Date(since), ATOR_PLATAFORMA);
  }

  private async readYear(ownerUserId: string, fiscalYear: number): Promise<FiscalYear> {
    const profile = await this.deps.companyProfiles.findByYear({ ownerUserId }, fiscalYear);
    const on = (profile?.complianceAutoConfirmFamilies as string[] | null | undefined) ?? [];
    const since = (profile?.complianceAutoConfirmSince as Record<string, string> | null | undefined) ?? {};
    return {
      fiscalYear,
      rows: await this.deps.repo.findByYear(ownerUserId, fiscalYear),
      hasProfile: profile !== null,
      trackingSince: profile?.complianceTrackingSince ?? null,
      expected: null,
      unresolved: new Set(),
      idle: false,
      enabledSince: Object.fromEntries(on.filter((family) => since[family]).map((family) => [family, since[family]])),
      cutoffOf: profile && on.length > 0 ? await this.deps.calendar.cutoffDays(ownerUserId, profile.complianceCutoffBusinessDay) : () => '',
    };
  }

  /**
   * Uma família, do período mais antigo ao mais novo, através dos anos. A falha de um período não impede os outros: a ordem que
   * importa é o serviço dono que cobra. `false` = algo falhou. Com `only` (o reprocessamento pedido por uma pessoa), só o
   * período dela, e os seguintes se ele foi refeito; aí o erro sobe.
   */
  private async runFamily(handler: ObligationHandlerPort, ownerUserId: string, years: readonly FiscalYear[], today: string, summary: ComplianceCycleSummary, only?: TaxObligationOccurrence): Promise<boolean> {
    const attempt = only ? async (_context: object, step: () => Promise<void>) => (await step(), true) : this.attempt.bind(this);
    const units = new Map<number, string | null>();
    const marked = years.flatMap((y) => y.rows).filter(isMarked);
    let ok = true;
    for (const year of years) {
      if (year.idle || !year.rows.some((r) => handler.obligations.includes(r.obligation) && this.isDue(r, today, handler))) continue;
      const context = { ownerUserId, fiscalYear: year.fiscalYear, family: handler.family };
      ok = (await attempt(context, async () => void units.set(year.fiscalYear, year.hasProfile ? await this.unitFor(handler, ownerUserId, year.fiscalYear) : null))) && ok;
    }
    for (const lane of handler.confirmation?.joint ? [handler.obligations] : handler.obligations.map((o) => [o])) {
      if (only && !lane.includes(only.obligation)) continue;
      const groups = this.groupsOf(lane, years);
      const first = only ? groups.findIndex((g) => g.rows.some((r) => r.id === only.id)) : 0;
      for (const group of groups.slice(first)) {
        const { year, period, rows } = group;
        if (!units.has(year.fiscalYear) || !rows.some((r) => this.isDue(r, today, handler))) continue;
        const unitId = units.get(year.fiscalYear) ?? null;
        let redone = false;
        ok =
          (await attempt({ ownerUserId, fiscalYear: year.fiscalYear, family: handler.family, obligation: lane.join(', '), period }, async () => {
            if (!handler.confirmation) return this.run(handler, ownerUserId, unitId, rows[0], year, today, summary);
            const chain = handler.confirmation.chain === 'YEAR' ? groups.filter((g) => g.year === year) : groups;
            redone = await this.runGroup({ handler, port: handler.confirmation, ownerUserId, today, group, chain, marked, size: lane.length, unitId, summary, only: only?.id });
          })) && ok;
        if (only && !redone) break;
      }
    }
    return ok;
  }

  /** Item 17b — depois de materializar: a estimada de uma obrigação que o calendário retirou. */
  private async undoEstimates(handler: ObligationHandlerPort, ownerUserId: string, years: readonly FiscalYear[]): Promise<boolean> {
    let ok = true;
    if (!handler.undoEstimates) return ok;
    // Sem o prazo não se sabe os períodos devidos: estornar agora tiraria a estimada de um mês que a lei pede.
    for (const { fiscalYear, rows, expected } of years.filter((y) => !y.idle && !handler.obligations.some((o) => y.unresolved.has(o)))) {
      const owed = [...rows, ...(expected ?? [])].filter((r) => handler.obligations.includes(r.obligation)).map((r) => r.period);
      ok = (await this.attempt({ ownerUserId, fiscalYear, family: handler.family }, () => handler.undoEstimates!(ownerUserId, fiscalYear, owed, (unitId) => platformScope(ownerUserId, unitId)))) && ok;
    }
    return ok;
  }

  private async runRecords(port: ObligationRecordPort, ownerUserId: string, years: readonly FiscalYear[], today: string, summary: ComplianceCycleSummary): Promise<boolean> {
    let ok = true;
    for (const row of years.filter((y) => !y.idle).flatMap((y) => y.rows).filter((r) => port.obligations.includes(r.obligation) && this.isDue(r, today))) {
      const { fiscalYear, obligation, period } = row;
      ok = (await this.attempt({ ownerUserId, fiscalYear, obligation, period }, async () => void (await this.deriveFromRecord(port, ownerUserId, row, summary)))) && ok;
    }
    return ok;
  }

  /** Pelo fim do período; no mesmo dia, o que vence antes (a estimativa de dezembro vem antes do ajuste anual). */
  private groupsOf(lane: readonly string[], years: readonly FiscalYear[]): PeriodGroup[] {
    const groups = new Map<string, PeriodGroup>();
    for (const year of years) {
      for (const row of year.rows.filter((r) => lane.includes(r.obligation))) {
        const group = groups.get(row.period) ?? { year, period: row.period, rows: [] };
        group.rows.push(row);
        groups.set(row.period, group);
      }
    }
    const order = ({ period, rows }: PeriodGroup): string => `${this.deps.calendar.periodBounds(period).end}|${rows[0].dueDate}|${period}`;
    return [...groups.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1));
  }

  /** Itens 17 e 18. `true` = a apuração foi refeita e as seguintes da cadeia caíram. */
  private async runGroup(run: GroupRun): Promise<boolean> {
    const found = await run.port.find(run.ownerUserId, run.group.rows[0]);
    if (found?.live) return this.follow(run, found);
    if (run.group.rows.every((r) => isFinal(r.state as OccurrenceState))) return false;
    const confirmed = await this.confirm(run, found);
    if (confirmed) await this.adopt(run, confirmed, { notice: null, redo: false });
    return false;
  }

  /**
   * Item 17 — calcula a prévia do período e, se nada impede, confirma pelo serviço dono. A apuração é relida depois da
   * tentativa: se uma pessoa confirmou no meio, vale a dela. `fallen` = a que valeu antes; refaz-se com a mesma entrada.
   */
  private async confirm(run: GroupRun, fallen: ConfirmedAssessment | null): Promise<ConfirmedAssessment | null> {
    const { port, ownerUserId, group, unitId, summary } = run;
    const open = openRows(group).map((row) => ({ ...row, informedInput: row.informedInput ?? (fallen?.input as Prisma.JsonValue) ?? null }));
    const outcomes = await this.evaluateAll(run, open, unitId);
    const block = await this.blockFor(run, group, fallen, open, outcomes);
    let failure: unknown = null;
    if (!block && unitId) {
      await this.assertUntouched(ownerUserId, open);
      try {
        await port.confirm(platformScope(ownerUserId, unitId), open.map((occurrence, i) => ({ occurrence, preview: outcomes[i].preview! })));
        summary.confirmed += 1;
      } catch (error) {
        failure = error;
      }
      const now = await port.find(ownerUserId, group.rows[0]);
      if (now?.live) return now;
    }
    group.owedBy = this.owes(run, group, fallen, new Map(open.map((row, i) => [row.id, outcomes[i].preview])));
    const why = block ? block.reason : foreseen(failure);
    for (const [i, row] of open.entries()) if (!run.only || run.only === row.id) await this.settle(ownerUserId, row, unitId, outcomes[i], summary, why);
    if (failure && why === null) throw failure;
    return null;
  }

  /** Item 18 — confere a viva a cada passada: refaz, ou só avisa. `true` = refeita, e as seguintes da cadeia caíram. */
  private async follow(run: GroupRun, live: ConfirmedAssessment): Promise<boolean> {
    const { port, ownerUserId, group, chain, summary } = run;
    const failed = (error: unknown): Review => {
      const why = foreseen(error);
      if (why === null) throw error;
      return { notice: `Não deu para conferir se o valor mudou: ${why}`, redo: false };
    };
    let review = await this.review(run, live).catch(failed);
    if (review.redo) {
      await this.assertUntouched(ownerUserId, chain.slice(chain.indexOf(group)).flatMap((g) => g.rows));
      await port.reconfirm!(platformScope(ownerUserId, live.unitId), group.rows[0], live).catch((error: unknown) => (review = failed(error)));
    }
    if (review.redo) summary.confirmed += 1;
    await this.adopt(run, (review.redo ? await port.find(ownerUserId, group.rows[0]) : null) ?? live, review);
    return review.redo;
  }

  private async review(run: GroupRun, live: ConfirmedAssessment): Promise<Review> {
    const { port, ownerUserId, group, marked } = run;
    if (!group.year.hasProfile) return { notice: live.notice, redo: false };
    if (!live.input) return { notice: live.notice ?? 'Confirmada antes de o sistema guardar o que foi informado: não dá para conferir se o valor mudou.', redo: false };
    if (!(await port.changed(platformScope(ownerUserId, live.unitId), group.rows[0], live))) return { notice: live.notice, redo: false, outdated: false };
    const delivered = await port.delivered(ownerUserId, group.rows[0], marked);
    if (delivered) return { notice: delivered, redo: false, outdated: true };
    const block = await this.blockRedo(run, live);
    return { notice: block && `O valor desta apuração mudou depois de confirmada. ${block.reason ?? 'Confira e confirme de novo.'}`, redo: !block, outdated: true };
  }

  /** Refazer uma apuração derruba as seguintes da cadeia: só se refaz quando a rotina pode refazer todas. */
  private async blockRedo(run: GroupRun, live: ConfirmedAssessment): Promise<AutoConfirmBlock | null> {
    const { port, ownerUserId, group, chain } = run;
    if (!port.reconfirm) return { outOfReach: true, reason: null };
    for (const next of chain.slice(chain.indexOf(group))) {
      const assessment = next === group ? live : await port.find(ownerUserId, next.rows[0]);
      if (!assessment?.live) continue;
      const rows = openRows(next).map((row) => ({ ...row, informedInput: assessment.input as Prisma.JsonValue }));
      const block = await this.blockFor(run, next, assessment, rows, await this.evaluateAll({ ...run, group: next }, rows, assessment.unitId));
      if (block) return next === group ? block : { ...block, reason: `Refazê-la derruba a de ${next.period}, que a rotina não pode refazer. ${block.reason ?? ''}`.trim() };
    }
    return null;
  }

  private async evaluateAll({ handler, ownerUserId, group }: GroupRun, rows: readonly TaxObligationOccurrence[], unitId: string | null): Promise<Outcome[]> {
    const outcomes: Outcome[] = [];
    for (const row of rows) outcomes.push(await this.evaluate(handler, ownerUserId, unitId, row, group.year.hasProfile));
    return outcomes;
  }

  /** Junta o que `autoConfirmBlock` julga. `assessment` = a apuração que valeu ou vale; `rows` já com a entrada a usar. */
  private async blockFor(run: GroupRun, group: PeriodGroup, assessment: ConfirmedAssessment | null, rows: readonly TaxObligationOccurrence[], outcomes: readonly Outcome[]): Promise<AutoConfirmBlock | null> {
    const input = rows.some((r) => !sameJson(r.informedInput, rows[0].informedInput)) ? 'DIFFERENT' : assessment && !rows[0]?.informedInput ? 'UNKNOWN' : 'SAME';
    return autoConfirmBlock({
      ...this.reachOf(run, group, assessment),
      incomplete: rows.length < run.size,
      prerequisites: unique(outcomes.flatMap((o) => o.prerequisites).map((p) => p.detail)),
      blockingNotices: unique(outcomes.flatMap((o) => [...(o.preview?.notices ?? []).filter((n) => n.blocking).map((n) => n.detail), ...(o.humanStep ? [o.humanStep] : [])])),
      input,
      delivered: assessment !== null && (await run.port.delivered(run.ownerUserId, group.rows[0], run.marked)) !== null,
      waitsFor: assessment?.live ? null : await this.owedBefore(run),
    });
  }

  private reachOf({ handler, today }: GroupRun, { year, period }: PeriodGroup, assessment: ConfirmedAssessment | null) {
    const person = assessment?.confirmedByPersonAt;
    return {
      today,
      enabledSince: year.enabledSince[handler.family] ?? null,
      cutoffDay: year.cutoffOf(period),
      confirmedByPersonOn: person ? scopeDay(PLATFORM_CLOCK, person) : null,
      confirmedByRoutine: assessment !== null && !person,
    };
  }

  /** O período anterior mais antigo ainda em aberto; confirmar este antes fecharia a porta para ele. */
  private async owedBefore(run: GroupRun): Promise<AutoConfirmFacts['waitsFor']> {
    for (const group of run.chain.slice(0, run.chain.indexOf(run.group))) {
      if (group.owedBy === undefined) group.owedBy = this.owes(run, group, await run.port.find(run.ownerUserId, group.rows[0]));
      if (group.owedBy) return { period: group.period, by: group.owedBy };
    }
    return null;
  }

  /**
   * Quem deve a confirmação do período. O de antes da confirmação automática é da pessoa e só segura os seguintes se teve
   * movimento (dono, 23/12/2026: "esperar os antigos"). `fresh` = as prévias desta passada, por ocorrência.
   */
  private owes(run: GroupRun, group: PeriodGroup, assessment: ConfirmedAssessment | null, fresh: ReadonlyMap<string, Outcome['preview']> = new Map()): 'ROUTINE' | 'PERSON' | null {
    const pending = group.rows.filter((r) => !isFinal(r.state as OccurrenceState));
    if (assessment?.live || pending.length === 0) return null;
    if (!autoConfirmReach(this.reachOf(run, group, assessment))) return 'ROUTINE';
    const previewOf = (row: TaxObligationOccurrence) => (fresh.has(row.id) ? fresh.get(row.id)! : (row.preview as unknown as Outcome['preview']));
    return pending.some((row) => hasMovement(previewOf(row))) ? 'PERSON' : null;
  }

  /** A linha lida no começo da passada ainda é a que está no banco? Uma pessoa pode ter encerrado a obrigação no meio. */
  private async assertUntouched(ownerUserId: string, rows: readonly TaxObligationOccurrence[]): Promise<void> {
    for (const { id, version } of rows) {
      if ((await this.deps.repo.findById(ownerUserId, id))?.version !== version) throw new ConflictError('A obrigação mudou enquanto era processada.', 'TAX_OBLIGATION_TRANSITION_CONFLICT');
    }
  }

  /** As ocorrências do período passam a acompanhar esta apuração, com a provisão dela completa ou o motivo de não estar. */
  private async adopt(run: GroupRun, assessment: ConfirmedAssessment, review: Review): Promise<void> {
    const { port, ownerUserId, group, summary } = run;
    group.owedBy = null;
    await this.warnMarked(run, assessment, review);
    const notice = [review.notice, await this.completeProvision(port, ownerUserId, assessment)].filter(Boolean).join(' ') || null;
    for (const row of openRows(group)) {
      const { preview, ...record } = assessment.records[row.obligation];
      const previewSha256 = preview && hashOf(preview);
      const informedInput = assessment.input ?? undefined;
      if (row.state === 'CONFIRMED' && row.sourceId === record.sourceId && row.notice === notice && row.previewSha256 === previewSha256 && (!informedInput || sameJson(informedInput, row.informedInput))) {
        summary.unchanged += 1;
        continue;
      }
      const data: OccurrenceTransitionData = { ...record, preview, previewSha256, unitId: assessment.unitId, prerequisites: [], notice, informedInput, lastRunAt: new Date() };
      if (row.state === 'CONFIRMED') await this.deps.repo.refresh(ownerUserId, row, data);
      else await this.deps.repo.runTransaction((tx) => this.move(ownerUserId, row, 'CONFIRMED', data, tx));
    }
  }

  /**
   * Dono, 23/12/2026 ("só avisar"): a marcada não muda de estado nem de origem; ganha uma 2ª linha no aviso enquanto o valor
   * for outro. Conta também a apuração que foi refeita, por quem quer que seja, depois da marcação.
   */
  private async warnMarked({ port, ownerUserId, group, marked, summary }: GroupRun, { records }: ConfirmedAssessment, { outdated }: Review): Promise<void> {
    if (outdated === undefined) return;
    for (const row of group.rows.filter(isMarked)) {
      const { sourceId, preview } = records[row.obligation] ?? {};
      const before = row.preview as unknown as Outcome['preview'];
      const replaced = row.sourceId !== null && row.sourceId !== sourceId && !!before && !!preview && !sameJson(before.taxes, preview.taxes);
      const warning = outdated || replaced ? await port.delivered(ownerUserId, row, marked) : null;
      const notice = [row.notice?.split('\n')[0], warning].filter(Boolean).join('\n');
      if (notice === row.notice) summary.unchanged += 1;
      else await this.deps.repo.refresh(ownerUserId, row, { notice, lastRunAt: new Date() });
    }
  }

  private async completeProvision(port: ObligationConfirmationPort, ownerUserId: string, assessment: ConfirmedAssessment): Promise<string | null> {
    if (!assessment.provisionPending) return null;
    return this.provisionNotice(PROVISION_NEEDS_OPEN_PERIOD, () => port.provision(platformScope(ownerUserId, assessment.unitId), assessment));
  }

  /** Chama o serviço dono para provisionar. O que ele previu que a impede volta em texto (`closed` = período fechado); o resto sobe. */
  private async provisionNotice(closed: string, provision: () => Promise<void>): Promise<string | null> {
    try {
      await provision();
      return null;
    } catch (error) {
      if (error instanceof AccountingPeriodNotOpenError) return closed;
      const why = foreseen(error);
      if (why === null) throw error;
      return `Provisão pendente: ${why}`;
    }
  }

  /** O mesmo, para quem ainda tem de gravar a ocorrência antes de o erro não previsto subir. */
  private async tryProvision(closed: string, provision: () => Promise<void>): Promise<ProvisionAttempt> {
    try {
      return { notice: await this.provisionNotice(closed, provision), failure: null };
    } catch (failure) {
      return { notice: 'Provisão pendente: a rotina tenta de novo na próxima passada.', failure };
    }
  }

  /** Item 6 — deixa a tabela igual ao calendário e devolve quantas linhas mudaram. */
  private async materialize(ownerUserId: string, fiscalYear: number, expected: readonly ExpectedOccurrence[], unresolved: ReadonlySet<string>, current: readonly TaxObligationOccurrence[]): Promise<number> {
    const { repo } = this.deps;
    const live = new Map(current.map((r) => [keyOf(r), r]));
    const missing = expected.filter((e) => !live.has(keyOf(e)));
    const deleted = new Map((missing.length > 0 ? await repo.findDeletedByYear(ownerUserId, fiscalYear) : []).map((r) => [keyOf(r), r]));
    let changes = 0;
    for (const e of missing) {
      const row = deleted.get(keyOf(e));
      // A família confirma junta: quem entra ao lado de uma irmã com entrada (a que uma pessoa marcou não sai do calendário) entra com a dela.
      const family = this.deps.handlers.find((h) => h.obligations.includes(e.obligation))?.obligations ?? [];
      const informedInput = current.find((r) => r.period === e.period && family.includes(r.obligation) && r.informedInput !== null)?.informedInput as Prisma.InputJsonValue | undefined;
      if (row) await repo.revive(ownerUserId, row, { ...e, informedInput });
      else await repo.create(ownerUserId, fiscalYear, { ...e, informedInput });
      changes += 1;
    }
    for (const e of expected) {
      const row = live.get(keyOf(e));
      live.delete(keyOf(e));
      if (!row || isFinal(row.state as OccurrenceState)) continue;
      // Fora de `EXPECTED` o aviso já é o do passo humano, não a pergunta do calendário.
      const notice = row.state === 'EXPECTED' ? (e.pendingQuestion ?? null) : row.notice;
      if (row.dueDate === e.dueDate && row.dueRule === e.dueRule && row.dueSource === e.dueSource && row.dueRuleParameterId === e.dueRuleParameterId && row.notice === notice) continue;
      await repo.reschedule(ownerUserId, row, e, notice);
      changes += 1;
    }
    for (const row of [...live.values()].filter((r) => reevaluated(r) && !unresolved.has(r.obligation))) {
      await repo.retire(ownerUserId, row);
      changes += 1;
    }
    return changes;
  }

  /** F-CF-10 a — a unidade escolhida no perfil do ano; sem ela, a da última apuração confirmada da família; sem ela, a única. Apagada não conta. */
  private async unitFor(handler: Pick<ObligationHandlerPort, 'lastConfirmedUnit'>, ownerUserId: string, fiscalYear: number): Promise<string | null> {
    const chosen = (await this.deps.companyProfiles.findByYear({ ownerUserId }, fiscalYear))?.assessmentUnitId;
    if (chosen && (await this.isLiveUnit(ownerUserId, chosen))) return chosen;
    for (const year of [fiscalYear, fiscalYear - 1]) {
      const last = await handler.lastConfirmedUnit(ownerUserId, year);
      if (last && (await this.isLiveUnit(ownerUserId, last))) return last;
    }
    const live: string[] = [];
    for (const { unitId } of await this.deps.units.findManyByOwner(ownerUserId)) if (await this.isLiveUnit(ownerUserId, unitId)) live.push(unitId);
    return live.length === 1 ? live[0] : null;
  }

  private async isLiveUnit(ownerUserId: string, unitId: string): Promise<boolean> {
    return (await this.deps.unitRows.findUnitRowState(ownerUserId, unitId)) === 'live';
  }

  private async evaluate(handler: ObligationHandlerPort, ownerUserId: string, unitId: string | null, row: TaxObligationOccurrence, hasProfile: boolean): Promise<Outcome> {
    if (!hasProfile) return waitingFor({ code: 'NO_PROFILE_FOR_YEAR', detail: `Cadastre o perfil fiscal da empresa de ${row.fiscalYear}.` });
    if (!unitId) return waitingFor({ code: 'UNIT_NOT_DEFINED', detail: 'A empresa tem mais de uma unidade, ou nenhuma, com perfil fiscal, e ainda não há apuração confirmada que indique qual usar.' });
    const outcome = await handler.preview(platformScope(ownerUserId, unitId), row).catch((error: unknown): Outcome => {
      const prerequisite = handler.toPrerequisite(error);
      if (!prerequisite) throw error;
      return waitingFor(prerequisite);
    });
    assertCatalogued(outcome.prerequisites, this.deps.calendar.countryPrerequisites);
    const pending = await this.deps.pendings.countOpenSince(ownerUserId, new Date(`${this.deps.calendar.periodBounds(row.period).start}T00:00:00.000Z`));
    if (pending === 0) return outcome;
    const sales = { code: 'PENDING_SALES', detail: `${pending} venda(s) ou evento(s) ainda não chegaram à contabilidade.` };
    return { ...outcome, prerequisites: [sales, ...outcome.prerequisites] };
  }

  /** Grava só o que mudou: a 2ª passada sem dado novo não escreve nada. `why` = por que a prévia pronta não foi confirmada. */
  private async settle(ownerUserId: string, row: TaxObligationOccurrence, unitId: string | null, outcome: Outcome, summary: ComplianceCycleSummary, why: string | null = null): Promise<void> {
    const from = row.state as OccurrenceState;
    const prerequisites = outcome.prerequisites.map(({ code, detail }) => ({ code, detail: detail.slice(0, 500) }));
    const wanted: OccurrenceState = prerequisites.length > 0 ? 'AWAITING_PREREQUISITE' : outcome.humanStep ? 'AWAITING_HUMAN' : 'PREVIEW_CALCULATED';
    // Quem já espera a pessoa não volta atrás: só os dados se atualizam.
    const to = from === 'AWAITING_HUMAN' ? from : wanted;
    // O pré-requisito dela já diz o que falta.
    const notice = to === 'AWAITING_HUMAN' ? (outcome.humanStep ?? row.notice) : prerequisites.length > 0 ? null : why;
    const previewSha256 = outcome.preview && hashOf(outcome.preview);
    if (to === from && previewSha256 === row.previewSha256 && unitId === row.unitId && notice === row.notice && samePrerequisites(prerequisites, row.prerequisites)) {
      summary.unchanged += 1;
      return;
    }
    const data: OccurrenceTransitionData = { unitId, prerequisites, preview: outcome.preview, previewSha256, notice, lastRunAt: new Date(), ...(from === 'CONFIRMED' ? { sourceType: null, sourceId: null } : {}) };
    if (to === from) await this.deps.repo.refresh(ownerUserId, row, data);
    else await this.deps.repo.runTransaction((tx) => this.move(ownerUserId, row, to, data, tx));
    if (outcome.preview) summary.previews += 1;
    if (to !== 'PREVIEW_CALCULATED') summary.awaiting += 1;
  }

  private async attempt(context: Record<string, unknown>, step: () => Promise<void>): Promise<boolean> {
    try {
      await step();
      return true;
    } catch (error) {
      return this.failed(context, error);
    }
  }

  private failed(context: Record<string, unknown>, error: unknown): false {
    logger.warn('Ciclo de obrigações: a etapa falhou e será tentada na próxima passada', { ...context, error });
    return false;
  }
}

const emptySummary = (): ComplianceCycleSummary => ({ companies: 0, failures: 0, materialized: 0, previews: 0, awaiting: 0, unchanged: 0, completed: 0, confirmed: 0, files: 0 });
const platformScope = (ownerUserId: string, unitId: string): AccountingScope => ({ ...resolveAccountingScopeInternal({ userId: ownerUserId }, unitId), actorUserId: ATOR_PLATAFORMA });
/** A mensagem do erro que o serviço dono previu; `null` = não previu, e sobe como falha. */
const foreseen = (error: unknown): string | null => (error instanceof AppError && error.statusCode < 500 ? error.message.slice(0, 500) : null);
const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
/** As obrigações do período que ainda são da rotina. */
const openRows = ({ rows }: PeriodGroup): TaxObligationOccurrence[] => rows.filter((r) => CONFIRMABLE.includes(r.state));
const unique = (texts: readonly string[]): string[] => [...new Set(texts)];
const keyOf = ({ obligation, period }: { obligation: string; period: string }): string => `${obligation}|${period}`;
const waitingFor = (prerequisite: Prerequisite): Outcome => ({ preview: null, prerequisites: [prerequisite] });
/** A hora do cálculo fica de fora: sozinha, ela não é mudança. */
const hashOf = ({ calculatedAt: _calculatedAt, ...content }: PreviewOutcome['preview']): string => createHash('sha256').update(JSON.stringify(content)).digest('hex');

function samePrerequisites(next: readonly Prerequisite[], stored: unknown): boolean {
  const before = (stored ?? []) as Prerequisite[];
  return next.length === before.length && next.every((p, i) => p.code === before[i].code && p.detail === before[i].detail);
}

function toView(row: TaxObligationOccurrence, today: string, businessDaysToDue: number): TaxObligationView {
  const { id, obligation, period, dueDate, dueRule, dueSource, state, preview, sourceType, sourceId, notice } = row;
  return TaxObligationViewSchema.parse({
    id,
    obligation,
    period,
    dueDate,
    dueRule,
    dueSource,
    state,
    dueStatus: dueStatusOf(state as OccurrenceState, dueDate, today, businessDaysToDue),
    businessDaysToDue,
    prerequisites: row.prerequisites ?? [],
    preview,
    sourceType,
    sourceId,
    notice,
    marked: row.markedById !== null,
    informedInput: row.informedInput,
  });
}
