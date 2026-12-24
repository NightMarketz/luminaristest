import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import { assertCatalogued, isFinal, type OccurrenceState, type Prerequisite } from '../models/complianceCycle';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { ObligationCalendarPort } from '../ports/ObligationCalendarPort';
import type { FileOutcome, ObligationDeclarationPort, ObligationFilePort } from '../ports/ObligationHandlerPort';
import type { ITaxObligationOccurrenceRepository, OccurrenceTransitionData } from '../repositories/ITaxObligationOccurrenceRepository';

export interface FileRunSummary {
  /** Arquivos que a rotina gerou nesta passada (o que ela só adotou não conta). */
  files: number;
  awaiting: number;
  unchanged: number;
  completed: number;
}

/** O que o `ComplianceCycleService` empresta: a escrita de estado e o escopo continuam os dele. */
export interface ComplianceCycleFilesDeps<S extends FileRunSummary> {
  repo: ITaxObligationOccurrenceRepository;
  calendar: ObligationCalendarPort;
  files: readonly ObligationFilePort[];
  declarations: readonly ObligationDeclarationPort[];
  /** `true` = o registro próprio existe e a ocorrência foi concluída. */
  derive(port: ObligationFilePort, ownerUserId: string, row: TaxObligationOccurrence, summary: S): Promise<boolean>;
  move(ownerUserId: string, row: TaxObligationOccurrence, to: OccurrenceState, data: OccurrenceTransitionData, tx: Prisma.TransactionClient, reason?: string): Promise<TaxObligationOccurrence>;
  unitFor(ownerUserId: string, fiscalYear: number): Promise<string | null>;
  scopeFor(ownerUserId: string, unitId: string): AccountingScope;
  attempt(context: Record<string, unknown>, step: () => Promise<void>): Promise<boolean>;
}

/** Os estados em que a rotina ainda gera ou confere um arquivo. O gerado é conferido a cada passada. */
const FILE_STATES: readonly string[] = ['EXPECTED', 'AWAITING_PREREQUISITE', 'FILE_GENERATED'];
const DECLARATION_STATES: readonly string[] = ['EXPECTED', 'AWAITING_PREREQUISITE'];
/**
 * A dispensa que a ROTINA deu (sem autor) se reavalia: apareceu o fato, ela volta (dono, 23/12/2026). A de uma pessoa nunca.
 */
const waivedByRoutine = (row: TaxObligationOccurrence): boolean => row.state === 'WAIVED' && row.markedById === null;
/** Entregue ou paga por marcação de uma pessoa: a rotina só avisa. */
const markedDone = (row: TaxObligationOccurrence): boolean => row.state === 'COMPLETED' && row.markedById !== null;
const OUTDATED = 'O arquivo já gerado não vale mais como está: não o envie sem conferir.';

/**
 * BE-INCR-CICLO-FISCAL PR-3 (itens 19 a 22) — os arquivos e as declarações do ciclo. Não sabe que obrigação é: a porta diz.
 * A ocorrência aponta para o registro do arquivo; nada aqui lança no razão nem transmite.
 */
export class ComplianceCycleFiles<S extends FileRunSummary> {
  constructor(private readonly deps: ComplianceCycleFilesDeps<S>) {}

  /** `hasProfile` = os anos com perfil fiscal. Com `propagate` (reprocessamento de uma pessoa), o erro sobe. `false` = algo falhou. */
  async run(ownerUserId: string, rows: readonly TaxObligationOccurrence[], hasProfile: ReadonlySet<number>, today: string, summary: S, propagate = false): Promise<boolean> {
    let ok = true;
    for (const listed of rows) {
      const port = this.deps.files.find((p) => p.obligations.includes(listed.obligation));
      const declaration = this.deps.declarations.find((p) => p.obligations.includes(listed.obligation));
      if (!port && !declaration) continue;
      const states = port ? FILE_STATES : DECLARATION_STATES;
      const due = (row: TaxObligationOccurrence): boolean => this.isDue(row, states, today) || (!!port?.outdatedNotice && markedDone(row));
      if (!due(listed)) continue;
      const step = async (): Promise<void> => {
        // Relida: a pessoa pode ter marcado ou dispensado no meio da passada.
        const row = await this.deps.repo.findById(ownerUserId, listed.id);
        if (!row || !due(row)) return;
        if (port && markedDone(row)) await this.warn(port, ownerUserId, row, hasProfile.has(row.fiscalYear), summary);
        else if (port) await this.file(port, ownerUserId, row, hasProfile.has(row.fiscalYear), summary);
        else await this.declare(declaration!, ownerUserId, row, summary);
      };
      const { fiscalYear, obligation, period } = listed;
      if (propagate) await step();
      else ok = (await this.deps.attempt({ ownerUserId, fiscalYear, obligation, period }, step)) && ok;
    }
    return ok;
  }

  private isDue(row: TaxObligationOccurrence, states: readonly string[], today: string): boolean {
    // Só o arquivo dispensa sozinho; a declaração no portal não tem o que reavaliar.
    const open = states.includes(row.state) || (states === FILE_STATES && waivedByRoutine(row));
    return open && this.deps.calendar.periodBounds(row.period).end < today;
  }

  private async file(port: ObligationFilePort, ownerUserId: string, row: TaxObligationOccurrence, hasProfile: boolean, summary: S): Promise<void> {
    const waived = waivedByRoutine(row);
    if (waived) {
      // O registro próprio (lote transmitido) é fato: reabre antes de concluir.
      if (await port.ownRecordState?.(ownerUserId, row)) row = await this.deps.repo.runTransaction((tx) => this.reopen(ownerUserId, row, tx));
    }
    if (await this.deps.derive(port, ownerUserId, row, summary)) return;
    // Sem perfil ou sem unidade não se sabe se há fato: a dispensada fica como está.
    const waiting = (code: string, detail: string): FileOutcome => ({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code, detail }] });
    const unitId = hasProfile ? await this.deps.unitFor(ownerUserId, row.fiscalYear) : null;
    const outcome = !hasProfile
      ? waiting('NO_PROFILE_FOR_YEAR', `Cadastre o perfil fiscal da empresa de ${row.fiscalYear}.`)
      : !unitId
        ? waiting('UNIT_NOT_DEFINED', 'A empresa tem mais de uma unidade, ou nenhuma, com perfil fiscal, e ainda não há apuração confirmada que indique qual usar.')
        : await port.generateFile(this.deps.scopeFor(ownerUserId, unitId), row);
    if (outcome.kind === 'AWAITING_PREREQUISITE') assertCatalogued(outcome.prerequisites, this.deps.calendar.countryPrerequisites);
    if (row.state === 'WAIVED' && (!unitId || outcome.kind === 'WAIVED' || (outcome.kind === 'AWAITING_PREREQUISITE' && outcome.prerequisites.length === 0))) {
      summary.unchanged += 1;
      return;
    }

    if (outcome.kind === 'GENERATED') {
      const data = { unitId, prerequisites: [], ...outcome.record, notice: outcome.humanStep };
      await this.write(ownerUserId, row, 'FILE_GENERATED', data, summary);
      if (outcome.created) summary.files += 1;
      return;
    }
    if (outcome.kind === 'WAIVED') {
      const data = { unitId, prerequisites: [], sourceType: null, sourceId: null, notice: outcome.reason, lastRunAt: new Date() };
      await this.deps.repo.runTransaction(async (tx) => void (await this.deps.move(ownerUserId, row, 'WAIVED', data, tx, outcome.reason)));
      return;
    }
    // Sem nenhum pré-requisito nomeado, a porta não tem o que dizer sobre esta ocorrência: só se tira o que já não falta.
    if (outcome.prerequisites.length === 0) {
      if (row.state === 'AWAITING_PREREQUISITE') await this.backToCalendar(ownerUserId, row, unitId);
      else summary.unchanged += 1;
      return;
    }
    const prerequisites = outcome.prerequisites.map(({ code, detail }) => ({ code, detail: detail.slice(0, 500) }));
    // Arquivo já gerado não volta a "falta algo": o estado e a referência ficam, e o aviso diz que ele não vale mais.
    const generated = row.state === 'FILE_GENERATED';
    const notice = generated ? `${OUTDATED} ${prerequisites.map((p) => p.detail).join(' ')}`.slice(0, 500) : null;
    if (await this.write(ownerUserId, row, generated ? 'FILE_GENERATED' : 'AWAITING_PREREQUISITE', { unitId, prerequisites, notice }, summary)) summary.awaiting += 1;
  }

  /** Dono, 23/12/2026: a marcada não muda de estado nem gera arquivo; o aviso é a 2ª linha, como na apuração marcada. */
  private async warn(port: ObligationFilePort, ownerUserId: string, row: TaxObligationOccurrence, hasProfile: boolean, summary: S): Promise<void> {
    const unitId = hasProfile ? await this.deps.unitFor(ownerUserId, row.fiscalYear) : null;
    if (!unitId) return;
    const warning = await port.outdatedNotice!(this.deps.scopeFor(ownerUserId, unitId), row);
    const notice = [row.notice?.split('\n')[0], warning].filter(Boolean).join('\n') || null;
    if (notice === row.notice) summary.unchanged += 1;
    else await this.deps.repo.refresh(ownerUserId, row, { notice, lastRunAt: new Date() });
  }

  /** `AWAITING_PREREQUISITE → EXPECTED`, com a pergunta do calendário de volta no lugar do que faltava. */
  private async backToCalendar(ownerUserId: string, row: TaxObligationOccurrence, unitId: string | null): Promise<void> {
    const expected = await this.deps.calendar.expectedOccurrences(ownerUserId, row.fiscalYear);
    const failure = expected?.failures.find((f) => f.obligation === row.obligation);
    if (failure) throw failure.error;
    const notice = expected?.occurrences.find((e) => e.obligation === row.obligation && e.period === row.period)?.pendingQuestion ?? null;
    await this.deps.repo.runTransaction(async (tx) => void (await this.deps.move(ownerUserId, row, 'EXPECTED', { unitId, prerequisites: [], notice, lastRunAt: new Date() }, tx)));
  }

  /** `WAIVED → EXPECTED`, sem o que a dispensa escreveu. */
  private reopen(ownerUserId: string, row: TaxObligationOccurrence, tx: Prisma.TransactionClient): Promise<TaxObligationOccurrence> {
    return this.deps.move(ownerUserId, row, 'EXPECTED', { notice: null, prerequisites: [] }, tx);
  }

  private async declare(port: ObligationDeclarationPort, ownerUserId: string, row: TaxObligationOccurrence, summary: S): Promise<void> {
    // Em `EXPECTED` o aviso é a pergunta que o calendário deixou: ela continua junto do passo humano.
    const notice = [row.state === 'EXPECTED' ? row.notice : null, port.humanStep(row.obligation)].filter(Boolean).join(' ');
    if (await this.write(ownerUserId, row, 'AWAITING_HUMAN', { prerequisites: [], notice }, summary)) summary.awaiting += 1;
  }

  /** Grava só o que mudou: a 2ª passada sem dado novo não escreve nada. `true` = gravou. */
  private async write(ownerUserId: string, row: TaxObligationOccurrence, to: OccurrenceState, data: OccurrenceTransitionData & { prerequisites: Prerequisite[] }, summary: S): Promise<boolean> {
    const before = (row.prerequisites ?? []) as unknown as Prerequisite[];
    const waived = row.state === 'WAIVED';
    const same =
      row.state === to &&
      row.notice === data.notice &&
      (data.sourceId === undefined || row.sourceId === data.sourceId) &&
      before.length === data.prerequisites.length &&
      data.prerequisites.every((p, i) => p.code === before[i].code && p.detail === before[i].detail);
    if (same) {
      summary.unchanged += 1;
      return false;
    }
    const written = { ...data, lastRunAt: new Date() };
    if (row.state === to) await this.deps.repo.refresh(ownerUserId, row, written);
    // A dispensada volta e segue ao novo estado na mesma transação.
    else await this.deps.repo.runTransaction(async (tx) => void (await this.deps.move(ownerUserId, waived ? await this.reopen(ownerUserId, row, tx) : row, to, written, tx)));
    return true;
  }
}
