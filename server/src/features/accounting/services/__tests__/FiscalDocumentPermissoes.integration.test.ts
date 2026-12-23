/**
 * FE-INCR-NFCE EMENDA-1, BAL-57/58: o caixa (`sales.operate` + `fiscal.issue`) no nível do serviço, com os serviços, policies
 * e repositórios da factory sobre SQLite real (`--runInBand`). Sem rota: o gate só abre ao funcionário na UT-3.2.
 * A nota é semeada pelo repositório real; o que se prova é quem a alcança, e que o filtro por unidade mora na consulta.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { pushTestSchema, seedUnit } from '@test/helpers';
import type { Capability, TenantAccess } from '@/features/tenantAccess/public/tenantAccess.types';
import type { AccountingScope } from '@/features/accounting/models/AccountingScope';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { FiscalDocumentRepository } from '@/features/accounting/repositories/FiscalDocumentRepository';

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
});
