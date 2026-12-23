import type { UserContext } from '../../../lib/authUtils';
import { ModuleNotInstalledError, NotFoundError, ValidationError } from '../../../lib/errors';
import { moduleOfTable } from '../../dynamicTables/public/presets';
import logger from '../../../lib/logger';
import type { DynamicTableService } from '../../dynamicTables/services/DynamicTableService';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { IDynamicTableWriteEffects } from '../../integration/services/IDynamicTableWriteEffects';
import type { ITableSchema } from '../../dynamicTables/models/DynamicTable.model';
import type { AdvanceStageInput, ConvertLeadInput, CreateProposalInput, RecordNoShowInput } from '../dtos/CrmPipelineDto';
import type { AdvanceOpportunityInput, ConvertLeadToOpportunityInput } from '../dtos/CrmOpportunityDto';
import { DEFAULT_CURRENCY } from '../models/currencies';

/**
 * CrmPipelineService — server-side orchestration of CRM pipeline transitions.
 *
 * Moves the multi-step business logic that today lives in the frontend hook
 * `useLeadActions` (advance stage + create proposal + log activity) into a typed
 * backend service. It does NOT duplicate the DynamicTable engine: all reads/writes
 * go through `DynamicTableService`, which enforces validation, rules and policy.
 * CRM tables are resolved by their stable `internalName` (preset key).
 */
/** Table absent for the tenant → its registered module is not installed (I8 comportamento 7). */
export function moduleNotInstalled(internalName: string): ModuleNotInstalledError {
  return new ModuleNotInstalledError(moduleOfTable(internalName) ?? 'unknown', internalName);
}

export class CrmPipelineService {
  constructor(
    private readonly dynamicTableService: DynamicTableService,
    private readonly tables: DynamicTableReader,
    /** Efeitos pós-commit (KPI) — o motor não chama consumidor (BE-INCR-DT-NO-CONSUMER-CALLS). */
    private readonly writeEffects: IDynamicTableWriteEffects,
  ) {}

  /**
   * Resolve a CRM table by its stable preset internalName. A missing table means its module is
   * not installed → `ModuleNotInstalledError` (409 CRM_MODULE_NOT_INSTALLED, I8 comportamento 7).
   */
  private async resolveTable(user: UserContext, internalName: string) {
    const table = await this.tables.tableOf(user.userId, internalName);
    if (!table) throw moduleNotInstalled(internalName);
    return table;
  }

  private async resolveTableId(user: UserContext, internalName: string): Promise<string> {
    return (await this.resolveTable(user, internalName)).id;
  }

  /**
   * Advance a lead to a target stage, performing side effects:
   * - if the stage is a proposal stage and an amount is given, create a proposal record;
   * - update the lead's stage and proposal snapshot fields.
   */
  async advanceStage(user: UserContext, input: AdvanceStageInput) {
    // Fail fast if the CRM module is not installed for this user.
    const leadsTable = await this.resolveTable(user, 'leads');

    // Cross-tenant read guard (mirrors convertLead's FIX 1, contract §2): without `rowIn`,
    // a foreign/other-table leadId would otherwise reach updateTableData and
    // throw ForbiddenError (mild enumeration). Treat a missing/foreign row as non-existent.
    const leadRow = await this.tables.rowIn(leadsTable, input.leadId);
    if (!leadRow) {
      throw new NotFoundError(`Lead '${input.leadId}' não foi encontrado.`);
    }

    // The proposal side effect comes from the STORED type of the target stage — never from the client's stageType.
    const stagesTable = await this.resolveTable(user, 'leadStages');
    const stageRow = await this.tables.rowIn(stagesTable, input.stageId);
    if (!stageRow) {
      throw new NotFoundError(`Etapa '${input.stageId}' não foi encontrada.`);
    }
    const stageType = String((stageRow.data as Record<string, unknown> | null)?.type ?? '').toLowerCase();

    const proposalsTableId =
      stageType === 'proposal' && input.amount != null
        ? await this.resolveTableId(user, 'leadProposals')
        : null;

    const leadPatch: Record<string, unknown> = { stageId: input.stageId };
    if (input.meetingAt) leadPatch.nextActionAt = input.meetingAt;
    if (input.amount != null) {
      leadPatch.latestProposalAmount = input.amount;
      leadPatch.latestProposalCurrency = input.currency || DEFAULT_CURRENCY;
      if (input.winProbability != null) leadPatch.latestProposalWinProbability = input.winProbability;
    }

    // Atomic: proposal create + lead update commit together or roll back together.
    const updated = await this.dynamicTableService.runInTransaction(async (tx) => {
      if (proposalsTableId) {
        await this.dynamicTableService.createTableData(user, proposalsTableId, {
          data: {
            leadId: input.leadId,
            amount: input.amount,
            currency: input.currency || DEFAULT_CURRENCY,
            winProbability: input.winProbability ?? undefined,
            status: 'Sent',
          },
        }, { tx });
      }
      // updateTableData resolves the parent table from the record id internally.
      return this.dynamicTableService.updateTableData(user, input.leadId, { data: leadPatch }, { tx });
    });

    this.writeEffects.afterDataWrite(user.userId);

    logger.info('CRM lead advanced stage', { leadId: input.leadId, stageId: input.stageId });
    return updated;
  }

  /**
   * Convert a lead into an Account (+ optional Contact), atomically:
   * - creates a `crmAccounts` row (owner inherited from the lead's assignee);
   * - creates a `crmContacts` row linked to the new account and the source lead;
   * - marks the lead `Converted` and back-links account/contact + convertedAt.
   *
   * All three writes commit/roll back together (single transaction). The lead is
   * read BEFORE the transaction to snapshot unitId/leadName/email/phone/assigneeId.
   * Guard: a lead already `Converted` throws ValidationError (idempotency) — checked before the tx and
   * re-checked on the tx-bound reader inside it (INV F-27.1).
   */
  async convertLead(user: UserContext, input: ConvertLeadInput) {
    // Resolve the leads table OBJECT once (findTableByInternalName is tenant-scoped via
    // user.userId → NotFoundError if missing/foreign). We reuse it for BOTH the ownership
    // check (its id) and the partial-sync guard (its schema). The other CRM tables only
    // need their ids.
    const leadsTable = await this.resolveTable(user, 'leads');
    // BE-INCR-CRM-SUBMODULES item 8 (F-SUB-7 → a′): a conversão exige CRM-2A (Contas) E CRM-2B (Contatos); se
    // faltar algum, o 409 nomeia o primeiro em `moduleKey` e TODOS em `details.missingModules`.
    const accountsTable = await this.tables.tableOf(user.userId, 'crmAccounts');
    const contactsTable = await this.tables.tableOf(user.userId, 'crmContacts');
    if (!accountsTable || !contactsTable) {
      const absent = [!accountsTable && 'crmAccounts', !contactsTable && 'crmContacts'].filter(
        (t): t is string => Boolean(t),
      );
      const missingModules = absent.map((t) => moduleOfTable(t) ?? 'unknown');
      throw new ModuleNotInstalledError(missingModules[0], absent[0], missingModules);
    }
    const accountsTableId = accountsTable.id;
    const contactsTableId = contactsTable.id;

    // FIX 2 — partial-sync guard: a leads table not yet synced with the preset would have
    // the engine silently strip accountId/contactId/convertedAt and mark the lead Converted
    // with no links. Assert the schema can represent the conversion BEFORE any write.
    const schema = leadsTable.schema as unknown as ITableSchema;
    const names = new Set(schema.fields.map((f) => f.name));
    const missing = ['accountId', 'contactId', 'convertedAt'].filter((n) => !names.has(n));
    const statusField = schema.fields.find((f) => f.name === 'status');
    const canConverted = Array.isArray(statusField?.options) && statusField!.options.includes('Converted');
    if (missing.length || !canConverted) {
      throw new ValidationError(
        'A tabela de leads precisa ser sincronizada com o preset antes da conversão' +
          ` (faltam: ${[...missing, ...(canConverted ? [] : ["status:'Converted'"])].join(', ')}).`,
      );
    }

    // Snapshot the source lead before the transaction (we inherit owner + base fields).
    // FIX 1 — cross-tenant read guard: `rowIn` only returns a row of THIS tenant's leads table, so a
    // foreign leadId is non-existent here (Contract §2: cross-tenant = NotFoundError, no PII leak).
    const leadRow = await this.tables.rowIn(leadsTable, input.leadId);
    if (!leadRow) {
      throw new NotFoundError(`Lead '${input.leadId}' não foi encontrado.`);
    }

    const lead = leadRow.data as Record<string, unknown>;

    if (lead.status === 'Converted') {
      throw new ValidationError('Lead already converted');
    }

    // Normalize unitId (a null/empty value is treated as absent). The account AND the
    // contact require unitId, so a lead without a unit cannot be converted — fail clearly
    // BEFORE the transaction (otherwise the engine would reject the account/contact create
    // with a generic error and roll back).
    const rawUnitId = lead.unitId;
    const unitId = typeof rawUnitId === 'string' && rawUnitId.length > 0 ? rawUnitId : undefined;
    if (!unitId) {
      throw new ValidationError('Lead sem unidade (unitId) não pode ser convertido: defina a unidade do lead antes da conversão.');
    }
    const assigneeId = lead.assigneeId as string | undefined;
    const leadName = lead.leadName as string | undefined;
    const leadEmail = lead.email as string | undefined;
    const leadPhone = lead.phone as string | undefined;

    // Build the account payload, omitting undefined optional fields (never write undefined).
    const accountData: Record<string, unknown> = { name: input.account.name, unitId };
    if (assigneeId !== undefined) accountData.ownerId = assigneeId;
    if (input.account.segment !== undefined) accountData.segment = input.account.segment;
    if (input.account.size !== undefined) accountData.size = input.account.size;
    if (input.account.website !== undefined) accountData.website = input.account.website;
    if (input.account.taxId !== undefined) accountData.taxId = input.account.taxId;
    if (input.account.city !== undefined) accountData.city = input.account.city;
    if (input.account.state !== undefined) accountData.state = input.account.state;

    // Atomic: account create + contact create + lead update commit/rollback together.
    const result = await this.dynamicTableService.runInTransaction(async (tx) => {
      // INV F-27.1: the guard above reads committed state OUTSIDE the tx, so two confirmations
      // (two tabs, two API calls) could both pass it. Re-check `Converted` on the tx-bound reader
      // before any write — the authoritative gate lives inside the transaction.
      const current = await this.tables.inTx(tx).rowIn(leadsTable, leadRow.id);
      if ((current?.data as Record<string, unknown> | undefined)?.status === 'Converted') {
        throw new ValidationError('Lead already converted');
      }

      const account = await this.dynamicTableService.createTableData(
        user,
        accountsTableId,
        { data: accountData },
        { tx },
      );

      const contactData: Record<string, unknown> = {
        name: input.contact?.name ?? leadName,
        unitId,
        accountId: account.id,
        leadId: leadRow.id,
      };
      if (leadEmail !== undefined) contactData.email = leadEmail;
      if (leadPhone !== undefined) contactData.phone = leadPhone;
      if (input.contact?.jobTitle !== undefined) contactData.jobTitle = input.contact.jobTitle;
      if (input.contact?.role !== undefined) contactData.role = input.contact.role;
      if (assigneeId !== undefined) contactData.ownerId = assigneeId;

      const contact = await this.dynamicTableService.createTableData(
        user,
        contactsTableId,
        { data: contactData },
        { tx },
      );

      const updatedLead = await this.dynamicTableService.updateTableData(
        user,
        leadRow.id,
        {
          data: {
            status: 'Converted',
            accountId: account.id,
            contactId: contact.id,
            convertedAt: new Date().toISOString(),
          },
        },
        // isSystem: convertedAt is a readOnly field and the lead status moves to a terminal
        // state — this is a server-orchestrated transition, not a direct user edit.
        { tx, isSystem: true },
      );

      return { account, contact, lead: updatedLead };
    });

    this.writeEffects.afterDataWrite(user.userId);

    logger.info('Lead converted', { leadId: leadRow.id, accountId: result.account.id });
    return result;
  }

  /** Create a standalone proposal and refresh the lead's latest-proposal snapshot. */
  async createProposal(user: UserContext, input: CreateProposalInput) {
    const leadsTable = await this.resolveTable(user, 'leads');
    const proposalsTableId = await this.resolveTableId(user, 'leadProposals');

    // Cross-tenant read guard (mirrors convertLead's FIX 1, contract §2): the lead snapshot
    // update targets input.leadId, so `rowIn` asserts the row
    // belongs to THIS tenant's leads table BEFORE any write; else NotFoundError.
    const leadRow = await this.tables.rowIn(leadsTable, input.leadId);
    if (!leadRow) {
      throw new NotFoundError(`Lead '${input.leadId}' não foi encontrado.`);
    }

    // Atomic: proposal create + lead snapshot update commit/rollback together.
    const created = await this.dynamicTableService.runInTransaction(async (tx) => {
      const proposal = await this.dynamicTableService.createTableData(user, proposalsTableId, {
        data: {
          leadId: input.leadId,
          amount: input.amount,
          currency: input.currency,
          winProbability: input.winProbability ?? undefined,
          estimatedCloseDate: input.estimatedCloseDate ?? undefined,
          status: 'Draft',
        },
      }, { tx });
      await this.dynamicTableService.updateTableData(user, input.leadId, {
        data: {
          latestProposalAmount: input.amount,
          latestProposalCurrency: input.currency,
          latestProposalWinProbability: input.winProbability ?? undefined,
          latestProposalEtaClose: input.estimatedCloseDate ?? undefined,
        },
      }, { tx });
      return proposal;
    });
    this.writeEffects.afterDataWrite(user.userId);
    return created;
  }

  /** Record a no-show: log an activity and either reschedule or revert the lead's stage. */
  async recordNoShow(user: UserContext, input: RecordNoShowInput) {
    const leadsTable = await this.resolveTable(user, 'leads');
    const activitiesTableId = await this.resolveTableId(user, 'leadActivities');

    // Cross-tenant read guard (mirrors convertLead's FIX 1, contract §2): the activity log and
    // the optional stage/schedule update both reference input.leadId, so
    // `rowIn` asserts the row belongs to THIS tenant's leads table BEFORE any write.
    const leadRow = await this.tables.rowIn(leadsTable, input.leadId);
    if (!leadRow) {
      throw new NotFoundError(`Lead '${input.leadId}' não foi encontrado.`);
    }

    // Atomic: activity log + optional lead stage/schedule update commit/rollback together.
    await this.dynamicTableService.runInTransaction(async (tx) => {
      // Revert: the LeadsPlugin logs the meeting_no_show itself when the lead steps back from the meeting stage
      // (dono, chat, 05/11/2026: "Serviço cede") — logging here too would record one no-show twice.
      const pluginLogsNoShow = input.option === 'revert' && !!input.previousStageId;
      if (!pluginLogsNoShow) {
        await this.dynamicTableService.createTableData(user, activitiesTableId, {
          data: {
            leadId: input.leadId,
            type: 'meeting_no_show',
            message: input.option === 'reschedule' ? 'No-show — meeting rescheduled' : 'No-show — stage reverted',
            payload: { when: input.rescheduleAt ?? undefined },
          },
        }, { tx });
      }

      if (input.option === 'reschedule' && input.rescheduleAt) {
        await this.dynamicTableService.updateTableData(user, input.leadId, { data: { nextActionAt: input.rescheduleAt } }, { tx });
      } else if (input.option === 'revert' && input.previousStageId) {
        await this.dynamicTableService.updateTableData(user, input.leadId, { data: { stageId: input.previousStageId } }, { tx });
      }
    });

    this.writeEffects.afterDataWrite(user.userId);

    return { ok: true };
  }

  /**
   * Advance an opportunity to a target stage, persisting the deal patch.
   *
   * Opportunity is first-class (parallel to the lead pipeline): `crmOpportunities`
   * owns the value/stage/close/status. The stage move optionally updates the deal
   * snapshot (amount/currency/winProbability). When the target stage is a closing
   * stage (`closed_won`/`closed_lost`), the status moves to Won/Lost and `closedAt`
   * is stamped — `closedAt` is a readOnly field so the write goes through as a
   * server-orchestrated transition (isSystem), not a direct user edit.
   */
  async advanceOpportunity(user: UserContext, input: AdvanceOpportunityInput) {
    // Fail fast if the opportunities table is not installed for this user.
    const opportunitiesTable = await this.resolveTable(user, 'crmOpportunities');

    // Cross-tenant read guard (mirrors convertLead's FIX 1, contract §2): without `rowIn`,
    // a foreign opportunityId would otherwise reach updateTableData and throw
    // ForbiddenError (mild enumeration). Treat a missing/foreign row as non-existent instead.
    const oppRow = await this.tables.rowIn(opportunitiesTable, input.opportunityId);
    if (!oppRow) {
      throw new NotFoundError(`Opportunity '${input.opportunityId}' não foi encontrada.`);
    }
    // isSystem skips the preset's immutableAfter, so the terminal state is checked here too.
    const currentStatus = (oppRow.data as Record<string, unknown> | null)?.status;
    if (currentStatus === 'Won' || currentStatus === 'Lost') {
      throw new ValidationError('Oportunidade fechada (Won/Lost) não pode ser alterada.');
    }

    // Won/Lost comes from the STORED type of the target stage — never from the client's stageType/status.
    const stagesTable = await this.resolveTable(user, 'leadStages');
    const stageRow = await this.tables.rowIn(stagesTable, input.stageId);
    if (!stageRow) {
      throw new NotFoundError(`Etapa '${input.stageId}' não foi encontrada.`);
    }
    const stageData = (stageRow.data as Record<string, unknown> | null) ?? {};
    if (stageData.pipelineId !== (oppRow.data as Record<string, unknown> | null)?.pipelineId) {
      throw new ValidationError('A etapa não pertence ao pipeline da oportunidade.');
    }

    const patch: Record<string, unknown> = { stageId: input.stageId };
    if (input.amount != null) patch.amount = input.amount;
    if (input.currency != null) patch.currency = input.currency;
    if (input.winProbability != null) patch.winProbability = input.winProbability;

    const stageType = String(stageData.type ?? '').toLowerCase();
    if (stageType === 'closed_won' || stageType === 'closed_lost') {
      patch.status = stageType === 'closed_won' ? 'Won' : 'Lost';
      patch.closedAt = new Date().toISOString();
    }

    // isSystem: closedAt is a readOnly field; this is a server-orchestrated transition.
    const updated = await this.dynamicTableService.updateTableData(
      user,
      input.opportunityId,
      { data: patch },
      { isSystem: true },
    );

    this.writeEffects.afterDataWrite(user.userId);

    logger.info('CRM opportunity advanced stage', {
      opportunityId: input.opportunityId,
      stageId: input.stageId,
      status: patch.status,
    });
    return updated;
  }

  /**
   * Create a first-class opportunity FROM a lead (Lead360 → "Create Opportunity").
   *
   * The lead is NOT consumed/terminated — it stays as-is (pre-qualification). The new
   * opportunity links back to its source lead, inherits the lead's unit and owner, and
   * reuses the lead pipeline/stage. The opportunity create runs inside a transaction.
   *
   * The lead is read tenant-scoped (`rowIn` the caller's own leads table, else
   * NotFoundError; mirrors convertLead's FIX 1). unitId must be
   * present on the lead (the opportunity requires it) — ValidationError otherwise.
   */
  async convertLeadToOpportunity(user: UserContext, input: ConvertLeadToOpportunityInput) {
    const opportunitiesTableId = await this.resolveTableId(user, 'crmOpportunities');

    // Resolve the leads table object once (tenant-scoped via user.userId → NotFoundError).
    const leadsTable = await this.resolveTable(user, 'leads');

    // Snapshot the source lead (we inherit unit + owner), read only from THIS tenant's leads table.
    const leadRow = await this.tables.rowIn(leadsTable, input.leadId);
    if (!leadRow) {
      throw new NotFoundError(`Lead '${input.leadId}' não foi encontrado.`);
    }

    const lead = leadRow.data as Record<string, unknown>;

    // The opportunity requires unitId — fail clearly BEFORE the transaction.
    const rawUnitId = lead.unitId;
    const unitId = typeof rawUnitId === 'string' && rawUnitId.length > 0 ? rawUnitId : undefined;
    if (!unitId) {
      throw new ValidationError('Lead sem unidade (unitId) não pode gerar oportunidade: defina a unidade do lead antes.');
    }

    const assigneeId = lead.assigneeId as string | undefined;
    const leadAccountId = lead.accountId as string | undefined;
    const accountId = input.accountId ?? leadAccountId;

    // Resolve the target stage: input.stageId OR the pipeline's first stage. stageId is a
    // REQUIRED field on crmOpportunities and the create modal does not send it, so we must
    // default it here — else the engine rejects the create. The "first stage" is the lowest
    // `order` among leadStages rows of input.pipelineId (the opportunity reuses the lead
    // pipeline/stages). A pipeline with no stages cannot host an opportunity.
    let stageId = input.stageId;
    if (stageId === undefined) {
      const stagesTable = await this.resolveTable(user, 'leadStages');
      const stages = await this.tables.rowsByField(stagesTable, 'pipelineId', input.pipelineId);
      const firstStage = [...stages].sort(
        (a, b) => Number((a.data as Record<string, unknown>).order ?? 0) - Number((b.data as Record<string, unknown>).order ?? 0),
      )[0];
      if (!firstStage) {
        throw new ValidationError('Pipeline sem etapas: configure ao menos uma etapa antes de criar a oportunidade.');
      }
      stageId = firstStage.id;
    }

    // Build the opportunity payload, omitting undefined optional fields (never write undefined).
    const oppData: Record<string, unknown> = {
      leadId: leadRow.id,
      unitId,
      pipelineId: input.pipelineId,
      name: input.name,
      currency: input.currency,
      status: 'Open',
      stageId, // required — input OR first stage of the pipeline (resolved above)
    };
    if (accountId !== undefined) oppData.accountId = accountId;
    if (input.amount !== undefined) oppData.amount = input.amount;
    if (assigneeId !== undefined) oppData.ownerId = assigneeId;

    const opportunity = await this.dynamicTableService.runInTransaction(async (tx) => {
      return this.dynamicTableService.createTableData(
        user,
        opportunitiesTableId,
        { data: oppData },
        { tx },
      );
    });

    this.writeEffects.afterDataWrite(user.userId);

    logger.info('Lead converted to opportunity', {
      leadId: leadRow.id,
      opportunityId: opportunity.id,
    });
    return opportunity;
  }
}
