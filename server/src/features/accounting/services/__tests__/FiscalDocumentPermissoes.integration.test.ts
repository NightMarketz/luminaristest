/**
 * FE-INCR-NFCE EMENDA-1, BAL-57/58: o caixa (`sales.operate` + `fiscal.issue`) no nível do serviço, com os serviços, policies
 * e repositórios da factory sobre SQLite real (`--runInBand`). Sem rota: o gate só abre ao funcionário na UT-3.2.
 * A nota é semeada pelo repositório real; o que se prova é quem a alcança, e que o filtro por unidade mora na consulta.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { pushTestSchema, seedUnit } from '@test/helpers';
import type { Capability, TenantAccess } from '@/features/tenantAccess/public/tenantAccess.types';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { FiscalDocumentRepository, attemptRef } from '@/features/accounting/repositories/FiscalDocumentRepository';
import { NullEmissor } from '@/features/accounting/adapters/dfe/NullEmissor';
import { signNfseEventoForTest, signNfseForTest } from '@test/helpers/nfeSignature';

const DONO = 'u-perm';
const UNIT = 'unit-perm';
const OUTRA = 'unit-perm-outra';
const dono: AccountingScope = resolveAccountingScopeInternal({ userId: DONO }, UNIT);
const funcionario = (capabilities: Capability[], unitId = UNIT): AccountingScope => {
  const access: TenantAccess = { membershipId: 'm1', roleKeys: [], capabilities: new Set(capabilities), tableGrants: new Map(), unitIds: null };
  return { ...resolveAccountingScopeInternal({ userId: DONO }, unitId), actorUserId: 'ana', access };
};
const caixa = funcionario(['sales.operate', 'fiscal.issue']);
const semLeitura = funcionario(['sales.operate']);

const proibido = { statusCode: 403 };
const inexistente = { statusCode: 404 };

let docId: string;
let anexoId: string;

describe('NFC-e: quem alcança a nota, no serviço com banco real', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' } });
    await seedUnit({ userId: DONO, id: UNIT });
    await seedUnit({ userId: DONO, id: OUTRA });
    const doc = await new FiscalDocumentRepository().createSent(dono, {
      kind: 'NFCE', saleId: 'sale-perm', cTribNac: '', anchorEntryId: 'entry-x', ambiente: 'homologacao', partner: 'null',
      serie: 1, numero: 1n, dCompet: '2026-10-26', vServCents: 1000n, tpRetISSQN: 1, payloadJson: '{}',
    });
    docId = doc.id;
    const att = await prisma.documentAttachment.create({
      data: {
        userId: DONO, unitId: UNIT, targetType: 'FISCAL_DOCUMENT', targetId: doc.id, fileName: 'nota.xml',
        mimeType: 'application/xml', fileSize: 1, sha256: '0'.repeat(64), storageKey: 'nao-lido', uploadedById: DONO,
      },
    });
    anexoId = att.id;
    await prisma.fiscalDocument.update({ where: { id: doc.id }, data: { xmlAttachmentId: att.id } });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('caixa vê a nota da própria unidade: lista, detalhe e ficha, sem poder baixar o XML', async () => {
    const emission = getFactory().getFiscalDocumentEmissionService();
    expect((await emission.list(caixa, { saleId: 'sale-perm' })).map((d) => d.id)).toEqual([docId]);
    expect(await emission.getById(caixa, docId)).toMatchObject({ id: docId, podeBaixarXml: false });
    expect((await emission.ficha(caixa, docId)).documentId).toBe(docId);
    expect((await emission.getById(dono, docId)).podeBaixarXml).toBe(true);
  });

  it('nota de outra unidade: lista vazia e 404 no detalhe, na ficha e na impressão', async () => {
    const emission = getFactory().getFiscalDocumentEmissionService();
    const deOutra = funcionario(['sales.operate', 'fiscal.issue'], OUTRA);
    expect(await emission.list(deOutra, { saleId: 'sale-perm' })).toEqual([]);
    await expect(emission.getById(deOutra, docId)).rejects.toMatchObject(inexistente);
    await expect(emission.ficha(deOutra, docId)).rejects.toMatchObject(inexistente);
    await expect(getFactory().getDanfeService().gerar(deOutra, docId)).rejects.toMatchObject(inexistente);
  });

  it('sem fiscal.read e sem fiscal.issue: 403', async () => {
    const emission = getFactory().getFiscalDocumentEmissionService();
    await expect(emission.list(semLeitura, { saleId: 'sale-perm' })).rejects.toMatchObject(proibido);
    await expect(emission.getById(semLeitura, docId)).rejects.toMatchObject(proibido);
    await expect(emission.ficha(semLeitura, docId)).rejects.toMatchObject(proibido);
    await expect(getFactory().getDanfeService().gerar(semLeitura, docId)).rejects.toMatchObject(proibido);
  });

  it('caixa recebe 403 na apuração, no anexo XML, na inutilização e na configuração', async () => {
    const factory = getFactory();
    await expect(factory.getTaxAssessmentService().list(caixa, {} as never)).rejects.toMatchObject(proibido);
    await expect(factory.getDocumentAttachmentService().getForDownload(caixa, anexoId)).rejects.toMatchObject(proibido);
    await expect(factory.getFiscalNumberVoidService().pendentes(caixa, 'NFCE')).rejects.toMatchObject(proibido);
    await expect(factory.getFiscalNumberVoidService().inutilizar(caixa, { kind: 'NFCE' } as never)).rejects.toMatchObject(proibido);
    await expect(factory.getFiscalProfileService().get(caixa)).rejects.toMatchObject(proibido);
    await expect(factory.getProductFiscalProfileService().list(caixa)).rejects.toMatchObject(proibido);
  });

  it('caixa vê, liga e desliga a contingência', async () => {
    const contingencia = getFactory().getNfceContingenciaService();
    expect(await contingencia.listar(caixa)).toHaveLength(2);
    expect((await contingencia.definir(caixa, { ambiente: 'homologacao', ativa: false } as never)).ativa).toBe(false);
    await expect(contingencia.listar(semLeitura)).rejects.toMatchObject(proibido);
  });

  // EMENDA-1 §6.1, "Cancelar no prazo: Caixa ✓": a operação inteira, sem `accounting.post`.
  describe('caixa cancela a nota autorizada em produção', () => {
    const repo = new FiscalDocumentRepository();
    const chave = '7'.repeat(50);
    const envAntes = { ...process.env };

    afterEach(() => {
      process.env = { ...envAntes };
      NullEmissor.limparRoteiro();
    });

    async function autorizada(kind: 'NFCE' | 'NFSE', partner: string, numero: bigint) {
      const fonte = await prisma.sourceDocument.create({ data: { userId: DONO, unitId: UNIT, sourceType: 'dfe.nfse', externalRef: `ref-${numero}` } });
      const doc = await repo.createSent(dono, {
        kind, saleId: `sale-cancel-${numero}`, cTribNac: kind === 'NFSE' ? '060101' : '', anchorEntryId: 'entry-x', ambiente: 'producao',
        partner, serie: 1, numero, dCompet: '2026-10-26', vServCents: 1000n, tpRetISSQN: 1, payloadJson: '{}',
      });
      await repo.transition(dono, doc.id, {
        status: 'AUTHORIZED', partnerRef: attemptRef(doc.id, 1), chaveOuCodigo: chave, authorizedAt: new Date(), sourceDocumentId: fonte.id,
      });
      return { id: doc.id, fonteId: fonte.id };
    }

    const aposentada = async (id: string) => (await prisma.sourceDocument.findUniqueOrThrow({ where: { id } })).deletedAt !== null;

    it('pelo fisco: nota CANCELLED e documento fonte aposentado', async () => {
      process.env.DFE_PARTNER_NFCE = 'null';
      process.env.DFE_PARTNER_ENV_NFCE = 'producao';
      const { id, fonteId } = await autorizada('NFCE', 'null', 2n);
      NullEmissor.programarCancelamento(attemptRef(id, 1), { status: 'CANCELLED', errors: [] });

      const view = await getFactory().getFiscalDocumentLifecycleService().cancelar(caixa, id, { xJust: 'venda desfeita a pedido do cliente' });

      expect(view.status).toBe('CANCELLED');
      expect(await aposentada(fonteId)).toBe(true);
    });

    it('registro manual: CANCELLED, fonte aposentada e XML do evento anexado', async () => {
      process.env.DFE_PARTNER_NFSE = 'manual';
      process.env.DFE_PARTNER_ENV_NFSE = 'producao';
      const { id, fonteId } = await autorizada('NFSE', 'manual', 3n);
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?><evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01">' +
        `<infEvento Id="EVT${'1'.repeat(59)}"><verAplic>SefinNac</verAplic><ambGer>2</ambGer><nSeqEvento>001</nSeqEvento>` +
        '<dhProc>2026-09-16T10:00:00-03:00</dhProc><nDFSe>88</nDFSe><pedRegEvento versao="1.01">' +
        `<infPedReg Id="PRE${'2'.repeat(56)}"><tpAmb>1</tpAmb><verAplic>EmissorWeb</verAplic>` +
        '<dhEvento>2026-09-16T09:59:00-03:00</dhEvento><CNPJAutor>11222333000181</CNPJAutor>' +
        `<chNFSe>${chave}</chNFSe><e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo>` +
        '<xMotivo>valor digitado errado no portal</xMotivo></e101101></infPedReg></pedRegEvento></infEvento></evento>';

      const view = await getFactory()
        .getFiscalDocumentLifecycleService()
        .cancelamentoManual(caixa, id, { cMotivo: 1, xMotivo: 'valor digitado errado no portal' }, Buffer.from(signNfseEventoForTest(xml)));

      expect(view.status).toBe('CANCELLED');
      expect(await aposentada(fonteId)).toBe(true);
      expect((await repo.findById(dono, id))!.cancelEventAttachmentId).toEqual(expect.any(String));
    });

    it('anexar fora do cancelamento continua exigindo permissão contábil', async () => {
      const entrada = { targetType: 'FISCAL_DOCUMENT' as const, targetId: docId, fileName: 'x.xml', mimeType: 'application/xml', buffer: Buffer.from('<x/>') };
      await expect(getFactory().getDocumentAttachmentService().upload(caixa, entrada)).rejects.toMatchObject(proibido);
      await expect(
        getFactory().getDocumentAttachmentService().upload(caixa, { ...entrada, targetType: 'JOURNAL_ENTRY' }, { provaDeCancelamento: true }),
      ).rejects.toMatchObject(proibido);
    });

    it('sem fiscal.issue: 403 e nada muda', async () => {
      process.env.DFE_PARTNER_NFCE = 'null';
      process.env.DFE_PARTNER_ENV_NFCE = 'producao';
      const { id, fonteId } = await autorizada('NFCE', 'null', 4n);

      await expect(getFactory().getFiscalDocumentLifecycleService().cancelar(semLeitura, id, { xJust: 'venda desfeita a pedido do cliente' })).rejects.toMatchObject(proibido);

      expect((await repo.findById(dono, id))!.status).toBe('AUTHORIZED');
      expect(await aposentada(fonteId)).toBe(false);
    });
  });
});
