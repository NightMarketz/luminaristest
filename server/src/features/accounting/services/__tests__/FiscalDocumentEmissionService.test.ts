// --- Mock the DynamicTable repository the assembler reads through (factory) — same pattern as
// saleItems.test.ts. `findDataById` is keyed by id across sales/customers/units rows in one map. ---
const findTableByInternalName = jest.fn();
const findDataById = jest.fn();
const existsByIdInTable = jest.fn();
const findRowsByFieldValue = jest.fn();
const getExpiryContext = jest.fn();

jest.mock('../../../../lib/factory', () => ({
  __esModule: true,
  getFactory: () => ({
    getDynamicTableRepository: () => ({
      findTableByInternalName,
      findDataById,
      existsByIdInTable,
      findRowsByFieldValue,
    }),
    getPackageBalanceService: () => ({ getExpiryContext }),
  }),
}));

import { FiscalDocumentEmissionService } from '../FiscalDocumentEmissionService';
import { IssRetidoAliquotaService } from '../IssRetidoAliquotaService';
import { NullEmissor } from '../../adapters/dfe/NullEmissor';
import { SERVICE_REVENUE_ACCOUNT } from '../../domain/mappers/revenueSplit';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import { PackageExpiryNfsePendingError } from '../../../../lib/errors';

import { legalParamsSemente } from '@test/helpers/legalParams';
import { DpsPayloadSchema, type DpsPayload } from '../../dtos/DpsPayloadDto';
const SCOPE: AccountingScope = {
  ownerUserId: 'u1',
  actorUserId: 'u1',
  unitId: 'unit-1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

const SALES_TABLE = { id: 'tbl-sales', internalName: 'sales' };
const CUSTOMERS_TABLE = { id: 'tbl-customers', internalName: 'customers' };
const UNITS_TABLE = { id: 'tbl-units', internalName: 'units' };
const ITEMS_TABLE = { id: 'tbl-items', internalName: 'saleItems' };

const SALE_ID = 'sale-1';
const CUSTOMER_ID = 'cust-1';
const ANCHOR_ID = 'entry-1';

function todayDateOnly(): string {
  // scopeToday(scope) — usa o mesmo fuso do escopo; casa a fixture com "hoje" pra não disparar
  // emissaoForaDoMes por acidente no teste (classe teste-de-hoje-quebra-em-janela-utc).
  return new Date().toISOString().slice(0, 10);
}

function baseFiscalProfileView(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    unitId: 'unit-1',
    regimeTributario: 'PRESUMIDO',
    codMun: '3550308',
    dpsSerie: 1,
    regEspTrib: 0,
    regApTribSN: null,
    issAliquotaBp: null,
    issRetidoTomadorPj: false,
    pacoteFatoGerador: 'CONSUMO',
    ibsCbsInformar: false,
    ibsCbsCst: null,
    ibsCbsClassTrib: null,
    pTotTribFedCent: 1000,
    pTotTribEstCent: 500,
    pTotTribMunCent: 200,
    pTotTribSNCent: null,
    emissaoForaDoMes: 'AVISAR',
    d1fConfirmado: true,
    emissao: { completo: true, faltantes: [], pendingExternalValidation: [], avisos: [], regimeEmpresa: overrides.regimeTributario === 'SIMPLES' ? 'SIMPLES' : 'PRESUMIDO', opSimpNac: overrides.regimeTributario === 'SIMPLES' ? 3 : 1 },
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeService(opts: {
  fiscalProfile?: ReturnType<typeof baseFiscalProfileView> | null;
  serviceProfiles?: Record<string, { cTribNac: string; cTribMun: string | null; cNBS: string | null; cIndOp: string; cLocPrestacao: string | null; cClassTrib?: string | null }>;
  ledgerPostings?: Array<{ accountId: string; debitCents: bigint; creditCents: bigint }>;
  liveDocs?: Array<{ id: string; status: string; cTribNac: string }>;
  emitir?: jest.Mock;
  anchorSourceType?: string;
}) {
  const repo = {
    findBySaleKey: jest.fn().mockResolvedValue(null),
    findLiveBySale: jest.fn().mockResolvedValue(opts.liveDocs ?? []),
    runTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
    nextNumber: jest.fn().mockResolvedValue(1n),
    createSent: jest.fn(async (_scope: unknown, data: Record<string, unknown>) => ({
      id: 'doc-' + data.cTribNac,
      ...data,
      status: 'SENT',
      currentAttemptNo: 1,
      errorsJson: null,
      authorizedAt: null,
      cancelledAt: null,
      sourceDocumentId: null,
      vIssCents: null,
      vIbsCents: null,
      vCbsCents: null,
      attempts: [{ attemptNo: 1, ref: `doc-${data.cTribNac}:1`, payloadJson: JSON.stringify((data as { payloadJson: string }).payloadJson ? JSON.parse((data as { payloadJson: string }).payloadJson) : {}), sentAt: new Date(), resultStatus: null }],
    })),
    transition: jest.fn(),
    findById: jest.fn(),
    listBySale: jest.fn().mockResolvedValue([]),
    listByStatus: jest.fn().mockResolvedValue([]),
  };
  const accountRepo = {
    findByCode: jest.fn(async (_scope: unknown, code: string) => ({ id: `acc-${code}`, code })),
  };
  const journalEntryRepo = {
    findBySource: jest.fn().mockResolvedValue({ id: ANCHOR_ID, sourceType: opts.anchorSourceType ?? 'sale.finalized', postings: opts.ledgerPostings ?? [] }),
  };
  const fiscalProfileService = { resolveForEmission: jest.fn().mockResolvedValue(opts.fiscalProfile === undefined ? baseFiscalProfileView() : opts.fiscalProfile) };
  const serviceFiscalProfileService = {
    resolveForEmission: jest.fn(async (_scope: unknown, serviceRef: string) => {
      const p = opts.serviceProfiles?.[serviceRef];
      if (!p) throw new Error('not found');
      return p;
    }),
  };
  const policy = { canEmitFiscalDocument: () => true, canReadFiscalDocument: () => true, canRead: () => true };
  const auditService = { append: jest.fn() };
  const productFiscalProfileService = { resolveForEmission: jest.fn().mockResolvedValue([]) }; // BE-INCR-NFCE PR-3 (só a NFS-e aqui)

  const service = new FiscalDocumentEmissionService(
    repo as never,
    accountRepo as never,
    journalEntryRepo as never,
    fiscalProfileService as never,
    serviceFiscalProfileService as never,
    policy as never,
    auditService as never, legalParamsSemente,
    productFiscalProfileService as never,
  );
  return { service, repo, accountRepo, journalEntryRepo, fiscalProfileService, serviceFiscalProfileService, policy, auditService };
}

describe('FiscalDocumentEmissionService — tie-out (item 16, fixture MISTA)', () => {
  const OLD_ENV = process.env;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) {
        return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly(), totalAmount: 375.44 } };
      }
      if (id === CUSTOMER_ID) {
        return { id: CUSTOMER_ID, data: { name: 'Cliente Teste', taxId: '11144477735' } }; // CPF válido (DV ok)
      }
      if (id === 'unit-1') {
        return { id: 'unit-1', data: { cnpj: '11222333000181' } }; // CNPJ válido (DV ok)
      }
      return null;
    });
  });
  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('splits the EXACT posted 3.1 credit across 2 cTribNac groups, sum exact, even with a discount that does not divide evenly', async () => {
    // Venda MISTA: 2 grupos de serviço com cTribNac distintos + 1 produto — o produto NÃO entra no
    // tie-out de serviço (vai para 3.3, outro posting, não somado aqui). Total líquido creditado em
    // 3.1 (já com desconto de header aplicado a montante, F-DFE-15 a): 375.44 -> 37544 centavos.
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 2, unitPrice: 100 } }, // peso 200
      { data: { serviceId: 'srv-B', type: 'Service', description: 'Escova', quantity: 1, unitPrice: 100 } }, // peso 100
      { data: { productId: 'prod-1', type: 'Product', quantity: 1, unitPrice: 50 } },
    ]);
    const { service, journalEntryRepo, accountRepo } = makeService({
      serviceProfiles: {
        'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null },
        'srv-B': { cTribNac: '060201', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null },
      },
      ledgerPostings: [
        { accountId: 'acc-3.1', debitCents: 0n, creditCents: 37544n }, // crédito líquido de serviço (já com desconto)
        { accountId: 'acc-3.3', debitCents: 0n, creditCents: 5000n }, // crédito de produto — fora do tie-out de serviço
      ],
    });

    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');

    expect(result.ok).toBe(true);
    expect((result.payloads as DpsPayload[])).toHaveLength(2); // um por cTribNac (F-DFE-16 b)
    const total = (result.payloads as DpsPayload[]).reduce((sum, p) => sum + Math.round(parseFloat(p.infDPS.valores.vServPrest.vServ) * 100), 0);
    expect(total).toBe(37544); // Σ vServCents dos N documentos == crédito 3.1 exato (nenhum centavo perdido)
    expect(result.tieOut.matches).toBe(true);
    expect(journalEntryRepo.findBySource).toHaveBeenCalledWith(SCOPE, 'sale.finalized', SALE_ID);
    expect(accountRepo.findByCode).toHaveBeenCalledWith(SCOPE, SERVICE_REVENUE_ACCOUNT);
  });

  it.each([
    ['numérico', '11222333000181', '11222333000181'],
    ['alfanumérico', '12ABC34501DE35', '12ABC34501DE35'],
    ['alfanumérico com máscara', '12.ABC.345/01DE-35', '12ABC34501DE35'],
  ])('emit com CNPJ %s: a DPS numerada passa pelo schema e é gravada com o CNPJ no Id', async (_caso, cadastrado, cnpj) => {
    const lerLinha = findDataById.getMockImplementation()!;
    findDataById.mockImplementation(async (id: string) => (id === 'unit-1' ? { id, data: { cnpj: cadastrado } } : lerLinha(id)));
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 375.44 } },
    ]);
    const { service, repo } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 37544n }],
    });
    repo.nextNumber.mockResolvedValue(15n);

    await service.emit(SCOPE, SALE_ID, 'NFSE');

    expect(repo.createSent).toHaveBeenCalledTimes(1);
    const gravado = JSON.parse((repo.createSent.mock.calls[0][1] as { payloadJson: string }).payloadJson) as DpsPayload;
    expect(gravado.infDPS.id).toBe(`DPS35503082${cnpj}00001000000000000015`);
    expect(gravado.infDPS.prest.CNPJ).toBe(cnpj);
  });

  // NOTA (revisão independente do PR-2): havia aqui um teste chamado "MUTATION TARGET" que mockava
  // `accountRepo.findByCode` diretamente — não exercitava `SERVICE_REVENUE_ACCOUNT` do código de
  // produção, então uma mutação real na constante o deixaria passando (falso positivo de proteção).
  // Removido: a proteção real contra essa classe de mutação é o teste acima ('splits the EXACT
  // posted 3.1 credit...'), confirmado por mutação de verdade no código-fonte durante a revisão.
});

describe('FiscalDocumentEmissionService — pré-condições (item 14, porta nunca chamada)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
  });

  it('venda não Finalized -> 400 agregado, porta nunca tocada (spy)', async () => {
    findDataById.mockResolvedValue({ id: SALE_ID, data: { status: 'Draft', unitId: 'unit-1' } });
    findRowsByFieldValue.mockResolvedValue([]);
    const { service, repo } = makeService({});
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  // BE-INCR-NFCE PR-3: NF-e/NFC-e têm montagem própria (assembleNfe); perfil sem IE/endereço ⇒ 400 agregado, porta intocada.
  it.each(['NFE', 'NFCE'] as const)('kind=%s com perfil incompleto recusa no 400 agregado sem tocar a porta', async (kind) => {
    const { service, repo } = makeService({});
    await expect(service.emit(SCOPE, SALE_ID, kind)).rejects.toMatchObject({
      details: { faltantes: expect.arrayContaining(["perfil fiscal da unidade: falta 'inscricaoEstadual'"]) },
    });
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('getStatus por tipo (BE-INCR-NFCE item 5): NFS-e manual + NFC-e null; topo = NFS-e', () => {
    const saved = { ...process.env };
    Object.assign(process.env, { DFE_PARTNER: 'manual', DFE_PARTNER_ENV: 'producao', DFE_PARTNER_NFCE: 'null', DFE_PARTNER_ENV_NFCE: 'homologacao' });
    try {
      const { service } = makeService({});
      const st = service.getStatus();
      expect([st.enabled, st.partner]).toEqual([true, 'manual']);
      expect([st.porTipo.NFCE.enabled, st.porTipo.NFCE.partner, st.porTipo.NFCE.ambiente]).toEqual([true, 'null', 'homologacao']);
      expect([st.porTipo.NFE.enabled, st.porTipo.NFE.reason]).toEqual([false, "parceiro 'manual' não emite NFE"]);
    } finally {
      for (const k of ['DFE_PARTNER', 'DFE_PARTNER_ENV', 'DFE_PARTNER_NFCE', 'DFE_PARTNER_ENV_NFCE']) delete process.env[k];
      Object.assign(process.env, saved);
    }
  });

  // As 6 pré-condições restantes (revisão independente do PR-2, achado MÉDIO) — cada uma prova,
  // com spy, que `repo.runTransaction` (logo `porta.emitir`) nunca é alcançado quando ela falha.
  function setupFinalizedSaleFixtures(overrides: { customerTaxId?: string; unitCnpj?: string } = {}) {
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: overrides.customerTaxId ?? '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: overrides.unitCnpj ?? '11222333000181' } };
      return null;
    });
  }

  it('perfil fiscal incompleto (emissao.completo=false) -> 400, porta nunca tocada', async () => {
    setupFinalizedSaleFixtures();
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      fiscalProfile: baseFiscalProfileView({ emissao: { completo: false, faltantes: ['codMun'], pendingExternalValidation: [] } }),
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it("serviço sem ServiceFiscalProfile cadastrado -> 400, porta nunca tocada", async () => {
    setupFinalizedSaleFixtures();
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-sem-perfil', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({ serviceProfiles: {} }); // get() rejeita para qualquer serviceRef
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('ibsCbsInformar=true sem cNBS no ServiceFiscalProfile -> 400 (E0322), porta nunca tocada', async () => {
    setupFinalizedSaleFixtures();
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      fiscalProfile: baseFiscalProfileView({ ibsCbsInformar: true }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('venda sem cliente vinculado (F-DFE-7 b) -> 400, porta nunca tocada', async () => {
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', date: todayDateOnly() } }; // sem customerId
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('taxId do cliente inválido por DV -> 400, porta nunca tocada', async () => {
    setupFinalizedSaleFixtures({ customerTaxId: '11111111111' }); // 11 dígitos repetidos: CPF inválido por DV
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('já existe documento vivo para (venda, kind, cTribNac) -> 400, porta nunca tocada', async () => {
    setupFinalizedSaleFixtures();
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      liveDocs: [{ id: 'doc-existente', status: 'SENT', cTribNac: '060101' }],
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('emissaoForaDoMes=BLOQUEAR com competência fora do mês corrente -> 400, porta nunca tocada', async () => {
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: '2000-01-15' } }; // mês certamente diferente de hoje
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      fiscalProfile: baseFiscalProfileView({ emissaoForaDoMes: 'BLOQUEAR' }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('porta desabilitada (DFE_PARTNER ausente) -> 400, porta nunca tocada', async () => {
    process.env = { ...process.env, DFE_PARTNER: '', DFE_PARTNER_ENV: '', NODE_ENV: 'test' };
    setupFinalizedSaleFixtures();
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    const { service, repo } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentEmissionService — pacote VENDA (item 21; destravado pelo pacoteCTribNac, BE-INCR-PACOTE-VALIDADE 13a)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockResolvedValue({ id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', date: todayDateOnly() } });
  });

  it('venda 100% pacote com pacoteFatoGerador=VENDA e SEM pacoteCTribNac bloqueia com 400 nomeado — NUNCA emite um cTribNac fake', async () => {
    findRowsByFieldValue.mockResolvedValue([
      { data: { packageId: 'pkg-1', type: 'Package', quantity: 1, unitPrice: 200 } },
    ]);
    const { service, repo } = makeService({
      fiscalProfile: baseFiscalProfileView({ pacoteFatoGerador: 'VENDA' }),
    });
    let caught: unknown;
    try {
      await service.emit(SCOPE, SALE_ID, 'NFSE');
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    const faltantes = (caught as { details?: { faltantes?: string[] } }).details?.faltantes ?? [];
    expect(faltantes.some((f) => f.includes('cTribNac do pacote'))).toBe(true);
    expect(faltantes.some((f) => f.includes("falta 'pacoteCTribNac'"))).toBe(true);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });

  it('13a: com pacoteCTribNac no perfil, a NFS-e do pacote VENDA sai com esse código e o valor do débito 1.1.2', async () => {
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente Teste', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([{ data: { packageId: 'pkg-1', type: 'Package', quantity: 1, unitPrice: 200 } }]);
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ pacoteFatoGerador: 'VENDA', pacoteCTribNac: '060101', pacoteCNBS: null }),
      ledgerPostings: [{ accountId: 'acc-1.1.2.01', debitCents: 20000n, creditCents: 0n }],
      anchorSourceType: 'sale.package.sold',
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.faltantes).toEqual([]);
    expect(result.ok).toBe(true);
    expect((result.payloads as DpsPayload[])).toHaveLength(1);
    expect((result.payloads as DpsPayload[])[0].infDPS.serv.cServ.cTribNac).toBe('060101');
    expect((result.payloads as DpsPayload[])[0].infDPS.valores.vServPrest.vServ).toBe('200.00');

    // Simples sem o grupo IBS/CBS: o pacote segue a mesma data da venda comum (Ato Conjunto RFB/CGIBS 7/2026).
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2027-01-01T15:00:00Z'));
    try {
      const simples = makeService({
        fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', pTotTribSNCent: 600, pacoteFatoGerador: 'VENDA', pacoteCTribNac: '060101', pacoteCNBS: null }),
        anchorSourceType: 'sale.package.sold',
      });
      const recusada = await simples.service.preview(SCOPE, SALE_ID, 'NFSE');
      expect(recusada.faltantes).toEqual([expect.stringMatching(/^nfse_simples_sem_ibs_cbs/)]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('FiscalDocumentEmissionService.emitPackageExpiry (BE-INCR-PACOTE-VALIDADE §5.2 item 14a / 9.5)', () => {
  const KEY = 'expiry:bal-1:2026-03-31';
  const PACKAGES_TABLE = { id: 'tbl-packages', internalName: 'packages' };
  const OLD_ENV = process.env;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'packages') return PACKAGES_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente Teste', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      if (id === 'pkg-1') return { id: 'pkg-1', data: { name: '10 escovas', validityDays: 30 } };
      return null;
    });
    getExpiryContext.mockResolvedValue({ customerId: CUSTOMER_ID, packageId: 'pkg-1', releasedCents: 7000, originSaleId: 'sale-origem' });
  });
  afterAll(() => {
    process.env = OLD_ENV;
  });

  const consumo = () => baseFiscalProfileView({ pacoteFatoGerador: 'CONSUMO', pacoteCTribNac: '060101', pacoteCNBS: null });
  const anchorPostings = [
    { accountId: 'acc-2.1.1.01', debitCents: 7000n, creditCents: 0n },
    { accountId: 'acc-3.4', debitCents: 0n, creditCents: 7000n },
  ];

  it('perfil CONSUMO: emite com âncora no lançamento do vencimento, saleId = venda de origem, saleKey = chave, dCompet = expiresOn+1', async () => {
    const { service, repo, journalEntryRepo } = makeService({ fiscalProfile: consumo(), ledgerPostings: anchorPostings, anchorSourceType: 'sale.package.expired' });
    expect(await service.emitPackageExpiry(SCOPE, KEY)).toBe('emitted');
    expect(journalEntryRepo.findBySource).toHaveBeenCalledWith(SCOPE, 'sale.package.expired', KEY);
    const data = (repo.createSent as jest.Mock).mock.calls[0][1] as Record<string, unknown>;
    expect(data).toMatchObject({
      kind: 'NFSE',
      saleId: 'sale-origem',
      saleKey: KEY,
      cTribNac: '060101',
      anchorEntryId: ANCHOR_ID,
      dCompet: '2026-04-01',
      vServCents: 7000n,
    });
    const payload = JSON.parse(data.payloadJson as string);
    expect(payload.infDPS.valores.vServPrest.vServ).toBe('70.00'); // tie-out exato com o crédito 3.4
    expect(payload.infDPS.serv.cServ.xDescServ).toBe('Pacote 10 escovas — saldo não utilizado, vencido em 2026-03-31'); // L7
    expect(payload.infDPS.toma).toMatchObject({ CPF: '11144477735' });
  });

  it.each([
    ['perfil VENDA (a nota saiu cheia na venda)', baseFiscalProfileView({ pacoteFatoGerador: 'VENDA', pacoteCTribNac: '060101' })],
    ['sem perfil fiscal', null],
  ])('%s → not_applicable, nada criado', async (_l, profile) => {
    const { service, repo } = makeService({ fiscalProfile: profile as never });
    expect(await service.emitPackageExpiry(SCOPE, KEY)).toBe('not_applicable');
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  it('documento já existente com o saleKey → exists (idempotente)', async () => {
    const { service, repo } = makeService({ fiscalProfile: consumo() });
    (repo.findBySaleKey as jest.Mock).mockResolvedValue({ id: 'doc-x' });
    expect(await service.emitPackageExpiry(SCOPE, KEY)).toBe('exists');
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  it.each([
    ['perfil sem pacoteCTribNac', { profile: { pacoteCTribNac: null } }, "falta 'pacoteCTribNac'"],
    ['cliente sem CPF/CNPJ', { customerTaxId: '' }, 'taxId ausente ou inválido'],
  ])('faltante (%s) → PACKAGE_EXPIRY_NFSE_PENDING com o motivo nomeado; nada criado', async (_l, over, motivo) => {
    if ('customerTaxId' in over) {
      findDataById.mockImplementation(async (id: string) =>
        id === CUSTOMER_ID ? { id, data: { name: 'Sem doc', taxId: over.customerTaxId } } : id === 'unit-1' ? { id, data: { cnpj: '11222333000181' } } : null,
      );
    }
    const profile = 'profile' in over ? baseFiscalProfileView({ pacoteFatoGerador: 'CONSUMO', ...over.profile }) : consumo();
    const { service, repo } = makeService({ fiscalProfile: profile, ledgerPostings: anchorPostings, anchorSourceType: 'sale.package.expired' });
    const err = await service.emitPackageExpiry(SCOPE, KEY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PackageExpiryNfsePendingError);
    expect((err as PackageExpiryNfsePendingError).errorCode).toBe('PACKAGE_EXPIRY_NFSE_PENDING');
    expect((err as Error).message).toContain(motivo);
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  it('porta desabilitada → pendência nomeada', async () => {
    process.env = { ...OLD_ENV, DFE_PARTNER: '', NODE_ENV: 'test' };
    const { service } = makeService({ fiscalProfile: consumo(), ledgerPostings: anchorPostings, anchorSourceType: 'sale.package.expired' });
    await expect(service.emitPackageExpiry(SCOPE, KEY)).rejects.toBeInstanceOf(PackageExpiryNfsePendingError);
  });

  it('tie-out quebrado (valor vencido ≠ crédito 3.4) falha ALTO — não vira pendência', async () => {
    const { service, repo } = makeService({
      fiscalProfile: consumo(),
      ledgerPostings: [{ accountId: 'acc-3.4', debitCents: 0n, creditCents: 6999n }],
      anchorSourceType: 'sale.package.expired',
    });
    const err = await service.emitPackageExpiry(SCOPE, KEY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(PackageExpiryNfsePendingError);
    expect((err as Error).message).toContain('tie-out');
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  // A competência do vencido é expiresOn + 1: é ela, e não o dia em que o job roda, que liga a exigência de IBS/CBS.
  it.each([
    ['expiry:bal-1:2026-12-30', '2026-12-31'],
    ['expiry:bal-1:2026-12-31', null],
  ])('Simples sem IBS/CBS, saldo %s processado em 05/01/2027 → competência emitida %s', async (key, dCompet) => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2027-01-05T15:00:00Z'));
    try {
      const { service, repo } = makeService({
        fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', pTotTribSNCent: 600, pacoteFatoGerador: 'CONSUMO', pacoteCTribNac: '060101', pacoteCNBS: null }),
        ledgerPostings: anchorPostings,
        anchorSourceType: 'sale.package.expired',
      });
      if (dCompet) {
        expect(await service.emitPackageExpiry(SCOPE, key)).toBe('emitted');
        expect((repo.createSent as jest.Mock).mock.calls[0][1]).toMatchObject({ dCompet });
      } else {
        await expect(service.emitPackageExpiry(SCOPE, key)).rejects.toThrow(/nfse_simples_sem_ibs_cbs/);
        expect(repo.createSent).not.toHaveBeenCalled();
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it('L2 (dono 03/10): o reenvio de nota de vencido remonta pelo vencimento, não pela venda de origem', async () => {
    const { service } = makeService({ fiscalProfile: consumo(), ledgerPostings: anchorPostings, anchorSourceType: 'sale.package.expired' });
    const r = await service.reassembleGroupForReenvio(SCOPE, 'sale-origem', 'NFSE', '060101', 'homologacao', KEY);
    expect(r.vServCents).toBe(7000);
    expect(r.payload.infDPS.dCompet).toBe('2026-04-01');
  });
});

describe('FiscalDocumentEmissionService — Simples Nacional (item 22)', () => {
  // Relógio antes de 01/01/2027: depois disso a NFS-e do Simples sem IBS/CBS é recusada (models/nfseIbsCbsSimples.ts).
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-10T15:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
  });

  it('gera payload sem IBSCBS e com pTotTribSN quando o regime é SIMPLES', async () => {
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', pTotTribSNCent: 400, ibsCbsInformar: false }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    const payload = (result.payloads as DpsPayload[])[0];
    expect(payload.infDPS.prest.regTrib.opSimpNac).toBe(3);
    expect('pTotTribSN' in payload.infDPS.valores.trib.totTrib).toBe(true);
    expect(payload.infDPS.IBSCBS).toBeUndefined();
  });

  // F-XP-4 → (b) (dono, chat, 29/10/2026): DPS do MEI pelas RNs do Anexo I v1.01 (gov.br/nfse, 09/02/2026).
  it('MEI (opSimpNac=2): sem regApTribSN (E0162), sem pAliq (E0600), sem retenção (E0583), indTotTrib=0 (E0710) e sem IBSCBS', async () => {
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({
        regimeTributario: 'SIMPLES', regApTribSN: 1, issAliquotaBp: 200, pTotTribSNCent: null, ibsCbsInformar: false,
        emissao: { completo: true, faltantes: [], pendingExternalValidation: [], opSimpNac: 2 },
      }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    const payload = (result.payloads as DpsPayload[])[0];
    expect(DpsPayloadSchema.parse(payload)).toBeDefined();
    expect(payload.infDPS.prest.regTrib).toEqual({ opSimpNac: 2, regEspTrib: 0 });
    expect(payload.infDPS.valores.trib.tribMun).toEqual({ tribISSQN: 1, tpRetISSQN: 1 });
    expect(payload.infDPS.valores.trib.totTrib).toEqual({ indTotTrib: 0 });
    expect(payload.infDPS.IBSCBS).toBeUndefined();
  });

  it.each([[null], [{ anoPerfil: 2026, anoEmissao: 2027 }]])('MEI: NF-e/NFC-e seguem bloqueadas com o motivo (Res. CGSN 140 art. 106 § 1º III / art. 106-B); regime herdado %j', async (regimeHerdado) => {
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', emissao: { completo: true, faltantes: [], pendingExternalValidation: [], regimeHerdado, opSimpNac: 2 } }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFCE');
    expect(result.ok).toBe(false);
    expect(result.faltantes.join(' ')).toMatch(/regime MEI — NF-e\/NFC-e fora do escopo/);
    expect(result.faltantes.join(' ').includes('cadastre o perfil da empresa de 2027')).toBe(!!regimeHerdado);
  });

  // Ato Conjunto RFB/CGIBS 4/2026 art. 1º § 1º I, red. Ato 7/2026: conta o fato gerador, isto é, a competência da venda, não o dia da emissão.
  it.each([
    ['2026-12-31', '2026-12-31T15:00:00Z', false],
    ['2026-12-31', '2027-01-05T15:00:00Z', false], // serviço de dezembro com nota em janeiro
    ['2027-01-01', '2027-01-05T15:00:00Z', true],
  ])('Simples sem IBS/CBS: venda de %s emitida em %s — recusa = %s (prévia e reenvio)', async (date, agora, recusa) => {
    jest.setSystemTime(new Date(agora));
    const base = findDataById.getMockImplementation()!;
    findDataById.mockImplementation(async (id: string) => {
      const row = await base(id);
      return id === SALE_ID ? { ...row, data: { ...row.data, date } } : row;
    });
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', pTotTribSNCent: 600, ibsCbsInformar: false }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const r = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(r.ok).toBe(!recusa);
    expect(r.faltantes.filter((f) => f.startsWith('nfse_simples_sem_ibs_cbs'))).toHaveLength(recusa ? 1 : 0);
    const reenvio = service.reassembleGroupForReenvio(SCOPE, SALE_ID, 'NFSE', '060101', 'homologacao', SALE_ID);
    if (recusa) await expect(reenvio).rejects.toMatchObject({ details: { faltantes: [expect.stringMatching(/^nfse_simples_sem_ibs_cbs/)] } });
    else expect((await reenvio).payload.infDPS.dCompet).toBe('2026-12-31');
  });

  // A1 (revisão rodada 1 do #1637): empresa sem perfil nenhum (regime indeterminado) não é ME/EPP — sem recusa, só aviso no perfil.
  it('Simples sem IBS/CBS em 2027-01-02: só a ME/EPP recusa; empresa sem perfil, MEI e PRESUMIDO/REAL com a unidade ainda SIMPLES não', async () => {
    jest.setSystemTime(new Date('2027-01-02T15:00:00Z'));
    const emissaoDe = (regimeEmpresa: string | null, regimeHerdado: unknown) => ({ completo: true, faltantes: [], pendingExternalValidation: [], avisos: [], regimeEmpresa, regimeHerdado, opSimpNac: 3 });
    const preview = async (regimeEmpresa: string | null, regimeHerdado: unknown = null) => {
      const { service } = makeService({
        fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', pTotTribSNCent: 600, ibsCbsInformar: false, emissao: emissaoDe(regimeEmpresa, regimeHerdado) }),
        serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
        ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
      });
      return (await service.preview(SCOPE, SALE_ID, 'NFSE')).faltantes.filter((f) => f.startsWith('nfse_simples_sem_ibs_cbs'));
    };
    for (const fora of [null, 'MEI', 'PRESUMIDO', 'REAL']) expect(await preview(fora)).toEqual([]);
    expect(await preview('SIMPLES')).toEqual([expect.not.stringContaining('veio do perfil')]);
    expect(await preview('SIMPLES', { anoPerfil: 2026, anoEmissao: 2027 })).toEqual([expect.stringContaining('veio do perfil de 2026')]);
  });

  // IBS-CBS-2027 PR-1 (BRIEF item 3; F-IBS-10 a): cClassTrib do SERVIÇO no gIBSCBS, com fallback no do perfil.
  async function cClassTribDe(cClassTribServico: string | null | undefined): Promise<string | undefined> {
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ ibsCbsInformar: true, ibsCbsCst: '000', ibsCbsClassTrib: '000001' }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: '126021000', cIndOp: '030101', cLocPrestacao: null, cClassTrib: cClassTribServico } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    return ((result.payloads as DpsPayload[])[0].infDPS.IBSCBS as { valores: { trib: { gIBSCBS: { cClassTrib: string } } } } | undefined)?.valores.trib.gIBSCBS.cClassTrib;
  }

  it('serviço com cClassTrib próprio ⇒ o DPS leva o do serviço', async () => {
    expect(await cClassTribDe('000002')).toBe('000002');
  });

  it('serviço sem cClassTrib ⇒ o DPS leva o do perfil (fallback)', async () => {
    expect(await cClassTribDe(null)).toBe('000001');
    expect(await cClassTribDe(undefined)).toBe('000001');
  });

  // Verificação legal 17/10/2026 (pesquisas-legais/verif-2026-10-17-iss-nfse, DIVERGE 1) — Anexo I v1.01 [D12]:
  // ME/EPP com ISS pelo SN (opSimpNac 3, regApTribSN 1) SEM retenção NÃO pode informar pAliq, com o município
  // ATIVO (E0625) ou não (E0631); COM retenção é obrigatório (E0621/E0628). Regime normal: o issAliquotaBp
  // preenchido é a declaração de município não conveniado (E0619) — vazio omite (E0617). O ramo com retenção está
  // no describe do F-DFE-14, abaixo.
  async function pAliqDe(perfil: Record<string, unknown>): Promise<string | undefined> {
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ pTotTribSNCent: 400, ...perfil }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    return ((result.payloads as DpsPayload[])[0].infDPS.valores.trib.tribMun as { pAliq?: string }).pAliq;
  }

  it('E0625/E0631: Simples com ISS pelo SN e sem retenção — a DPS sai SEM pAliq mesmo com issAliquotaBp no perfil', async () => {
    expect(await pAliqDe({ regimeTributario: 'SIMPLES', regApTribSN: 1, issAliquotaBp: 200, issRetidoTomadorPj: false })).toBeUndefined();
  });

  it('E0619 × E0617: regime normal envia o pAliq só quando o perfil o declara (município não conveniado)', async () => {
    expect(await pAliqDe({ regimeTributario: 'PRESUMIDO', issAliquotaBp: 500 })).toBe('5.00');
    expect(await pAliqDe({ regimeTributario: 'PRESUMIDO', issAliquotaBp: null })).toBeUndefined();
  });
});

describe('FiscalDocumentEmissionService — ISS retido pelo tomador PJ (F-DFE-14 a)', () => {
  const OLD_ENV = process.env;
  const KEY = 'expiry:bal-1:2026-03-31';
  const PJ = {
    name: 'Empresa Teste', taxId: '11222333000181', street: 'Rua das Flores', addressNumber: '100',
    neighborhood: 'Centro', zipCode: '01001-000', city: 'São Paulo', state: 'SP',
  };
  const END = { endNac: { cMun: '3550308', CEP: '01001000' }, xLgr: 'Rua das Flores', nro: '100', xBairro: 'Centro' };
  const CONTAS_ISS = { issDeducaoAccountId: 'acc-iss', issRetidoTomadorAccountId: 'acc-iss-tomador' };
  let cliente: Record<string, unknown>;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    cliente = { ...PJ };
    // Data fixa: antes do corte de 01/01/2027 do grupo IBS/CBS no Simples
    findTableByInternalName.mockImplementation(async (_u: string, name: string) =>
      [SALES_TABLE, CUSTOMERS_TABLE, UNITS_TABLE, ITEMS_TABLE].find((t) => t.internalName === name) ?? null);
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: '2026-11-10' } };
      if (id === CUSTOMER_ID) return { id, data: cliente };
      if (id === 'unit-1') return { id, data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    getExpiryContext.mockResolvedValue({ customerId: CUSTOMER_ID, packageId: 'pkg-1', releasedCents: 7000, originSaleId: 'sale-origem' });
  });
  afterAll(() => {
    process.env = OLD_ENV;
  });

  const daVenda = (perfil: Record<string, unknown> = {}) =>
    makeService({
      fiscalProfile: baseFiscalProfileView({ ...CONTAS_ISS, issRetidoTomadorPj: true, ...perfil }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
  const doSaldo = () =>
    makeService({
      fiscalProfile: baseFiscalProfileView({ ...CONTAS_ISS, issRetidoTomadorPj: true, pacoteFatoGerador: 'CONSUMO', pacoteCTribNac: '060101', pacoteCNBS: null }),
      ledgerPostings: [{ accountId: 'acc-3.4', debitCents: 0n, creditCents: 7000n }],
      anchorSourceType: 'sale.package.expired',
    });
  const infDaPrevia = async (perfil?: Record<string, unknown>) => {
    const r = await daVenda(perfil).service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(r.faltantes ?? []).toEqual([]);
    expect(r.ok).toBe(true);
    const dps = (r.payloads as DpsPayload[])[0];
    expect(DpsPayloadSchema.safeParse(dps).success).toBe(true);
    return dps.infDPS;
  };

  it('venda para CNPJ: prévia com tpRetISSQN 2 e o endereço do tomador', async () => {
    const inf = await infDaPrevia();
    expect(inf.valores.trib.tribMun.tpRetISSQN).toBe(2);
    expect(inf.toma).toEqual({ CNPJ: '11222333000181', xNome: 'Empresa Teste', end: END });
  });

  it('emissão da venda grava tpRetISSQN 2 no documento e o endereço no payload', async () => {
    const { service, repo } = daVenda();
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    const gravado = repo.createSent.mock.calls[0][1] as { tpRetISSQN: number; payloadJson: string };
    expect(gravado.tpRetISSQN).toBe(2);
    expect((JSON.parse(gravado.payloadJson) as DpsPayload).infDPS.toma.end).toEqual(END);
  });

  it('tomador CPF: não há retenção, nem exige endereço, mesmo com o perfil ligado', async () => {
    cliente = { name: 'Cliente', taxId: '11144477735' };
    const inf = await infDaPrevia();
    expect(inf.valores.trib.tribMun.tpRetISSQN).toBe(1);
    expect(inf.toma).toEqual({ CPF: '11144477735', xNome: 'Cliente' });
  });

  it('perfil desligado: a nota para CNPJ segue sem endereço (F-DFE-14: omitir por padrão)', async () => {
    const inf = await infDaPrevia({ issRetidoTomadorPj: false });
    expect(inf.valores.trib.tribMun.tpRetISSQN).toBe(1);
    expect(inf.toma).not.toHaveProperty('end');
  });

  it.each([
    ['issDeducaoAccountId', /conta 'ISS sobre serviços'/],
    ['issRetidoTomadorAccountId', /conta 'ISS retido a receber do tomador'/],
  ])('item 25: papel %s vazio → pendência nomeada; nem número nem documento', async (papel, motivo) => {
    const { service, repo } = daVenda({ [papel]: null });
    const previa = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(previa.ok).toBe(false);
    expect(previa.faltantes).toEqual([expect.stringMatching(motivo)]);
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.nextNumber).not.toHaveBeenCalled();
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  // L-20261224-152447-4042: reenvio e substituição remontam por `reassembleGroupForReenvio`; a trava vale ali também.
  it.each([
    [{ issDeducaoAccountId: null }, [/ISS sobre serviços/]],
    [{ issRetidoTomadorAccountId: null }, [/ISS retido a receber do tomador/]],
    [{ issDeducaoAccountId: null, issRetidoTomadorAccountId: null }, [/ISS sobre serviços/, /ISS retido a receber do tomador/]],
  ])('item 25: a remontagem (reenvio/substituição) recusa com o papel vazio nomeado: %j', async (vazio, motivos) => {
    const { service } = daVenda(vazio);
    const remontar = service.reassembleGroupForReenvio(SCOPE, SALE_ID, 'NFSE', '060101', 'homologacao', SALE_ID);
    const erro = await remontar.then(() => null, (e: Error) => e);
    expect(erro?.message).toMatch(/emissao_bloqueada/);
    for (const motivo of motivos) expect(JSON.stringify(erro)).toMatch(motivo);
  });

  it('item 25: sem retenção (tomador CPF ou perfil desligado) as contas vazias não travam a nota', async () => {
    const semContas = { issDeducaoAccountId: null, issRetidoTomadorAccountId: null };
    expect((await infDaPrevia({ ...semContas, issRetidoTomadorPj: false })).valores.trib.tribMun.tpRetISSQN).toBe(1);
    cliente = { name: 'Cliente', taxId: '11144477735' };
    expect((await infDaPrevia(semContas)).valores.trib.tribMun.tpRetISSQN).toBe(1);
  });

  it('CNPJ sem bairro e com cidade desconhecida: as duas pendências, e nada é gravado', async () => {
    cliente = { ...PJ, neighborhood: '', city: 'Cidade Inexistente' };
    const { service, repo } = daVenda();
    const previa = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(previa.ok).toBe(false);
    expect(previa.faltantes).toEqual([expect.stringMatching(/falta o bairro/), expect.stringMatching(/tabela de municípios/)]);
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.createSent).not.toHaveBeenCalled();
  });

  it('Simples com ISS pelo SN: retida exige a alíquota (E0621/E0628) e a envia sem o fator da transição', async () => {
    const simples = { regimeTributario: 'SIMPLES', regApTribSN: 1, pTotTribSNCent: 400 };
    const semAliquota = await daVenda({ ...simples, issAliquotaBp: null }).service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(semAliquota.faltantes).toEqual([expect.stringMatching(/exige a alíquota do ISS/)]);
    expect((await infDaPrevia({ ...simples, issAliquotaBp: 200 })).valores.trib.tribMun.pAliq).toBe('2.00');
    // Tomador CPF: sem retenção, a alíquota volta a ser proibida (E0625/E0631).
    cliente = { name: 'Cliente', taxId: '11144477735' };
    expect((await infDaPrevia({ ...simples, issAliquotaBp: 200 })).valores.trib.tribMun.pAliq).toBeUndefined();
  });

  it.each([[true, 2], [false, 1]])('reenvio: a remontagem segue o perfil atual (retenção ligada: %s ⇒ tpRetISSQN %s)', async (issRetidoTomadorPj, esperado) => {
    const r = await daVenda({ issRetidoTomadorPj }).service.reassembleGroupForReenvio(SCOPE, SALE_ID, 'NFSE', '060101', 'homologacao', SALE_ID);
    expect(r.payload.infDPS.valores.trib.tribMun.tpRetISSQN).toBe(esperado);
    expect(r.payload.infDPS.toma?.end).toEqual(issRetidoTomadorPj ? END : undefined);
  });

  describe('item 25 (P2): alíquota do ISS retido diferente da calculada', () => {
    const SIMPLES = { regimeTributario: 'SIMPLES', regApTribSN: 1, pTotTribSNCent: 400, issAliquotaBp: 500 };
    const MOTIVO = { motivo: 'orientação do contador por escrito' };
    const montar = () => {
      const m = daVenda(SIMPLES);
      m.service.setIssRetidoAliquota(new IssRetidoAliquotaService(async () =>
        ({ regra: 'NORMAL', mesReferencia: '2026-10', atividades: [{ natureza: 'SERVICO', cTribNac: '060101', issRetencao: '3.4320' }] }) as never));
      return m;
    };
    const daLiberacao = (audit: { append: jest.Mock }) => audit.append.mock.calls.map((c) => c[2]).filter((e) => e.eventType === 'dfe.iss_rate_override');

    it('prévia mostra as duas alíquotas; sem liberação não sai número nem documento', async () => {
      const { service, repo } = montar();
      const previa = await service.preview(SCOPE, SALE_ID, 'NFSE');
      expect(previa.ok).toBe(true);
      expect(previa.divergenciasAliquotaIss).toEqual([expect.objectContaining({ aliquotaNota: '5.00', aliquotaEfetiva: '3.4320', mesReferencia: '2026-10' })]);
      await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toMatchObject({ errorCode: 'ISS_RETIDO_ALIQUOTA_DIVERGENTE' });
      expect(repo.nextNumber).not.toHaveBeenCalled();
      expect(repo.createSent).not.toHaveBeenCalled();
    });

    it('com motivo a nota sai com a alíquota do cadastro e a trilha guarda os dois números e o motivo', async () => {
      const { service, repo, auditService } = montar();
      await service.emit(SCOPE, SALE_ID, 'NFSE', MOTIVO);
      const gravado = repo.createSent.mock.calls[0][1] as { payloadJson: string };
      expect((JSON.parse(gravado.payloadJson) as DpsPayload).infDPS.valores.trib.tribMun.pAliq).toBe('5.00');
      expect(daLiberacao(auditService as never)).toEqual([
        expect.objectContaining({ payload: expect.objectContaining({ attemptNo: 1, aliquotaNota: '5.00', aliquotaEfetiva: '3.4320', reason: MOTIVO.motivo }) }),
      ]);
    });

    it('remontagem do reenvio passa pela mesma conferência e devolve a liberação', async () => {
      const { service } = montar();
      const remontar = (l?: typeof MOTIVO) => service.reassembleGroupForReenvio(SCOPE, SALE_ID, 'NFSE', '060101', 'homologacao', SALE_ID, l);
      await expect(remontar()).rejects.toMatchObject({ errorCode: 'ISS_RETIDO_ALIQUOTA_DIVERGENTE' });
      expect((await remontar(MOTIVO)).aliquotaIssLiberada).toMatchObject({ aliquotaNota: '5.00', motivo: MOTIVO.motivo });
    });
  });

  it('item 25: saldo de pacote vencido com ISS retido fica bloqueado; sem retenção (CPF) segue emitindo', async () => {
    const retida = doSaldo();
    await expect(retida.service.emitPackageExpiry(SCOPE, KEY)).rejects.toThrow(/nota de pacote com ISS retido/);
    expect(retida.repo.nextNumber).not.toHaveBeenCalled();
    expect(retida.repo.createSent).not.toHaveBeenCalled();
    cliente = { name: 'Cliente', taxId: '11144477735' };
    const comum = doSaldo();
    expect(await comum.service.emitPackageExpiry(SCOPE, KEY)).toBe('emitted');
    expect((comum.repo.createSent.mock.calls[0][1] as { tpRetISSQN: number }).tpRetISSQN).toBe(1);
  });

  it('item 25: pacote com nota na venda e ISS retido fica bloqueado; perfil desligado ou CPF não trava', async () => {
    findRowsByFieldValue.mockResolvedValue([{ data: { packageId: 'pkg-1', type: 'Package', quantity: 1, unitPrice: 200 } }]);
    const doPacote = (issRetidoTomadorPj: boolean) =>
      makeService({
        fiscalProfile: baseFiscalProfileView({ ...CONTAS_ISS, issRetidoTomadorPj, pacoteFatoGerador: 'VENDA', pacoteCTribNac: '060101', pacoteCNBS: null }),
        ledgerPostings: [{ accountId: 'acc-1.1.2.01', debitCents: 20000n, creditCents: 0n }],
        anchorSourceType: 'sale.package.sold',
      });
    const { service, repo } = doPacote(true);
    expect((await service.preview(SCOPE, SALE_ID, 'NFSE')).faltantes).toEqual([expect.stringMatching(/nota de pacote com ISS retido/)]);
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/emissao_bloqueada/);
    expect(repo.nextNumber).not.toHaveBeenCalled();
    expect(repo.createSent).not.toHaveBeenCalled();
    expect((await doPacote(false).service.preview(SCOPE, SALE_ID, 'NFSE')).ok).toBe(true);
    cliente = { name: 'Cliente', taxId: '11144477735' };
    expect((await doPacote(true).service.preview(SCOPE, SALE_ID, 'NFSE')).ok).toBe(true);
  });
});

describe('FiscalDocumentEmissionService — Id da DPS [102] (GAP-MAP: tpInsc do Id)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
  });

  // Anexo I v1.01, aba LEIAUTE, linha 102: "Tipo de inscrição Federal = 1 / CPF …; = 2 / CNPJ".
  // Spec X10b (BE-INCR-DFE-brief.md §1 [102]): "DPS" + cLocEmi(7) + "2" + CNPJ(14) + serie(5) + nDPS(15).
  it('emitente CNPJ: o tipo de inscrição do Id é 2 (CNPJ), não 1 (CPF)', async () => {
    const { service } = makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    const id = (result.payloads as DpsPayload[])[0].infDPS.id;
    expect({ tpInsc: id.slice(10, 11), id }).toEqual({
      tpInsc: '2',
      id: 'DPS' + '3550308' + '2' + '11222333000181' + '00001' + '0'.repeat(15),
    });
  });
});

describe('FiscalDocumentEmissionService — tpAmb [103] = ambiente do documento (BE-INCR-DFE-TPAMB itens 1-4)', () => {
  function setup(partner: 'manual' | 'null' | '', ambiente: 'producao' | 'homologacao' | '') {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    process.env = { ...process.env, DFE_PARTNER: partner, DFE_PARTNER_ENV: ambiente, NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    // Dois cTribNac distintos → dois grupos: a prévia precisa acertar TODOS os payloads (item 4).
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
      { data: { serviceId: 'srv-B', type: 'Service', description: 'Escova', quantity: 1, unitPrice: 100 } },
    ]);
    return makeService({
      serviceProfiles: {
        'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null },
        'srv-B': { cTribNac: '060201', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null },
      },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 20000n }],
    });
  }

  function createSentArgs(repo: ReturnType<typeof makeService>['repo']) {
    return (repo.createSent.mock.calls as unknown as Array<[unknown, { ambiente: string; payloadJson: string }]>).map((c) => c[1]);
  }

  it('item 1 — emissão em homologacao (null): createSent grava tpAmb 2 junto de ambiente homologacao, e a porta recebe tpAmb 2', async () => {
    const { service, repo } = setup('null', 'homologacao');
    const emitir = jest.spyOn(NullEmissor.prototype, 'emitir');
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    const gravados = createSentArgs(repo).map((d) => ({ ambiente: d.ambiente, tpAmb: JSON.parse(d.payloadJson).infDPS.tpAmb }));
    const enviados = emitir.mock.calls.map((c) => ({ ambiente: c[0].ambiente, tpAmb: (c[0].payload as { infDPS: { tpAmb: number } }).infDPS.tpAmb }));
    expect({ gravados, enviados }).toEqual({
      gravados: [{ ambiente: 'homologacao', tpAmb: 2 }, { ambiente: 'homologacao', tpAmb: 2 }],
      enviados: [{ ambiente: 'homologacao', tpAmb: 2 }, { ambiente: 'homologacao', tpAmb: 2 }],
    });
  });

  it('item 2 — controle: emissão em producao (null) grava e envia tpAmb 1', async () => {
    const { service, repo } = setup('null', 'producao');
    const emitir = jest.spyOn(NullEmissor.prototype, 'emitir');
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    const gravados = createSentArgs(repo).map((d) => ({ ambiente: d.ambiente, tpAmb: JSON.parse(d.payloadJson).infDPS.tpAmb }));
    const enviados = emitir.mock.calls.map((c) => (c[0].payload as { infDPS: { tpAmb: number } }).infDPS.tpAmb);
    expect({ gravados, enviados }).toEqual({
      gravados: [{ ambiente: 'producao', tpAmb: 1 }, { ambiente: 'producao', tpAmb: 1 }],
      enviados: [1, 1],
    });
  });

  it('item 3 — modo manual em homologacao: a DPS gravada e a ficha mostram tpAmb 2', async () => {
    const { service, repo } = setup('manual', 'homologacao');
    const views = await service.emit(SCOPE, SALE_ID, 'NFSE');
    const createdDocs = await Promise.all(
      (repo.createSent.mock.results as Array<{ value: Promise<Record<string, unknown>> }>).map((r) => r.value),
    );
    repo.findById.mockImplementation(async (_s: unknown, id: string) => createdDocs.find((d) => d.id === id) ?? null);
    const gravados = createSentArgs(repo).map((d) => JSON.parse(d.payloadJson).infDPS.tpAmb);
    const fichas = await Promise.all(views.map((v) => service.ficha(SCOPE, v.id)));
    expect({ gravados, ficha: fichas.map((f) => (f.payload as { infDPS: { tpAmb: number } }).infDPS.tpAmb) }).toEqual({
      gravados: [2, 2],
      ficha: [2, 2],
    });
  });

  it('item 4 — prévia em homologacao: todo payload sai com tpAmb 2', async () => {
    const { service } = setup('null', 'homologacao');
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    expect((result.payloads as DpsPayload[]).map((p) => p.infDPS.tpAmb)).toEqual([2, 2]);
  });

  it('item 4 — prévia com porta desabilitada: ok=false, nenhum payload montado (nenhum tpAmb "neutro")', async () => {
    const { service } = setup('', '');
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(false);
    expect((result.payloads as DpsPayload[])).toEqual([]);
  });

  it('item 7 (F-AMB-3 a) — tpAmb adulterado na montagem: emit lança dfe_tpamb_invariant e createSent nunca é chamado', async () => {
    const { service, repo } = setup('null', 'homologacao');
    type Assembled = { groups: Array<{ payload: { infDPS: { tpAmb: number } } }> };
    const internals = service as unknown as { assemble: (...args: unknown[]) => Promise<Assembled> };
    const original = internals.assemble.bind(service);
    jest.spyOn(internals, 'assemble').mockImplementation(async (...args: unknown[]) => {
      const assembled = await original(...args);
      for (const g of assembled.groups) g.payload.infDPS.tpAmb = 1; // um 3º caminho de montagem que errasse o tpAmb
      return assembled;
    });
    await expect(service.emit(SCOPE, SALE_ID, 'NFSE')).rejects.toThrow(/dfe_tpamb_invariant/);
    expect(repo.createSent).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentEmissionService — modo manual (BE-INCR-DFE-MANUAL item 8, F-MAN-4 a)', () => {
  function setup(partner: 'manual' | 'null') {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: partner, DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: todayDateOnly() } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
    return makeService({
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: '126021000', cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
  }

  it('o portal numera: a sequência local NÃO é consumida e a DPS sai sem id/serie/nDPS', async () => {
    const { service, repo } = setup('manual');
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    expect(repo.nextNumber).not.toHaveBeenCalled();
    const data = repo.createSent.mock.calls[0][1] as { numero: bigint | null; payloadJson: string };
    expect(data.numero).toBeNull();
    const infDPS = JSON.parse(data.payloadJson).infDPS;
    expect(infDPS).not.toHaveProperty('id');
    expect(infDPS).not.toHaveProperty('serie');
    expect(infDPS).not.toHaveProperty('nDPS');
    expect(infDPS.prest.CNPJ).toBe('11222333000181'); // o resto da DPS continua lá
  });

  it('contraprova: com numeração local (NullEmissor) a sequência é consumida e a DPS sai numerada', async () => {
    const { service, repo } = setup('null');
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    expect(repo.nextNumber).toHaveBeenCalledTimes(1);
    const data = repo.createSent.mock.calls[0][1] as { payloadJson: string };
    expect(JSON.parse(data.payloadJson).infDPS.nDPS).toBe(1);
  });

  // GAP-MAP "DPS — `id` [102] nunca refeito com o `nDPS` real" — teste-guarda (sessao-instrumentacao, 07/10).
  it('GAP-MAP id [102]: com numeração local, os 15 últimos dígitos do id são o nDPS consumido da sequência', async () => {
    const { service, repo } = setup('null');
    await service.emit(SCOPE, SALE_ID, 'NFSE');
    const data = repo.createSent.mock.calls[0][1] as { payloadJson: string };
    const infDPS = JSON.parse(data.payloadJson).infDPS as { id: string; nDPS: number };
    expect(infDPS.id.slice(-15)).toBe(String(infDPS.nDPS).padStart(15, '0'));
  });
});


describe('FiscalDocumentEmissionService — pendências do status divergente e ficha (BE-INCR-DFE-MANUAL F-MAN-2 c, item 14)', () => {
  function docRow(status: string) {
    return {
      id: 'doc-m', kind: 'NFSE', status, saleId: SALE_ID, cTribNac: '060101', anchorEntryId: ANCHOR_ID, ambiente: 'producao',
      partner: 'manual', partnerRef: 'doc-m:1', serie: 70001, numero: 15n, nNFSe: '42', chaveOuCodigo: 'X', dCompet: '2026-09-15',
      vServCents: 15000n, tpRetISSQN: 1, vIssCents: null, vIbsCents: null, vCbsCents: null, currentAttemptNo: 1,
      authorizedAt: new Date(), cancelledAt: null, errorsJson: null, sourceDocumentId: 'src-1',
      attempts: [{ attemptNo: 1, ref: 'doc-m:1', payloadJson: JSON.stringify({ versao: '1.01', infDPS: { dCompet: '2026-09-15' } }), sentAt: new Date(), resultStatus: 'AUTHORIZED' }],
    };
  }
  function setup(status: string, saleStatus: string) {
    jest.clearAllMocks();
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => (name === 'sales' ? SALES_TABLE : null));
    findDataById.mockResolvedValue({ id: SALE_ID, data: { status: saleStatus } });
    const s = makeService({});
    s.repo.findById.mockResolvedValue(docRow(status));
    s.repo.listBySale.mockResolvedValue([docRow(status)]);
    return s;
  }

  it('AUTHORIZED_DIVERGENT mostra a pendência releitura_divergente', async () => {
    const { service } = setup('AUTHORIZED_DIVERGENT', 'Finalized');
    expect((await service.getById(SCOPE, 'doc-m')).pendencias).toEqual(['releitura_divergente']);
  });

  it('venda cancelada com nota DIVERGENTE viva também acusa sale_cancelled_with_live_document (a nota existe no fisco)', async () => {
    const { service } = setup('AUTHORIZED_DIVERGENT', 'Cancelled');
    expect((await service.getById(SCOPE, 'doc-m')).pendencias).toEqual(['sale_cancelled_with_live_document', 'releitura_divergente']);
  });

  it('contraprova: AUTHORIZED sem divergência não tem pendência de releitura', async () => {
    const { service } = setup('AUTHORIZED', 'Finalized');
    expect((await service.getById(SCOPE, 'doc-m')).pendencias).toEqual([]);
  });

  it('ficha devolve a DPS CRUA da tentativa corrente', async () => {
    const { service } = setup('SENT', 'Finalized');
    expect(await service.ficha(SCOPE, 'doc-m')).toEqual({
      documentId: 'doc-m',
      status: 'SENT',
      currentAttemptNo: 1,
      payload: { versao: '1.01', infDPS: { dCompet: '2026-09-15' } },
    });
  });
});

// GAP-MAP L-PR2-1 / L-PR2-2 (achadas em 06/10 na verificação de browser do PR-2 do FE-INCR-DFE, PR #547).
// Testes-guarda: VERMELHOS até a sessão de correção. Autorização: dono em chat 06/10 ("Autorizo as duas").
describe('FiscalDocumentEmissionService — GAP-MAP L-PR2 (verificação de browser 06/10)', () => {
  const SRV = { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } };
  const POSTINGS = [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }];
  let saleDate: string;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    saleDate = todayDateOnly();
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date: saleDate } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([
      { data: { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 } },
    ]);
  });

  it('L-PR2-1: venda gravada pelo motor com date ISO UTC — infDPS.dCompet sai date-only com o dia escrito', async () => {
    // O motor DynamicTable grava `date` como ISO UTC (memória motor-grava-date-como-iso-utc): é isto que a venda
    // criada pela tela carrega. O dia escrito é o slice(0, 10). A fixture date-only das suítes acima escondia a lacuna.
    saleDate = '2026-10-06T00:00:00.000Z';
    const { service } = makeService({ serviceProfiles: SRV, ledgerPostings: POSTINGS });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.ok).toBe(true);
    // Hoje sai '2026-10-06T00:00:00.000Z' e o emit morre em DpsPayloadSchema ([108] /^\d{4}-\d{2}-\d{2}$/) → 400.
    expect((result.payloads as DpsPayload[])[0].infDPS.dCompet).toBe('2026-10-06');
  });

  it('L-PR2-2: reenvio de documento REJECTED remonta — o próprio rejeitado não conta como documento vivo', async () => {
    // findLiveBySale exclui só CANCELLED: o documento REJECTED que está sendo reenviado volta na lista.
    // (A emissão nova com documento SENT/REJECTED vivo continua bloqueada — teste 'já existe documento vivo…' acima.)
    const { service } = makeService({
      serviceProfiles: SRV,
      ledgerPostings: POSTINGS,
      liveDocs: [{ id: 'doc-rejeitado', status: 'REJECTED', cTribNac: '060101' }],
    });
    await expect(service.reassembleGroupForReenvio(SCOPE, SALE_ID, 'NFSE', '060101', 'homologacao')).resolves.toMatchObject({
      vServCents: 10000,
    });
  });
});

/**
 * ISS-TRANSICAO-IBS PR-2 itens 8–9 (BRIEF docs/accounting/BE-INCR-ISS-TRANSICAO-IBS-brief.md; F-ISS-1 a; L4). O fator
 * vem da semente (ISS_TRANSICAO 1000/2000/3000/4000, LC 116 art. 8º-B I–IV) e a data é o `dCompet` da DPS. P-ISS-3
 * (fold de 30/10, D-2026-10-30-TRIAGEM-CONTADOR; LC 214 art. 408 § 4º I e art. 10 §§ 3º–4º): pacote em VENDA ⇒ data da
 * venda; em CONSUMO ⇒ data da sessão. Competências literais, nada relativo a hoje (A4/A8). A pilha é a da prévia
 * (`preview`), que relê o `pAliq` do payload montado (A6, na camada do serviço).
 */
describe('FiscalDocumentEmissionService — pAliq na transição ISS → IBS (ISS-TRANSICAO-IBS PR-2 itens 8–9)', () => {
  // Relógio antes de 01/01/2027: depois disso a NFS-e do Simples sem IBS/CBS é recusada (models/nfseIbsCbsSimples.ts).
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-10T15:00:00Z'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  function vendaEm(date: string, linha: Record<string, unknown> = { serviceId: 'srv-A', type: 'Service', description: 'Corte', quantity: 1, unitPrice: 100 }) {
    jest.clearAllMocks();
    process.env = { ...process.env, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
    findTableByInternalName.mockImplementation(async (_u: string, name: string) => {
      if (name === 'sales') return SALES_TABLE;
      if (name === 'customers') return CUSTOMERS_TABLE;
      if (name === 'units') return UNITS_TABLE;
      if (name === 'saleItems') return ITEMS_TABLE;
      return null;
    });
    existsByIdInTable.mockResolvedValue(true);
    findDataById.mockImplementation(async (id: string) => {
      if (id === SALE_ID) return { id: SALE_ID, data: { status: 'Finalized', unitId: 'unit-1', customerId: CUSTOMER_ID, date } };
      if (id === CUSTOMER_ID) return { id: CUSTOMER_ID, data: { name: 'Cliente', taxId: '11144477735' } };
      if (id === 'unit-1') return { id: 'unit-1', data: { cnpj: '11222333000181' } };
      return null;
    });
    findRowsByFieldValue.mockResolvedValue([{ data: linha }]);
  }
  // Competência de 2027 em diante: a NFS-e do Simples sem IBS/CBS é recusada, então estes perfis informam o grupo.
  const COM_IBSCBS = { ibsCbsInformar: true, ibsCbsCst: '000', ibsCbsClassTrib: '000001' };
  async function pAliqEm(date: string, perfil: Record<string, unknown>, opts: { pacote?: boolean } = {}): Promise<string | undefined> {
    vendaEm(date, opts.pacote ? { packageId: 'pkg-1', type: 'Package', quantity: 1, unitPrice: 200 } : undefined);
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ pTotTribSNCent: 400, ...perfil }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: '126021000', cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: opts.pacote ? [{ accountId: 'acc-1.1.2.01', debitCents: 20000n, creditCents: 0n }] : [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
      ...(opts.pacote ? { anchorSourceType: 'sale.package.sold' } : {}),
    });
    const result = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(result.faltantes).toEqual([]);
    const payload = (result.payloads as DpsPayload[])[0];
    expect(payload.infDPS.dCompet).toBe(date);
    return (payload.infDPS.valores.trib.tribMun as { pAliq?: string }).pAliq;
  }

  it('item 8: regime normal com 5% — 2028-12-31 ⇒ 5.00; 2029-01-15 ⇒ 4.50 (500 × 9/10)', async () => {
    expect(await pAliqEm('2028-12-31', { regimeTributario: 'PRESUMIDO', issAliquotaBp: 500 })).toBe('5.00');
    expect(await pAliqEm('2029-01-15', { regimeTributario: 'PRESUMIDO', issAliquotaBp: 500 })).toBe('4.50');
  });

  it('A7: tabela de esperados 2028–2032 × alíquota municipal de 31/12/2028 (comparada inteira)', async () => {
    const datas = ['2028-12-31', '2029-01-01', '2030-06-30', '2031-12-31', '2032-12-31'];
    const tabela: Array<[number, string[]]> = [];
    for (const bp of [200, 500]) {
      const linha: string[] = [];
      for (const d of datas) linha.push((await pAliqEm(d, { regimeTributario: 'PRESUMIDO', issAliquotaBp: bp })) ?? '—');
      tabela.push([bp, linha]);
    }
    expect(tabela).toEqual([
      [200, ['2.00', '1.80', '1.60', '1.40', '1.20']],
      [500, ['5.00', '4.50', '4.00', '3.50', '3.00']],
    ]);
  });

  it('item 8 (dono, 06/11: "Aplica o fator"): Simples com ISS fora do DAS (regApTribSN 2/3) — pAliq é a alíquota municipal e leva o fator', async () => {
    // O ramo regApTribSN 1 com retenção (E0621/E0628: % do Anexo, sem fator) está no describe do F-DFE-14.
    expect(await pAliqEm('2028-12-31', { regimeTributario: 'SIMPLES', regApTribSN: 2, issAliquotaBp: 300, ...COM_IBSCBS })).toBe('3.00');
    expect(await pAliqEm('2029-01-15', { regimeTributario: 'SIMPLES', regApTribSN: 2, issAliquotaBp: 300, ...COM_IBSCBS })).toBe('2.70');
    expect(await pAliqEm('2032-12-31', { regimeTributario: 'SIMPLES', regApTribSN: 3, issAliquotaBp: 300, ...COM_IBSCBS })).toBe('1.80');
  });

  it('item 8 / A3: Simples com ISS fora do DAS em 2033 ⇒ prévia bloqueada com o IssExtintoError nomeado (achado 2 da revisão)', async () => {
    vendaEm('2033-01-10');
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ regimeTributario: 'SIMPLES', regApTribSN: 2, issAliquotaBp: 300, ...COM_IBSCBS }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: '126021000', cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const r = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['ISS extinto a partir de 01/01/2033 (LC 214 art. 543 IV): deixe a alíquota de ISS em branco (data 2033-01-10).']);
  });

  it('item 9 / A2 (P-ISS-3): pacote vendido em 2028-12 com pacoteFatoGerador=VENDA ⇒ lei de 2028 (5.00); sessão de 2029-01 em CONSUMO ⇒ 4.50', async () => {
    expect(await pAliqEm('2028-12-20', { regimeTributario: 'PRESUMIDO', issAliquotaBp: 500, pacoteFatoGerador: 'VENDA', pacoteCTribNac: '060101', pacoteCNBS: null }, { pacote: true })).toBe('5.00');
    expect(await pAliqEm('2029-01-10', { regimeTributario: 'PRESUMIDO', issAliquotaBp: 500, pacoteFatoGerador: 'CONSUMO' })).toBe('4.50');
  });

  it('A3: regime normal em 2033 com alíquota ⇒ prévia bloqueada com o IssExtintoError nomeado e a data (LC 214 art. 543 IV)', async () => {
    vendaEm('2033-01-10');
    const { service } = makeService({
      fiscalProfile: baseFiscalProfileView({ regimeTributario: 'PRESUMIDO', issAliquotaBp: 500 }),
      serviceProfiles: { 'srv-A': { cTribNac: '060101', cTribMun: null, cNBS: null, cIndOp: '030101', cLocPrestacao: null } },
      ledgerPostings: [{ accountId: 'acc-3.1', debitCents: 0n, creditCents: 10000n }],
    });
    const r = await service.preview(SCOPE, SALE_ID, 'NFSE');
    expect(r.ok).toBe(false);
    expect(r.faltantes).toEqual(['ISS extinto a partir de 01/01/2033 (LC 214 art. 543 IV): deixe a alíquota de ISS em branco (data 2033-01-10).']);
  });
});
