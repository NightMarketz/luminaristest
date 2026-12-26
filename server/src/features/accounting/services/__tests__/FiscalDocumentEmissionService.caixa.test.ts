// Tabelas do motor lidas pela montagem, pela factory (mesmo padrão dos testes de emissão).
const findTableByInternalName = jest.fn();
const findDataById = jest.fn();
const findRowsByFieldValue = jest.fn();

jest.mock('../../../../lib/factory', () => ({
  __esModule: true,
  getFactory: () => ({
    getDynamicTableRepository: () => ({
      findTableByInternalName,
      findDataById,
      findRowsByFieldValue,
      existsByIdInTable: async () => true,
    }),
  }),
}));

import { legalParamsSemente } from '@test/helpers/legalParams';
import type { Capability, TenantAccess } from '../../../tenantAccess/public/tenantAccess.types';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import { AccountingPolicy } from '../../policies/AccountingPolicy';
import { DanfeService } from '../DanfeService';
import { DocumentAttachmentService } from '../DocumentAttachmentService';
import { FiscalDocumentEmissionService } from '../FiscalDocumentEmissionService';
import { FiscalNumberVoidService } from '../FiscalNumberVoidService';
import { FiscalProfileService } from '../FiscalProfileService';
import { NfceContingenciaService } from '../NfceContingenciaService';
import { ProductFiscalProfileService } from '../../paises/br/services/ProductFiscalProfileService';
import { ServiceFiscalProfileService } from '../../paises/br/services/ServiceFiscalProfileService';

/**
 * FE-INCR-NFCE EMENDA-1, BAL-54/56/57/58: o caixa (`sales.operate` + `fiscal.issue`) no nível do serviço, com a policy e os
 * serviços de perfil reais. A prova por rota vem com a UT-3.2, quando o gate abrir ao funcionário.
 */
const OWNER: AccountingScope = { ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1', ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };
const member = (...capabilities: Capability[]): AccountingScope => {
  const access: TenantAccess = { membershipId: 'm1', roleKeys: [], capabilities: new Set(capabilities), tableGrants: new Map(), unitIds: null };
  return { ...OWNER, actorUserId: 'ana', access };
};
const CAIXA = member('sales.operate', 'fiscal.issue');
const SEM_CAPACIDADE = member();

const perfil = {
  unitId: 'unit-1', regimeTributario: 'SIMPLES', codMun: '3550308', inscricaoEstadual: '111222333444', razaoSocial: 'Salao Exemplo Ltda',
  enderLogradouro: 'Rua Exemplo', enderNumero: '100', enderComplemento: null, enderBairro: 'Centro', enderMunicipio: 'Sao Paulo',
  enderCep: '01001000', nfeSerie: 1, nfceSerie: 3, dpsSerie: 1, partnerAccountRef: null, icmsContribuinte: false, pisCofinsRegime: 'SIMPLES', updatedAt: new Date('2026-10-26T00:00:00Z'),
};
const perfilProduto = {
  productRef: 'prod-1', ncm: '33051000', cest: null, origem: 0, cfopPadrao: '5102', csosn: '102', cstIcms: null, uCom: 'UN', cEan: 'SEM GTIN',
  cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null, updatedAt: new Date('2026-10-26T00:00:00Z'),
};

function montar() {
  findTableByInternalName.mockImplementation(async (_u: string, name: string) => ({ id: `tbl-${name}` }));
  findRowsByFieldValue.mockResolvedValue([{ id: 'item-1', data: { productId: 'prod-1', type: 'Product', quantity: 2, unitPrice: 30 } }]);
  findDataById.mockImplementation(async (id: string) => {
    if (id === 'sale-1') return { id, data: { status: 'Finalized', customerId: 'cust-1', paymentMethod: 'Pix', date: '2026-10-26' } };
    if (id === 'cust-1') return { id, data: { name: 'Maria Cliente', taxId: '11144477735' } };
    if (id === 'unit-1') return { id, data: { cnpj: '11222333000181' } };
    return { id, data: { name: `Produto ${id}` } };
  });

  const docs: Array<Record<string, any>> = [];
  const daUnidade = (s: AccountingScope) => docs.filter((d) => d.unitId === s.unitId);
  const docRepo = {
    findLiveBySale: async () => [],
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
    nextNumber: async () => 1n,
    createSent: async (s: AccountingScope, data: Record<string, unknown>) => {
      const doc = {
        id: 'doc-1', unitId: s.unitId, ...data, status: 'SENT', currentAttemptNo: 1, errorsJson: null, authorizedAt: null, cancelledAt: null, sourceDocumentId: null,
        attempts: [{ attemptNo: 1, ref: 'doc-1:1', payloadJson: data.payloadJson as string, sentAt: new Date(), resultStatus: null }],
      };
      docs.push(doc);
      return doc;
    },
    transition: async () => undefined,
    listBySale: async (s: AccountingScope) => daUnidade(s),
    listByStatus: async (s: AccountingScope) => daUnidade(s),
    findById: async (s: AccountingScope, id: string) => daUnidade(s).find((d) => d.id === id) ?? null,
  };

  const policy = new AccountingPolicy();
  const audit = { append: jest.fn() } as never;
  const accountRepo = { findByCode: async (_s: unknown, code: string) => ({ id: `acc-${code}`, code }) } as never;
  const fiscalProfiles = new FiscalProfileService(
    { findByScope: async () => perfil } as never,
    accountRepo,
    policy,
    audit,
    { findByYear: async () => null, findLatestUpToYear: async () => null } as never,
    null as never,
    null as never,
    legalParamsSemente,
  );
  const serviceProfiles = new ServiceFiscalProfileService({ findByServiceRef: async () => null } as never, policy, audit, legalParamsSemente, { findByScope: async () => null } as never);
  const productProfiles = new ProductFiscalProfileService({ listByOwner: async () => [perfilProduto] } as never, policy, audit);
  const emission = new FiscalDocumentEmissionService(
    docRepo as never,
    accountRepo,
    { findBySource: async () => ({ id: 'entry-1', postings: [{ accountId: 'acc-3.3', debitCents: 0n, creditCents: 6000n }] }) } as never,
    fiscalProfiles,
    serviceProfiles,
    policy,
    audit,
    legalParamsSemente,
    productProfiles,
  );
  const estado = { findEstado: async () => null, runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}), desligar: async () => false };
  const contingencia = new (NfceContingenciaService as any)(estado, docRepo, emission, {}, policy, audit) as NfceContingenciaService;
  const voids = new FiscalNumberVoidService(docRepo as never, null as never, fiscalProfiles, policy, audit, legalParamsSemente);
  const attachments = new DocumentAttachmentService(null as never, policy, audit, null as never, null as never, null as never);
  const danfe = new DanfeService(docRepo as never, null as never, policy, legalParamsSemente);
  return { danfe, emission, fiscalProfiles, serviceProfiles, productProfiles, contingencia, voids, attachments };
}

const proibido = { statusCode: 403 };
const inexistente = { statusCode: 404 };

describe('NFC-e: permissões por método no serviço', () => {
  const OLD_ENV = process.env;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-10-26T15:00:00Z'));
    process.env = { ...OLD_ENV, DFE_PARTNER: 'null', DFE_PARTNER_ENV: 'homologacao', NODE_ENV: 'test' };
  });
  afterEach(() => jest.useRealTimers());
  afterAll(() => {
    process.env = OLD_ENV;
  });

  it.each([['caixa', CAIXA, false], ['dono', OWNER, true]] as const)('%s emite, lista e vê detalhe e ficha', async (_nome, scope, baixaXml) => {
    const { emission } = montar();
    const [doc] = await emission.emit(scope, 'sale-1', 'NFCE');
    expect(doc.podeBaixarXml).toBe(baixaXml);
    expect((await emission.list(scope, { saleId: 'sale-1' })).map((d) => d.id)).toEqual(['doc-1']);
    expect((await emission.getById(scope, 'doc-1')).podeBaixarXml).toBe(baixaXml);
    expect((await emission.ficha(scope, 'doc-1')).documentId).toBe('doc-1');
  });

  it('sem a capacidade: nada de emitir nem de ler', async () => {
    const { emission, contingencia } = montar();
    await expect(emission.preview(SEM_CAPACIDADE, 'sale-1', 'NFCE')).rejects.toMatchObject(proibido);
    await expect(emission.emit(SEM_CAPACIDADE, 'sale-1', 'NFCE')).rejects.toMatchObject(proibido);
    await expect(emission.list(SEM_CAPACIDADE, { saleId: 'sale-1' })).rejects.toMatchObject(proibido);
    await expect(emission.getById(SEM_CAPACIDADE, 'doc-1')).rejects.toMatchObject(proibido);
    await expect(emission.ficha(SEM_CAPACIDADE, 'doc-1')).rejects.toMatchObject(proibido);
    await expect(contingencia.listar(SEM_CAPACIDADE)).rejects.toMatchObject(proibido);
    await expect(contingencia.definir(SEM_CAPACIDADE, { ambiente: 'homologacao', ativa: false } as never)).rejects.toMatchObject(proibido);
  });

  it('nota de outra unidade responde 404 no detalhe e na ficha', async () => {
    const { emission } = montar();
    await emission.emit(CAIXA, 'sale-1', 'NFCE');
    const outra = { ...CAIXA, unitId: 'unit-2' };
    await expect(emission.getById(outra, 'doc-1')).rejects.toMatchObject(inexistente);
    await expect(emission.ficha(outra, 'doc-1')).rejects.toMatchObject(inexistente);
  });

  it('impressão: o caixa passa pela permissão (NFC-e responde 422), o resto não', async () => {
    const { emission, danfe } = montar();
    await emission.emit(CAIXA, 'sale-1', 'NFCE');
    await expect(danfe.gerar(CAIXA, 'doc-1')).rejects.toMatchObject({ statusCode: 422, errorCode: 'DANFE_NFCE_NO_FE' });
    await expect(danfe.gerar(SEM_CAPACIDADE, 'doc-1')).rejects.toMatchObject(proibido);
    await expect(danfe.gerar({ ...CAIXA, unitId: 'unit-2' }, 'doc-1')).rejects.toMatchObject(inexistente);
  });

  it('caixa vê e desliga a contingência', async () => {
    const { contingencia } = montar();
    expect(await contingencia.listar(CAIXA)).toHaveLength(2);
    expect((await contingencia.definir(CAIXA, { ambiente: 'homologacao', ativa: false } as never)).ativa).toBe(false);
  });

  it('caixa não baixa o XML, não inutiliza, não vê pendências nem lê os perfis', async () => {
    const { attachments, voids, fiscalProfiles, serviceProfiles, productProfiles } = montar();
    await expect(attachments.getForDownload(CAIXA, 'anexo-1')).rejects.toMatchObject(proibido);
    await expect(voids.inutilizar(CAIXA, { kind: 'NFCE' } as never)).rejects.toMatchObject(proibido);
    await expect(voids.pendentes(CAIXA, 'NFCE')).rejects.toMatchObject(proibido);
    await expect(fiscalProfiles.get(CAIXA)).rejects.toMatchObject(proibido);
    await expect(serviceProfiles.get(CAIXA, 'srv-1')).rejects.toMatchObject(proibido);
    await expect(productProfiles.list(CAIXA)).rejects.toMatchObject(proibido);
  });
});
