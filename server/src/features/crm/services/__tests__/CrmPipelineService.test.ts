import { DynamicTableReaderService } from '../../../dynamicTables/services/DynamicTableReaderService';
import { CrmPipelineService } from '../CrmPipelineService';
import { ModuleNotInstalledError, NotFoundError, ValidationError } from '../../../../lib/errors';

/**
 * CrmPipelineService orchestrates multi-step writes over DynamicTableService.
 * These tests verify (a) the correct delegated calls, (b) that every write in a
 * multi-step op runs inside the SAME transaction (options.tx), and (c) that an
 * error in a later step propagates (so prisma.$transaction rolls back — no
 * silent partial write, no manual compensation needed).
 */
const user = { userId: 'u1', role: 'USER' } as any;

// A preset-synced leads schema: has the conversion link fields and a status field whose
// options include 'Converted'. convertLead's partial-sync guard (FIX 2) inspects this.
const leadsSchema = {
  fields: [
    { name: 'leadName', label: 'Name', type: 'string', required: true },
    { name: 'accountId', label: 'Account', type: 'relation', required: false },
    { name: 'contactId', label: 'Contact', type: 'relation', required: false },
    { name: 'convertedAt', label: 'Converted At', type: 'datetime', required: false },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['Open', 'Won', 'Lost', 'Disqualified', 'Converted'],
      required: true,
    },
  ],
};

function buildService(over: { dts?: any; repo?: any } = {}) {
  const dynamicTableService = {
    // runInTransaction invokes the callback with a fake tx, mirroring prisma.$transaction.
    runInTransaction: jest.fn(async (fn: any) => fn({ __tx: true } as any)),
    createTableData: jest.fn(async () => ({ id: 'proposal-1' })),
    updateTableData: jest.fn(async () => ({ id: 'lead-1', data: {} })),
    ...over.dts,
  };
  const repository = {
    findTableByInternalName: jest.fn(async (_uid: string, internal: string) => ({
      id: `${internal}-table`,
      userId: 'u1',
      // leads table must expose a preset-synced schema (FIX 2 partial-sync guard);
      // other tables don't have their schema inspected by convertLead.
      schema: internal === 'leads' ? leadsSchema : { fields: [] },
    })),
    // Default lead row belongs to THIS tenant's leads table ('leads-table'), so the
    // cross-tenant guard in advanceStage/createProposal/recordNoShow passes by default.
    // 's2' is this tenant's stored `proposal` stage (advanceStage reads the target stage's type).
    findDataById: jest.fn(async (id: string) =>
      id === 's2'
        ? { id, dynamicTableId: 'leadStages-table', data: { type: 'proposal' } }
        : { id, dynamicTableId: 'leads-table', data: {} }),
    ...over.repo,
  };
  // Seam de tx do repositório: o repo ligado à tx lê o mesmo estado do fake (convertLead relê o lead nele).
  repository.withTransaction ??= jest.fn(() => repository);
  const writeEffects = { afterDataWrite: jest.fn(), afterStructureWrite: jest.fn() };
  const svc = new CrmPipelineService(dynamicTableService as any, new DynamicTableReaderService(repository as any), writeEffects);
  return { svc, dynamicTableService, repository, writeEffects };
}

const txArg = { tx: { __tx: true } };

describe('CrmPipelineService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('efeito pós-commit (BE-INCR-DT-NO-CONSUMER-CALLS, G4)', () => {
    // Antes, o motor invalidava o KPI DENTRO da tx do CRM (antes do commit): um KPI concorrente podia
    // recalcular com o estado pré-commit e cachear por 5 min. Agora o CRM invalida depois que a tx retorna.
    it('advanceStage invalida o KPI do dono só depois que a transação terminou', async () => {
      const seenInsideTx: number[] = [];
      const { svc, writeEffects } = buildService({
        dts: {
          runInTransaction: jest.fn(async (fn: any) => {
            const r = await fn({ __tx: true });
            seenInsideTx.push(writeEffects.afterDataWrite.mock.calls.length);
            return r;
          }),
        },
      });
      await svc.advanceStage(user, { leadId: 'l1', stageId: 's2', amount: 1000, currency: 'BRL' });
      expect(seenInsideTx).toEqual([0]);
      expect(writeEffects.afterDataWrite).toHaveBeenCalledTimes(1);
      expect(writeEffects.afterDataWrite).toHaveBeenCalledWith(user.userId);
    });

    it('tx que falha não invalida (nada foi gravado)', async () => {
      const { svc, writeEffects } = buildService({
        dts: { runInTransaction: jest.fn(async () => { throw new Error('rollback'); }) },
      });
      await expect(svc.createProposal(user, { leadId: 'l1', amount: 10, currency: 'BRL' } as any)).rejects.toThrow('rollback');
      expect(writeEffects.afterDataWrite).not.toHaveBeenCalled();
    });
  });

  describe('advanceStage', () => {
    it('cria proposta + atualiza lead na MESMA transação quando a etapa gravada é proposal', async () => {
      const { svc, dynamicTableService } = buildService();
      await svc.advanceStage(user, { leadId: 'l1', stageId: 's2', amount: 1000, currency: 'BRL' });

      expect(dynamicTableService.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dynamicTableService.createTableData).toHaveBeenCalledTimes(1);
      // ambos os writes recebem o MESMO tx (atomicidade)
      expect(dynamicTableService.createTableData).toHaveBeenCalledWith(user, 'leadProposals-table', expect.any(Object), txArg);
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(user, 'l1', { data: expect.objectContaining({ stageId: 's2' }) }, txArg);
    });

    it('não cria proposta quando o stage não é de proposta', async () => {
      const { svc, dynamicTableService } = buildService();
      await svc.advanceStage(user, { leadId: 'l1', stageId: 's2' });
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(user, 'l1', expect.any(Object), txArg);
    });

    it('propaga o erro (sem swallow) se o update do lead falhar — rollback fica a cargo da transação', async () => {
      const { svc } = buildService({ dts: { updateTableData: jest.fn(async () => { throw new Error('boom'); }) } });
      await expect(
        svc.advanceStage(user, { leadId: 'l1', stageId: 's2', amount: 500 }),
      ).rejects.toThrow('boom');
    });

    it('I8 c7: tabela leads ausente → ModuleNotInstalledError 409 com moduleKey CRM-0', async () => {
      const { svc } = buildService({ repo: { findTableByInternalName: jest.fn(async () => null) } });
      await expect(svc.advanceStage(user, { leadId: 'l1', stageId: 's2' })).rejects.toMatchObject({
        statusCode: 409, errorCode: 'CRM_MODULE_NOT_INSTALLED', details: { moduleKey: 'CRM-0' },
      });
    });

    // FIX 1 — cross-tenant read: a leadId whose row belongs to another table/tenant must be
    // treated as non-existent (NotFoundError, no ForbiddenError enumeration), and NO write.
    it('lead de outra tabela/tenant (dynamicTableId ≠ tabela de leads) → NotFoundError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildService({
        repo: { findDataById: jest.fn(async (id: string) => ({ id, dynamicTableId: 'someone-else-leads-table', data: {} })) },
      });
      await expect(
        svc.advanceStage(user, { leadId: 'l1', stageId: 's2', amount: 1000 }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });

    it('etapa de outro tenant (dynamicTableId ≠ leadStages do caller) → NotFoundError, sem escritas', async () => {
      const rows: Record<string, any> = {
        l1: { id: 'l1', dynamicTableId: 'leads-table', data: {} },
        's-alheia': { id: 's-alheia', dynamicTableId: 'someone-else-stages-table', data: { type: 'proposal' } },
      };
      const { svc, dynamicTableService } = buildService({ repo: { findDataById: jest.fn(async (id: string) => rows[id] ?? null) } });
      await expect(svc.advanceStage(user, { leadId: 'l1', stageId: 's-alheia', amount: 10 } as any)).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
    });

    // Lacuna (teste vivo 2026-09-25, GAP-MAP "advanceStage decide proposta pelo stageType do cliente"):
    // mesma classe já corrigida em advanceOpportunity — a proposta nasce pelo `stageType` que o
    // CLIENTE manda, não pelo `type` gravado da etapa-destino. Aqui a etapa gravada é `negotiation`.
    it('stageType do cliente diverge da etapa gravada → NÃO cria proposta (vale o tipo da etapa)', async () => {
      const rows: Record<string, any> = {
        l1: { id: 'l1', dynamicTableId: 'leads-table', data: {} },
        's-neg': { id: 's-neg', dynamicTableId: 'leadStages-table', data: { type: 'negotiation' } },
      };
      const { svc, dynamicTableService } = buildService({
        repo: { findDataById: jest.fn(async (id: string) => rows[id] ?? null) },
      });
      await svc.advanceStage(user, { leadId: 'l1', stageId: 's-neg', stageType: 'proposal', amount: 1000, currency: 'BRL' } as any);

      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
    });
  });

  describe('createProposal', () => {
    it('cria proposta + atualiza snapshot do lead na mesma transação e retorna a proposta', async () => {
      const { svc, dynamicTableService } = buildService();
      const out = await svc.createProposal(user, { leadId: 'l1', amount: 2000, currency: 'USD' });
      expect(out).toEqual({ id: 'proposal-1' });
      expect(dynamicTableService.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dynamicTableService.createTableData).toHaveBeenCalledWith(user, 'leadProposals-table', expect.any(Object), txArg);
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(user, 'l1', { data: expect.objectContaining({ latestProposalAmount: 2000 }) }, txArg);
    });

    // FIX 1 — cross-tenant read: foreign/other-table leadId → NotFoundError, no writes.
    it('lead de outra tabela/tenant → NotFoundError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildService({
        repo: { findDataById: jest.fn(async (id: string) => ({ id, dynamicTableId: 'someone-else-leads-table', data: {} })) },
      });
      await expect(
        svc.createProposal(user, { leadId: 'l1', amount: 2000, currency: 'USD' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });
  });

  describe('recordNoShow', () => {
    it('reschedule: loga atividade + atualiza nextActionAt na mesma transação', async () => {
      const { svc, dynamicTableService } = buildService();
      await svc.recordNoShow(user, { leadId: 'l1', option: 'reschedule', rescheduleAt: '2026-07-01T10:00:00Z' });
      expect(dynamicTableService.createTableData).toHaveBeenCalledWith(user, 'leadActivities-table', expect.objectContaining({ data: expect.objectContaining({ type: 'meeting_no_show' }) }), txArg);
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(user, 'l1', { data: { nextActionAt: '2026-07-01T10:00:00Z' } }, txArg);
    });

    it('revert: loga atividade + reverte stageId na mesma transação', async () => {
      const { svc, dynamicTableService } = buildService();
      await svc.recordNoShow(user, { leadId: 'l1', option: 'revert', previousStageId: 's1' });
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(user, 'l1', { data: { stageId: 's1' } }, txArg);
    });

    // FIX 1 — cross-tenant read: foreign/other-table leadId → NotFoundError, no writes.
    it('lead de outra tabela/tenant → NotFoundError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildService({
        repo: { findDataById: jest.fn(async (id: string) => ({ id, dynamicTableId: 'someone-else-leads-table', data: {} })) },
      });
      await expect(
        svc.recordNoShow(user, { leadId: 'l1', option: 'reschedule', rescheduleAt: '2026-07-01T10:00:00Z' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });
  });

  describe('convertLead', () => {
    // The lead snapshot read by convertLead (via repository.findDataById) — owner inherited
    // from assigneeId, base contact fields (leadName/email/phone) carried into the contact.
    const leadRow = {
      id: 'lead-1',
      // Belongs to THIS tenant's leads table (id is `${internal}-table` per the repo mock).
      // convertLead's cross-tenant guard (FIX 1) asserts this matches the resolved leads id.
      dynamicTableId: 'leads-table',
      data: {
        unitId: 'unit-1',
        assigneeId: 'emp-1',
        leadName: 'Acme Corp',
        email: 'sales@acme.com',
        phone: '11999990000',
        status: 'Open',
      },
    };

    // convertLead reads the lead through the repository and writes account/contact/lead.
    // createTableData is called twice (account then contact) — distinct ids per call order.
    function buildConvert(overData: { findDataById?: any; createTableData?: any; status?: string } = {}) {
      const account = { id: 'acc-1' };
      const contact = { id: 'con-1' };
      const createTableData =
        overData.createTableData ??
        jest
          .fn()
          .mockResolvedValueOnce(account)
          .mockResolvedValueOnce(contact);
      const findDataById =
        overData.findDataById ??
        jest.fn(async () => ({
          ...leadRow,
          data: { ...leadRow.data, status: overData.status ?? leadRow.data.status },
        }));
      const built = buildService({
        dts: { createTableData },
        repo: { findDataById },
      });
      return { ...built, account, contact, createTableData, findDataById };
    }

    const baseInput = {
      leadId: 'lead-1',
      account: { name: 'Acme Corp', segment: 'SaaS' },
    };

    it('é atômico: 1× runInTransaction, 2× createTableData (account+contact) e 1× updateTableData (lead) — todos no MESMO tx', async () => {
      const { svc, dynamicTableService } = buildConvert();
      await svc.convertLead(user, baseInput);

      expect(dynamicTableService.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dynamicTableService.createTableData).toHaveBeenCalledTimes(2);
      expect(dynamicTableService.updateTableData).toHaveBeenCalledTimes(1);

      // account create — resolved table id + same tx
      expect(dynamicTableService.createTableData).toHaveBeenNthCalledWith(
        1, user, 'crmAccounts-table', expect.any(Object), txArg,
      );
      // contact create — resolved table id + same tx
      expect(dynamicTableService.createTableData).toHaveBeenNthCalledWith(
        2, user, 'crmContacts-table', expect.any(Object), txArg,
      );
      // lead update — isSystem (readOnly convertedAt + terminal status) + same tx
      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(
        user, 'lead-1', expect.any(Object), { tx: { __tx: true }, isSystem: true },
      );
    });

    it('herda o owner do lead (assigneeId) na account e no contact', async () => {
      const { svc, dynamicTableService } = buildConvert();
      await svc.convertLead(user, baseInput);

      expect(dynamicTableService.createTableData).toHaveBeenNthCalledWith(
        1, user, 'crmAccounts-table',
        { data: expect.objectContaining({ ownerId: 'emp-1', name: 'Acme Corp', unitId: 'unit-1', segment: 'SaaS' }) },
        txArg,
      );
      expect(dynamicTableService.createTableData).toHaveBeenNthCalledWith(
        2, user, 'crmContacts-table',
        { data: expect.objectContaining({ ownerId: 'emp-1' }) },
        txArg,
      );
    });

    it('liga o contact à account criada (accountId) e ao lead de origem (leadId), herdando email/phone', async () => {
      const { svc, dynamicTableService } = buildConvert();
      await svc.convertLead(user, baseInput);

      expect(dynamicTableService.createTableData).toHaveBeenNthCalledWith(
        2, user, 'crmContacts-table',
        {
          data: expect.objectContaining({
            accountId: 'acc-1',
            leadId: 'lead-1',
            name: 'Acme Corp',
            email: 'sales@acme.com',
            phone: '11999990000',
          }),
        },
        txArg,
      );
    });

    it('marca o lead Converted com accountId/contactId/convertedAt', async () => {
      const { svc, dynamicTableService } = buildConvert();
      await svc.convertLead(user, baseInput);

      const updateCall = dynamicTableService.updateTableData.mock.calls[0];
      expect(updateCall[1]).toBe('lead-1');
      expect(updateCall[2].data).toEqual(
        expect.objectContaining({
          status: 'Converted',
          accountId: 'acc-1',
          contactId: 'con-1',
        }),
      );
      expect(typeof updateCall[2].data.convertedAt).toBe('string');
    });

    it('guard: lead já Converted → ValidationError (idempotência), sem escritas', async () => {
      const { svc, dynamicTableService } = buildConvert({ status: 'Converted' });
      await expect(svc.convertLead(user, baseInput)).rejects.toBeInstanceOf(ValidationError);
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
    });

    it('I8 c7: tabela leads ausente → ModuleNotInstalledError (CRM-0)', async () => {
      const { svc } = buildService({ repo: { findTableByInternalName: jest.fn(async () => null) } });
      await expect(svc.convertLead(user, baseInput)).rejects.toMatchObject({ details: { moduleKey: 'CRM-0' } });
    });

    // BE-INCR-CRM-SUBMODULES item 8 (F-SUB-7 → a′): a conversão exige CRM-2A E CRM-2B; o 409 nomeia o primeiro que
    // falta em `moduleKey` e todos em `missingModules`, sem escritas.
    it.each([
      ['sem Contas nem Contatos', ['crmAccounts', 'crmContacts'], 'CRM-2A', ['CRM-2A', 'CRM-2B']],
      ['sem Contas (com Contatos)', ['crmAccounts'], 'CRM-2A', ['CRM-2A']],
      ['com Contas e sem Contatos', ['crmContacts'], 'CRM-2B', ['CRM-2B']],
    ])('convertLead em tenant %s → 409 nomeando o submódulo', async (_label, ausentes, moduleKey, missingModules) => {
      const { svc, dynamicTableService, repository } = buildService();
      const base = repository.findTableByInternalName.getMockImplementation()!;
      repository.findTableByInternalName.mockImplementation(async (uid: string, internal: string) =>
        (ausentes as string[]).includes(internal) ? null : base(uid, internal));
      const err = await svc.convertLead(user, baseInput).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ModuleNotInstalledError);
      expect(err).toMatchObject({ statusCode: 409, errorCode: 'CRM_MODULE_NOT_INSTALLED', details: { moduleKey, missingModules } });
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
    });

    it('lead inexistente → NotFoundError', async () => {
      const { svc } = buildConvert({ findDataById: jest.fn(async () => null) });
      await expect(svc.convertLead(user, baseInput)).rejects.toBeInstanceOf(NotFoundError);
    });

    // FIX 1 — cross-tenant read: findDataById is NOT tenant-scoped. A row whose
    // dynamicTableId !== the caller's resolved leads table id must be treated as
    // non-existent (NotFoundError, no PII leak), and NO write may occur.
    it('lead de outro tenant (dynamicTableId ≠ tabela de leads do caller) → NotFoundError, sem escritas', async () => {
      const foreignRow = {
        id: 'lead-1',
        dynamicTableId: 'someone-else-leads-table',
        data: { leadName: 'Foreign Co', email: 'x@y.com', status: 'Open' },
      };
      const { svc, dynamicTableService } = buildConvert({
        findDataById: jest.fn(async () => foreignRow),
      });
      await expect(svc.convertLead(user, baseInput)).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });

    // FIX 2 — partial-sync guard: leads table missing convertedAt (or status without
    // 'Converted') means the engine would silently strip the link fields. Reject with
    // ValidationError BEFORE the transaction so no orphan account/contact is created.
    it('tabela de leads não sincronizada (sem convertedAt) → ValidationError, sem createTableData', async () => {
      const unsyncedSchema = {
        fields: leadsSchema.fields.filter((f) => f.name !== 'convertedAt'),
      };
      const { svc, dynamicTableService } = buildService({
        dts: {
          createTableData: jest.fn(),
          updateTableData: jest.fn(),
        },
        repo: {
          findTableByInternalName: jest.fn(async (_uid: string, internal: string) => ({
            id: `${internal}-table`,
            userId: 'u1',
            schema: internal === 'leads' ? unsyncedSchema : { fields: [] },
          })),
          findDataById: jest.fn(async () => ({ ...leadRow })),
        },
      });
      await expect(svc.convertLead(user, baseInput)).rejects.toBeInstanceOf(ValidationError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });
    // INV F-27.1 (faixa 4, corrida; dono, questionário, 2026-11-11): o status `Converted` era lido só
    // antes da tx. Duas confirmações (duas abas, duas chamadas à API) passavam ambas pela guarda e criavam
    // duas contas e dois contatos. Cenário determinístico, sem concorrência real: a leitura de fora da tx
    // vê o lead `Open`; o repositório ligado à tx (o estado que a escrita vai encontrar) já o vê
    // `Converted`, como se a outra conversão tivesse commitado entre a leitura e a escrita.
    it('INV F-27.1: lead convertido por outra chamada entre a leitura e a tx → ValidationError, sem conta nem contato', async () => {
      const txFindDataById = jest.fn(async () => ({ ...leadRow, data: { ...leadRow.data, status: 'Converted' } }));
      const withTransaction = jest.fn(() => ({ findDataById: txFindDataById }));
      const { svc, dynamicTableService, repository } = buildConvert();
      (repository as any).withTransaction = withTransaction;

      await expect(svc.convertLead(user, baseInput)).rejects.toBeInstanceOf(ValidationError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
      // A releitura usa o repositório da MESMA tx da escrita.
      expect(withTransaction).toHaveBeenCalledWith(txArg.tx);
    });
  });

  describe('advanceOpportunity', () => {
    // The opportunity row read by advanceOpportunity's cross-tenant guard (FIX 2). Belongs to
    // THIS tenant's crmOpportunities table (id is `${internal}-table` per the repo mock).
    const oppRow = { id: 'opp-1', dynamicTableId: 'crmOpportunities-table', data: {} };
    // Target stages are STORED rows of this tenant's leadStages; Won/Lost comes from their `type`.
    const stageRows: Record<string, any> = {
      s2: { id: 's2', dynamicTableId: 'leadStages-table', data: { type: 'proposal' } },
      's-won': { id: 's-won', dynamicTableId: 'leadStages-table', data: { type: 'closed_won' } },
      's-lost': { id: 's-lost', dynamicTableId: 'leadStages-table', data: { type: 'closed_lost' } },
    };
    const oppRepo = { findDataById: jest.fn(async (id: string) => stageRows[id] ?? { ...oppRow }) };

    it('aplica o patch de stage (+amount/currency/winProbability) com isSystem', async () => {
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: oppRepo,
      });
      await svc.advanceOpportunity(user, {
        opportunityId: 'opp-1',
        stageId: 's2',
        amount: 5000,
        currency: 'USD',
        winProbability: 60,
      });

      expect(dynamicTableService.updateTableData).toHaveBeenCalledWith(
        user,
        'opp-1',
        { data: expect.objectContaining({ stageId: 's2', amount: 5000, currency: 'USD', winProbability: 60 }) },
        { isSystem: true },
      );
    });

    it('closed_won → status Won + closedAt (string ISO), isSystem', async () => {
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: oppRepo,
      });
      await svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's-won' });

      const call = dynamicTableService.updateTableData.mock.calls[0];
      expect(call[3]).toEqual({ isSystem: true });
      expect(call[2].data).toEqual(expect.objectContaining({ stageId: 's-won', status: 'Won' }));
      expect(typeof call[2].data.closedAt).toBe('string');
    });

    // Lacuna (teste vivo 2026-09-25): o status Won é decidido pelo `stageType` que o CLIENTE
    // manda, não pelo tipo gravado da etapa-destino — Won foi aceito numa etapa `negotiation`.
    it('stageType do cliente diverge da etapa gravada → NÃO fecha como Won (vale o tipo da etapa)', async () => {
      const rows: Record<string, any> = {
        'opp-1': { ...oppRow },
        's-neg': { id: 's-neg', dynamicTableId: 'leadStages-table', data: { type: 'negotiation' } },
      };
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: { findDataById: jest.fn(async (id: string) => rows[id] ?? null) },
      });
      await svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's-neg', stageType: 'closed_won' } as any);

      const call = dynamicTableService.updateTableData.mock.calls[0];
      expect(call[2].data.status).not.toBe('Won');
      expect(call[2].data.closedAt).toBeUndefined();
    });

    it('closed_lost → status Lost + closedAt', async () => {
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: oppRepo,
      });
      await svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's-lost' });

      const call = dynamicTableService.updateTableData.mock.calls[0];
      expect(call[2].data).toEqual(expect.objectContaining({ status: 'Lost' }));
      expect(typeof call[2].data.closedAt).toBe('string');
    });

    it('I8 c7: crmOpportunities ausente → ModuleNotInstalledError (CRM-3)', async () => {
      const { svc } = buildService({ repo: { findTableByInternalName: jest.fn(async () => null) } });
      await expect(
        svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's2' }),
      ).rejects.toMatchObject({ details: { moduleKey: 'CRM-3' } });
    });

    // FIX 2 — cross-tenant read: a row whose dynamicTableId !== the caller's resolved
    // crmOpportunities table id must be treated as non-existent (NotFoundError, no
    // ForbiddenError enumeration), and NO update may occur.
    it('opportunity de outro tenant (dynamicTableId ≠ crmOpportunities do caller) → NotFoundError, sem update', async () => {
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: {
          findDataById: jest.fn(async () => ({ id: 'opp-1', dynamicTableId: 'someone-else-opps-table', data: {} })),
        },
      });
      await expect(
        svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's2' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
    });

    it('etapa de outro tenant (dynamicTableId ≠ leadStages do caller) → NotFoundError, sem update', async () => {
      const rows: Record<string, any> = {
        'opp-1': { id: 'opp-1', dynamicTableId: 'crmOpportunities-table', data: { status: 'Open', pipelineId: 'p1' } },
        's-alheia': { id: 's-alheia', dynamicTableId: 'someone-else-stages-table', data: { type: 'closed_won', pipelineId: 'p1' } },
      };
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: { findDataById: jest.fn(async (id: string) => rows[id] ?? null) },
      });
      await expect(svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's-alheia' })).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
    });

    // Lacuna (teste vivo 2026-09-25, GAP-MAP "advanceOpportunity aceita etapa de outro pipeline"):
    // a etapa-destino só é conferida contra o tenant (leadStages), não contra o pipeline da
    // oportunidade — etapa `closed_won` de OUTRO pipeline do mesmo tenant fecha a opp como Won.
    it('etapa de outro pipeline do mesmo tenant → recusa, sem update', async () => {
      const rows: Record<string, any> = {
        'opp-1': { id: 'opp-1', dynamicTableId: 'crmOpportunities-table', data: { pipelineId: 'p1', status: 'Open' } },
        's-other': { id: 's-other', dynamicTableId: 'leadStages-table', data: { pipelineId: 'p2', type: 'closed_won' } },
      };
      const { svc, dynamicTableService } = buildService({
        dts: { updateTableData: jest.fn(async () => ({ id: 'opp-1', data: {} })) },
        repo: { findDataById: jest.fn(async (id: string) => rows[id] ?? null) },
      });
      const outcome = await svc.advanceOpportunity(user, { opportunityId: 'opp-1', stageId: 's-other' }).then(
        () => 'aceita',
        () => 'recusada',
      );

      expect(outcome).toBe('recusada');
      expect(dynamicTableService.updateTableData).not.toHaveBeenCalled();
    });
  });

  describe('convertLeadToOpportunity', () => {
    const oppLeadRow = {
      id: 'lead-1',
      dynamicTableId: 'leads-table',
      data: { unitId: 'unit-1', assigneeId: 'emp-1', accountId: 'acc-9', leadName: 'Acme', status: 'Open' },
    };

    // leadStages rows for pipe-1 — returned out of order so the sort-by-`order` is exercised.
    // When input has no stageId, the service resolves stageId = first stage (lowest order).
    const stageRows = [
      { id: 'stage-mid', dynamicTableId: 'leadStages-table', data: { pipelineId: 'pipe-1', order: 2 } },
      { id: 'stage-first', dynamicTableId: 'leadStages-table', data: { pipelineId: 'pipe-1', order: 0 } },
      { id: 'stage-late', dynamicTableId: 'leadStages-table', data: { pipelineId: 'pipe-1', order: 5 } },
    ];

    function buildOppConvert(over: { findDataById?: any; findRowsByFieldValue?: any } = {}) {
      const createTableData = jest.fn(async () => ({ id: 'opp-1' }));
      const findDataById = over.findDataById ?? jest.fn(async () => ({ ...oppLeadRow }));
      const findRowsByFieldValue = over.findRowsByFieldValue ?? jest.fn(async () => [...stageRows]);
      const built = buildService({ dts: { createTableData }, repo: { findDataById, findRowsByFieldValue } });
      return { ...built, createTableData, findRowsByFieldValue };
    }

    const oppInput = { leadId: 'lead-1', name: 'Acme Deal', pipelineId: 'pipe-1', currency: 'BRL' as const };

    it('cria a opportunity atômica (1× runInTransaction, 1× createTableData no MESMO tx)', async () => {
      const { svc, dynamicTableService } = buildOppConvert();
      const out = await svc.convertLeadToOpportunity(user, oppInput);

      expect(out).toEqual({ id: 'opp-1' });
      expect(dynamicTableService.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dynamicTableService.createTableData).toHaveBeenCalledTimes(1);
      expect(dynamicTableService.createTableData).toHaveBeenCalledWith(
        user, 'crmOpportunities-table', expect.any(Object), txArg,
      );
    });

    it('herda owner (assigneeId) e unit do lead; status Open; accountId do lead quando não informado', async () => {
      const { svc, dynamicTableService } = buildOppConvert();
      await svc.convertLeadToOpportunity(user, oppInput);

      const call = dynamicTableService.createTableData.mock.calls[0];
      expect(call[2].data).toEqual(
        expect.objectContaining({
          leadId: 'lead-1',
          unitId: 'unit-1',
          ownerId: 'emp-1',
          pipelineId: 'pipe-1',
          name: 'Acme Deal',
          status: 'Open',
          accountId: 'acc-9',
          currency: 'BRL',
        }),
      );
    });

    it('accountId do input tem precedência sobre o do lead', async () => {
      const { svc, dynamicTableService } = buildOppConvert();
      await svc.convertLeadToOpportunity(user, { ...oppInput, accountId: 'acc-override' });
      const call = dynamicTableService.createTableData.mock.calls[0];
      expect(call[2].data.accountId).toBe('acc-override');
    });

    // FIX 1 — stageId default: input has NO stageId, so the service resolves the pipeline's
    // first stage (lowest `order`) via findRowsByFieldValue('leadStages', 'pipelineId', ...).
    it('sem stageId no input → usa a primeira etapa do pipeline (menor order)', async () => {
      const { svc, dynamicTableService, findRowsByFieldValue } = buildOppConvert();
      await svc.convertLeadToOpportunity(user, oppInput);
      expect(findRowsByFieldValue).toHaveBeenCalledWith('leadStages-table', 'pipelineId', 'pipe-1');
      const call = dynamicTableService.createTableData.mock.calls[0];
      expect(call[2].data.stageId).toBe('stage-first');
    });

    it('stageId do input tem precedência (não consulta leadStages)', async () => {
      const { svc, dynamicTableService, findRowsByFieldValue } = buildOppConvert();
      await svc.convertLeadToOpportunity(user, { ...oppInput, stageId: 'stage-explicit' });
      expect(findRowsByFieldValue).not.toHaveBeenCalled();
      const call = dynamicTableService.createTableData.mock.calls[0];
      expect(call[2].data.stageId).toBe('stage-explicit');
    });

    it('pipeline sem etapas → ValidationError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildOppConvert({
        findRowsByFieldValue: jest.fn(async () => []),
      });
      await expect(svc.convertLeadToOpportunity(user, oppInput)).rejects.toBeInstanceOf(ValidationError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });

    it('lead sem unitId → ValidationError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildOppConvert({
        findDataById: jest.fn(async () => ({ ...oppLeadRow, data: { ...oppLeadRow.data, unitId: undefined } })),
      });
      await expect(svc.convertLeadToOpportunity(user, oppInput)).rejects.toBeInstanceOf(ValidationError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });

    it('lead de outro tenant (dynamicTableId ≠ leads do caller) → NotFoundError, sem escritas', async () => {
      const { svc, dynamicTableService } = buildOppConvert({
        findDataById: jest.fn(async () => ({ ...oppLeadRow, dynamicTableId: 'someone-else-leads-table' })),
      });
      await expect(svc.convertLeadToOpportunity(user, oppInput)).rejects.toBeInstanceOf(NotFoundError);
      expect(dynamicTableService.createTableData).not.toHaveBeenCalled();
      expect(dynamicTableService.runInTransaction).not.toHaveBeenCalled();
    });

    it('lead inexistente → NotFoundError', async () => {
      const { svc } = buildOppConvert({ findDataById: jest.fn(async () => null) });
      await expect(svc.convertLeadToOpportunity(user, oppInput)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('I8 c7: crmOpportunities ausente → ModuleNotInstalledError (CRM-3)', async () => {
      const { svc } = buildService({ repo: { findTableByInternalName: jest.fn(async () => null) } });
      await expect(svc.convertLeadToOpportunity(user, oppInput)).rejects.toMatchObject({ details: { moduleKey: 'CRM-3' } });
    });
  });
});
