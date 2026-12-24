import { createHash } from 'crypto';
import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import type { TaxObligationListQuery, TaxObligationMark, TaxObligationView } from '../dtos/ComplianceCycleDto';
import { TaxObligationViewSchema } from '../dtos/ComplianceCycleDto';
import type { AccountingScope } from '../models/AccountingScope';
import { dueStatusOf, isFinal, OCCURRENCE_TRANSITIONS, type ExpectedOccurrence, type OccurrenceState, type Prerequisite } from '../models/complianceCycle';
import { scopeToday } from '../models/dates';
import { resolveAccountingScopeInternal } from '../models/resolveAccountingScopeInternal';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { ObligationCalendarPort } from '../ports/ObligationCalendarPort';
import type { ObligationHandlerPort, ObligationRecordPort, PreviewOutcome } from '../ports/ObligationHandlerPort';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IReconcilePendingRepository } from '../repositories/IReconcilePendingRepository';
import type { ITaxObligationOccurrenceRepository, OccurrenceTransitionData } from '../repositories/ITaxObligationOccurrenceRepository';
import type { AuditService } from './AuditService';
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
}

interface Deps {
  repo: ITaxObligationOccurrenceRepository;
  companyProfiles: Pick<ICompanyFiscalProfileRepository, 'findOwnerIdsByYear' | 'findByYear'>;
  units: Pick<IFiscalProfileRepository, 'findManyByOwner'>;
  pendings: Pick<IReconcilePendingRepository, 'countOpenSince'>;
  calendar: ObligationCalendarPort;
  handlers: readonly ObligationHandlerPort[];
  /** Quem só sabe do registro próprio, sem prévia. */
  records: readonly ObligationRecordPort[];
  audit: Pick<AuditService, 'append'>;
  policy: Pick<IAccountingPolicy, 'canReadTaxAssessment' | 'canManageTaxAssessment'>;
}

type Outcome = Omit<PreviewOutcome, 'preview'> & { preview: PreviewOutcome['preview'] | null };

/** O dia da plataforma, o mesmo de todo escopo contábil. */
const PLATFORM_CLOCK: Pick<AccountingScope, 'timeZone'> = { timeZone: 'America/Sao_Paulo' };
/** Os estados que a rotina reavalia. Uma vez confirmada (`sourceId`), a ocorrência não é mais dela. */
const REEVALUATED: readonly OccurrenceState[] = ['EXPECTED', 'AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'AWAITING_HUMAN'];
const reevaluated = (row: TaxObligationOccurrence): boolean => row.sourceId === null && REEVALUATED.includes(row.state as OccurrenceState);

/**
 * BE-INCR-CICLO-FISCAL PR-1 (nó CICLO-FISCAL, BRIEF itens 6, 7, 9 e 11) — materializa o calendário de obrigações de cada PJ
 * e deixa pronta a prévia do que já pode ser apurado. O serviço só ordena chamadas: o que se espera e quando vence é da
 * `ObligationCalendarPort`; o cálculo é do serviço dono, atrás do `ObligationHandlerPort`. Não é motor de domínio
 * (ADR-DOMAIN-MOTOR-rejected §3): lista de tratadores e ordem são fixas no código.
 *
 * atomicUntil: — (cada ocorrência é uma escrita só, com controle de versão; a passada seguinte completa o que faltou)
 */
export class ComplianceCycleService {
  constructor(private readonly deps: Deps) {}

  async process(today = scopeToday(PLATFORM_CLOCK)): Promise<ComplianceCycleSummary> {
    const summary = emptySummary();
    const year = Number(today.slice(0, 4));
    for (const ownerUserId of await this.companies([year - 1, year])) {
      summary.companies += 1;
      let ok = true;
      for (const fiscalYear of [year - 1, year]) ok = (await this.processYear(ownerUserId, fiscalYear, today, summary)) && ok;
      if (!ok) summary.failures += 1;
    }
    return summary;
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
    if (handler && this.isDue(row, today)) {
      const hasProfile = (await this.deps.calendar.expectedOccurrences(ownerUserId, row.fiscalYear)) !== null;
      const unitId = hasProfile ? await this.unitFor(handler, ownerUserId, row.fiscalYear) : null;
      await this.run(handler, ownerUserId, unitId, row, hasProfile, emptySummary());
    }
    return (await this.views(scope, [await this.find(scope, id)]))[0];
  }

  /**
   * Item 14 — a pessoa diz o que cumpriu fora do sistema. Vale de qualquer estado não final; a obrigação com registro
   * próprio recusa. A marcação e a auditoria dela vão na mesma transação.
   */
  async mark(scope: AccountingScope, id: string, { state: to, kind, receipt, reason }: TaxObligationMark): Promise<TaxObligationView> {
    this.assertManage(scope);
    const marked = await this.deps.repo.runTransaction(async (tx) => {
      const row = await this.find(scope, id, tx);
      if ([...this.deps.handlers, ...this.deps.records].some((p) => p.ownRecordState && p.obligations.includes(row.obligation))) {
        throw new ValidationError('Esta obrigação é concluída pelo registro dela no sistema (DAS registrado, lote da EFD-Reinf transmitido), não à mão.', null, 'TAX_OBLIGATION_HAS_OWN_RECORD');
      }
      if (to === 'COMPLETED' && this.deps.calendar.periodBounds(row.period).end >= scopeToday(scope)) {
        throw new ValidationError('O período desta obrigação ainda não acabou: ela só pode ser marcada como entregue ou paga depois dele. Se não é devida, dispense com o motivo.', null, 'TAX_OBLIGATION_PERIOD_OPEN');
      }
      const notice = kind === 'WAIVED' ? null : `${kind === 'FILED' ? 'Entregue' : 'Pago'}${receipt ? ` — recibo ${receipt}` : ''}.`;
      const updated = await this.close(scope.ownerUserId, row, to, { prerequisites: [], notice, markedById: scope.actorUserId }, tx, reason);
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
        { markedById: null, notice: null, sourceType: null, sourceId: null },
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
      for (const sibling of family) await this.deps.repo.refresh(scope.ownerUserId, sibling, { informedInput }, tx);
    });
    return (await this.views(scope, [await this.find(scope, id)]))[0];
  }

  /** `true` = o registro próprio existe e a ocorrência foi concluída. */
  private async deriveFromRecord(port: ObligationRecordPort, ownerUserId: string, row: TaxObligationOccurrence, summary: ComplianceCycleSummary): Promise<boolean> {
    const record = await port.ownRecordState?.(ownerUserId, row);
    if (!record) return false;
    await this.deps.repo.runTransaction((tx) => this.close(ownerUserId, row, 'COMPLETED', { ...record, prerequisites: [], notice: null, lastRunAt: new Date() }, tx));
    summary.completed += 1;
    return true;
  }

  /** Leva ao estado final; de onde a tabela não o permite direto, passa por `AWAITING_HUMAN` na mesma transação. */
  private async close(ownerUserId: string, row: TaxObligationOccurrence, to: 'COMPLETED' | 'WAIVED', data: OccurrenceTransitionData, tx: Prisma.TransactionClient, reason?: string): Promise<TaxObligationOccurrence> {
    const from = row.state as OccurrenceState;
    const step = !isFinal(from) && !OCCURRENCE_TRANSITIONS[from].includes(to) ? await this.deps.repo.transition(ownerUserId, row.id, { from, to: 'AWAITING_HUMAN', version: row.version }, {}, tx) : row;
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

  /** A rotina só olha a ocorrência que ainda é dela e cujo período já acabou. */
  private isDue(row: TaxObligationOccurrence, today: string): boolean {
    return reevaluated(row) && this.deps.calendar.periodBounds(row.period).end < today;
  }

  /** O que a rotina faz com uma ocorrência — o mesmo que o reprocessamento pedido por uma pessoa. */
  private async run(handler: ObligationHandlerPort, ownerUserId: string, unitId: string | null, row: TaxObligationOccurrence, hasProfile: boolean, summary: ComplianceCycleSummary): Promise<void> {
    if (await this.deriveFromRecord(handler, ownerUserId, row, summary)) return;
    const outcome = hasProfile
      ? await this.evaluate(handler, ownerUserId, unitId, row)
      : waitingFor({ code: 'NO_PROFILE_FOR_YEAR', detail: `Cadastre o perfil fiscal da empresa de ${row.fiscalYear}.` });
    await this.settle(ownerUserId, row, unitId, outcome, summary);
  }

  /** As famílias que a política de confirmação automática pode listar: as que a rotina calcula. */
  families(): readonly string[] {
    return this.deps.handlers.map((h) => h.family);
  }

  private async companies(years: number[]): Promise<string[]> {
    const found = await Promise.all(years.flatMap((y) => [this.deps.companyProfiles.findOwnerIdsByYear(y), this.deps.repo.findOwnerIdsWithOpen(y)]));
    return [...new Set(found.flat())].sort();
  }

  /** `false` = algo falhou. A falha de uma ocorrência não impede as outras: a ordem que importa é o serviço dono que cobra. */
  private async processYear(ownerUserId: string, fiscalYear: number, today: string, summary: ComplianceCycleSummary): Promise<boolean> {
    let hasProfile = true;
    let rows: TaxObligationOccurrence[] = [];
    const prepared = await this.attempt({ ownerUserId, fiscalYear }, async () => {
      const expected = await this.deps.calendar.expectedOccurrences(ownerUserId, fiscalYear);
      const current = await this.deps.repo.findByYear(ownerUserId, fiscalYear);
      // O ano anterior só interessa até o último prazo dele.
      if (fiscalYear < Number(today.slice(0, 4)) && (expected ?? current).every((o) => o.dueDate < today)) return;
      hasProfile = expected !== null;
      const changes = expected ? await this.materialize(ownerUserId, fiscalYear, expected, current) : 0;
      summary.materialized += changes;
      rows = changes > 0 ? await this.deps.repo.findByYear(ownerUserId, fiscalYear) : current;
    });
    if (!prepared) return false;

    let ok = true;
    for (const handler of this.deps.handlers) {
      const due = rows.filter((r) => handler.obligations.includes(r.obligation) && this.isDue(r, today));
      if (due.length === 0) continue;
      const context = { ownerUserId, fiscalYear, family: handler.family };
      let unitId: string | null = null;
      if (hasProfile && !(await this.attempt(context, async () => void (unitId = await this.unitFor(handler, ownerUserId, fiscalYear))))) {
        ok = false;
        continue;
      }
      for (const row of due) {
        ok =
          (await this.attempt({ ...context, obligation: row.obligation, period: row.period }, () =>
            this.run(handler, ownerUserId, unitId, row, hasProfile, summary),
          )) && ok;
      }
    }
    for (const port of this.deps.records) {
      for (const row of rows.filter((r) => port.obligations.includes(r.obligation) && this.isDue(r, today))) {
        ok = (await this.attempt({ ownerUserId, fiscalYear, obligation: row.obligation, period: row.period }, async () => void (await this.deriveFromRecord(port, ownerUserId, row, summary)))) && ok;
      }
    }
    return ok;
  }

  /** Item 6 — deixa a tabela igual ao calendário e devolve quantas linhas mudaram. */
  private async materialize(ownerUserId: string, fiscalYear: number, expected: readonly ExpectedOccurrence[], current: readonly TaxObligationOccurrence[]): Promise<number> {
    const { repo } = this.deps;
    const live = new Map(current.map((r) => [keyOf(r), r]));
    const missing = expected.filter((e) => !live.has(keyOf(e)));
    const deleted = new Map((missing.length > 0 ? await repo.findDeletedByYear(ownerUserId, fiscalYear) : []).map((r) => [keyOf(r), r]));
    let changes = 0;
    for (const e of missing) {
      const row = deleted.get(keyOf(e));
      if (row) await repo.revive(ownerUserId, row, e);
      else await repo.create(ownerUserId, fiscalYear, e);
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
    for (const row of [...live.values()].filter(reevaluated)) {
      await repo.retire(ownerUserId, row);
      changes += 1;
    }
    return changes;
  }

  /** F-CF-10 a — a unidade escolhida no perfil do ano; sem ela, a da última apuração confirmada da família; sem ela, a única. */
  private async unitFor(handler: ObligationHandlerPort, ownerUserId: string, fiscalYear: number): Promise<string | null> {
    const chosen = (await this.deps.companyProfiles.findByYear({ ownerUserId }, fiscalYear))?.assessmentUnitId;
    if (chosen) return chosen;
    const last = (await handler.lastConfirmedUnit(ownerUserId, fiscalYear)) ?? (await handler.lastConfirmedUnit(ownerUserId, fiscalYear - 1));
    if (last) return last;
    const units = await this.deps.units.findManyByOwner(ownerUserId);
    return units.length === 1 ? units[0].unitId : null;
  }

  private async evaluate(handler: ObligationHandlerPort, ownerUserId: string, unitId: string | null, row: TaxObligationOccurrence): Promise<Outcome> {
    if (!unitId) return waitingFor({ code: 'UNIT_NOT_DEFINED', detail: 'A empresa tem mais de uma unidade, ou nenhuma, com perfil fiscal, e ainda não há apuração confirmada que indique qual usar.' });
    const scope = { ...resolveAccountingScopeInternal({ userId: ownerUserId }, unitId), actorUserId: ATOR_PLATAFORMA };
    const outcome = await handler.preview(scope, row).catch((error: unknown): Outcome => {
      const prerequisite = handler.toPrerequisite(error);
      if (!prerequisite) throw error;
      return waitingFor(prerequisite);
    });
    const pending = await this.deps.pendings.countOpenSince(ownerUserId, new Date(`${this.deps.calendar.periodBounds(row.period).start}T00:00:00.000Z`));
    if (pending === 0) return outcome;
    const sales = { code: 'PENDING_SALES', detail: `${pending} venda(s) ou evento(s) ainda não chegaram à contabilidade.` };
    return { ...outcome, prerequisites: [sales, ...outcome.prerequisites] };
  }

  /** Grava só o que mudou: a 2ª passada sem dado novo não escreve nada. */
  private async settle(ownerUserId: string, row: TaxObligationOccurrence, unitId: string | null, outcome: Outcome, summary: ComplianceCycleSummary): Promise<void> {
    const from = row.state as OccurrenceState;
    const prerequisites = outcome.prerequisites.map(({ code, detail }) => ({ code, detail: detail.slice(0, 500) }));
    const wanted: OccurrenceState = prerequisites.length > 0 ? 'AWAITING_PREREQUISITE' : outcome.humanStep ? 'AWAITING_HUMAN' : 'PREVIEW_CALCULATED';
    // Quem já espera a pessoa não volta atrás: só os dados se atualizam.
    const to = OCCURRENCE_TRANSITIONS[from].includes(wanted) ? wanted : from;
    const notice = to === 'AWAITING_HUMAN' ? (outcome.humanStep ?? row.notice) : null;
    const previewSha256 = outcome.preview && hashOf(outcome.preview);
    if (to === from && previewSha256 === row.previewSha256 && unitId === row.unitId && notice === row.notice && samePrerequisites(prerequisites, row.prerequisites)) {
      summary.unchanged += 1;
      return;
    }
    const data: OccurrenceTransitionData = { unitId, prerequisites, preview: outcome.preview, previewSha256, notice, lastRunAt: new Date() };
    if (to === from) await this.deps.repo.refresh(ownerUserId, row, data);
    else await this.deps.repo.transition(ownerUserId, row.id, { from, to, version: row.version }, data);
    if (outcome.preview) summary.previews += 1;
    if (to !== 'PREVIEW_CALCULATED') summary.awaiting += 1;
  }

  private async attempt(context: Record<string, unknown>, step: () => Promise<void>): Promise<boolean> {
    try {
      await step();
      return true;
    } catch (error) {
      logger.warn('Ciclo de obrigações: a etapa falhou e será tentada na próxima passada', { ...context, error });
      return false;
    }
  }
}

const emptySummary = (): ComplianceCycleSummary => ({ companies: 0, failures: 0, materialized: 0, previews: 0, awaiting: 0, unchanged: 0, completed: 0 });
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
  });
}
