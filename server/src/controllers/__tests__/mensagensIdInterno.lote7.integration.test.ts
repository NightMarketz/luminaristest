/**
 * FIX-TESTES item 5, lote 7 (BRIEF `docs/accounting/FIX-MENSAGENS-ID-INTERNO-brief.md`; inventário
 * `docs/operating-manual/MENSAGENS-ID-INTERNO-2026-11-05.md`). A mensagem que o operador lê nomeia o registro pelo rótulo
 * (F-MSG-2 a1), nunca pelo cuid. Um caso por site do lote 7: atribuição de contador, sugestão de economia (aceite e
 * rejeição), unidade sem kit, documento fiscal com a mesma chave (pré-checagem e dentro da transação), benefício municipal
 * de ISS, perfil de retenção e, no complemento, vigência do sócio.
 *
 * A chave da nota é procurada na empresa inteira: documento de outra unidade sai só como "outro documento".
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { ApplicationFactory } from '@/lib/factory';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { signNfseForTest } from '@test/helpers/nfeSignature';
import { legalParamsSemente } from '@test/helpers/legalParams';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { FiscalDocumentRepository } from '@/features/accounting/repositories/FiscalDocumentRepository';
import { FiscalDocumentEmissionService } from '@/features/accounting/services/FiscalDocumentEmissionService';
import { FiscalDocumentLifecycleService } from '@/features/accounting/services/FiscalDocumentLifecycleService';

const app = makeApp();
type U = { id: string; username: string };
const CHAVE = '35503082211222333000181000000000004226091234567890';

/** Status certo, a mensagem contém o rótulo e não contém nenhum dos ids. A `msg` vai no objeto para o diff mostrá-la. */
function nomeiaSemId(res: { status: number; body: { message?: unknown } }, status: number, rotulo: string, ...ids: string[]) {
  const msg = String(res.body.message);
  expect({ status: res.status, nomeiaRotulo: msg.includes(rotulo), idNaMensagem: ids.filter((id) => msg.includes(id)), msg }).toEqual({
    status,
    nomeiaRotulo: true,
    idNaMensagem: [],
    msg,
  });
}
/** Recusa de serviço no mesmo formato da resposta HTTP. */
const recusa = async (p: Promise<unknown>) => {
  const { statusCode, message } = (await p.then(
    () => ({ statusCode: 200, message: 'não recusou' }),
    (e: unknown) => e,
  )) as { statusCode: number; message: string };
  return { status: statusCode, body: { message } };
};

const usuario = (tag: string): Promise<U> =>
  prisma.user.create({ data: { name: tag, username: `msg-l7-${tag}`, email: `msg-l7-${tag}@test.local`, password: 'x', role: 'USER' } });

async function unidade(tag: string, name?: string): Promise<{ dono: U; unitId: string }> {
  const dono = await usuario(tag);
  const unitId = `unit-l7-${tag}`;
  await seedUnit({ userId: dono.id, id: unitId, ...(name ? { name } : {}) });
  return { dono, unitId };
}

/** Contador ligado à unidade. `over` monta o estado do caso (encerrada, convite nunca aceito). */
async function comContador(tag: string, over: Record<string, unknown> = {}) {
  const { dono, unitId } = await unidade(tag);
  const contador = await usuario(`${tag}-cont`);
  const contato = await prisma.accountingContact.create({
    data: { userId: dono.id, unitId, name: 'Maria Contadora', email: `${tag}@cont.local`, cpf: '52998224725', crcNumber: 'SP-123456/O-1', crcUf: 'SP' },
  });
  const atribuicao = await prisma.accountantAssignment.create({
    data: {
      userId: dono.id, unitId, accountantUserId: contador.id, accountingContactId: contato.id, crcNumber: 'SP-123456/O-1', crcUf: 'SP',
      createdById: dono.id, status: 'ACTIVE', activeSlot: 'ACTIVE', ...over,
    },
  });
  return { dono, unitId, contador, contato, atribuicao };
}

describe('FIX-MENSAGENS-ID-INTERNO lote 7 — atribuição, sugestão, unidade, documento, benefício e perfil pelo rótulo, nunca pelo cuid', () => {
  beforeAll(() => pushTestSchema(), 120000);
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => prisma.$disconnect());

  it('atribuição de contador já encerrada ⇒ nome do contador + data de início (ou do convite, se nunca aceita)', async () => {
    const encerrar = (dono: U, id: string) => request(app).post(`/api/accounting/accountant-assignments/${id}/end`).set(authHeader(dono)).send({ reason: 'fim do contrato' });
    // 01:00Z de 11/03 ainda é 10/03 no fuso da unidade.
    const a = await comContador('atrib', { status: 'ENDED', activeSlot: null, activeFrom: new Date('2026-03-11T01:00:00Z'), activeUntil: new Date('2026-08-01T12:00:00Z') });
    nomeiaSemId(await encerrar(a.dono, a.atribuicao.id), 409, 'A atribuição de Maria Contadora, iniciada em 10/03/2026, já está encerrada.', a.atribuicao.id, a.contato.id);

    const b = await comContador('atrib-convite', { status: 'ENDED', activeSlot: null, createdAt: new Date('2026-04-02T15:00:00Z') });
    await prisma.accountingContact.update({ where: { id: b.contato.id }, data: { deletedAt: new Date() } });
    nomeiaSemId(await encerrar(b.dono, b.atribuicao.id), 409, 'A atribuição de contador, com convite de 02/04/2026, já está encerrada.', b.atribuicao.id, b.contato.id);
  });

  async function sugestaoDecidida(tag: string) {
    const c = await comContador(tag);
    const p = await request(app)
      .put('/api/accounting/tax-optimization/policy')
      .set(authHeader(c.dono))
      .send({ unitId: c.unitId, pisoServico: 'CUSTO_INFORMADO', vigenteDesde: '2026-11-01', criterioAlocacao: 'CARGA_TRIBUTARIA' });
    expect(p.status).toBe(202);
    const id = p.body.data.suggestion.id as string;
    await prisma.taxOptimizationSuggestion.update({ where: { id }, data: { createdAt: new Date('2026-10-21T15:00:00Z') } });
    const decidir = (acao: 'accept' | 'reject') =>
      request(app)
        .post(`/api/accounting/tax-optimization/suggestions/${id}/${acao}`)
        .set(authHeader(c.contador))
        .send({ unitId: c.unitId, ownerUserId: c.dono.id, reason: 'conferido' });
    expect((await decidir('reject')).status).toBe(200);
    return { id, unitId: c.unitId, decidir };
  }

  it('sugestão de economia já decidida, no aceite ⇒ tipo + período', async () => {
    const s = await sugestaoDecidida('sug-aceite');
    nomeiaSemId(await s.decidir('accept'), 409, 'A sugestão "rateio do combo pela carga tributária" de 21/10/2026 já foi decidida ou substituída.', s.id, s.unitId);

    await prisma.taxOptimizationSuggestion.update({ where: { id: s.id }, data: { practice: 'SEGREGACAO_NCM', subjectType: 'COMPETENCIA', subjectId: '2026-07' } });
    nomeiaSemId(await s.decidir('accept'), 409, 'A sugestão "segregação da receita por NCM" da competência 07/2026 já foi decidida', s.id);
  });

  it('sugestão de economia já decidida, na rejeição ⇒ tipo + período', async () => {
    const s = await sugestaoDecidida('sug-rejeicao');
    await prisma.taxOptimizationSuggestion.update({ where: { id: s.id }, data: { practice: 'TROCA_DE_REGIME', subjectType: 'ANO', subjectId: '2027' } });
    nomeiaSemId(await s.decidir('reject'), 409, 'A sugestão "troca de regime tributário" do ano de 2027 já foi decidida ou substituída.', s.id, s.unitId);
  });

  it('atualizar kit de unidade sem kit ⇒ nome da unidade; sem nome ⇒ "esta unidade"', async () => {
    const atualizar = (dono: U, unitId: string) => {
      const scope = { ownerUserId: dono.id, actorUserId: dono.id, unitId };
      return recusa(ApplicationFactory.getInstance().getKitUpgradeService(scope).upgrade(scope, { mode: 'DRY_RUN', deployId: 'msg-l7', actor: dono.id }));
    };
    const a = await unidade('kit', 'Salão Matriz');
    nomeiaSemId(await atualizar(a.dono, a.unitId), 400, 'KIT_NOT_INSTALLED: a unidade Salão Matriz não tem kit instalado para atualizar.', a.unitId);
    const semNome = await usuario('kit-sem-nome');
    nomeiaSemId(await atualizar(semNome, 'unit-l7-sem-linha'), 400, 'KIT_NOT_INSTALLED: esta unidade não tem kit instalado para atualizar.', 'unit-l7-sem-linha');
  });

  describe('retorno manual com chave já usada', () => {
    const xml = Buffer.from(signNfseForTest(readFileSync(join(__dirname, '../../lib/__tests__/fixtures/nfse/nfse-autorizada-web.SYNTHETIC.xml'), 'utf8')));
    const dps = JSON.stringify({
      versao: '1.01',
      infDPS: {
        tpAmb: 1, dhEmi: '2026-09-15T17:30:00.000Z', verAplic: 'luminaris-1.0', dCompet: '2026-09-15', tpEmit: 1, cLocEmi: '3550308',
        prest: { CNPJ: '11222333000181', regTrib: { opSimpNac: 1, regEspTrib: 0 } },
        toma: { CPF: '12345678909', xNome: 'CLIENTE FICTICIA' },
        serv: { locPrest: { cLocPrestacao: '3550308' }, cServ: { cTribNac: '060101', xDescServ: 'Corte e escova', cNBS: '126021000' } },
        valores: {
          vServPrest: { vServ: '150.00' },
          vDescCondIncond: { vDescIncond: '15.00' },
          trib: { tribMun: { tribISSQN: 1, tpRetISSQN: 1 }, totTrib: { pTotTrib: { pTotTribFed: '4.00', pTotTribEst: '0.00', pTotTribMun: '5.00' } } },
        },
      },
    });
    const repo = new FiscalDocumentRepository();
    const policy = { canEmitFiscalDocument: () => true, canReadFiscalDocument: () => true, canRead: () => true, canCancelFiscalDocument: () => true };
    const emission = new FiscalDocumentEmissionService(repo, null as never, null as never, { resolveForEmission: async () => null } as never, null as never, policy as never, null as never, legalParamsSemente, null as never);
    const lifecycle = new FiscalDocumentLifecycleService(
      repo, emission,
      { upload: async (_s: unknown, a: { fileName: string }) => ({ id: `att-${a.fileName}` }) } as never,
      { attachSourceDocument: async () => ({ id: 'src-1' }), retireSourceDocument: async () => undefined } as never,
      policy as never, { append: async () => undefined } as never, { findOverlapping: async () => [] } as never,
    );

    /** Documento enviado à espera do retorno + outro do mesmo dono já com a chave da nota. */
    async function cenaDoc(tag: string, outro: Record<string, unknown> = {}) {
      const { dono, unitId } = await unidade(tag);
      const scope = resolveAccountingScopeInternal({ userId: dono.id }, unitId);
      const doc = await repo.createSent(scope, {
        kind: 'NFSE', saleId: `${tag}-1`, cTribNac: '060101', anchorEntryId: 'entry-x', ambiente: 'producao', partner: 'manual',
        serie: 1, numero: null, dCompet: '2026-09-15', vServCents: 15000n, tpRetISSQN: 1, payloadJson: dps,
      });
      await prisma.fiscalDocument.update({ where: { id: doc.id }, data: { createdAt: new Date('2026-09-15T17:00:00Z') } });
      const usado = await prisma.fiscalDocument.create({
        data: {
          userId: dono.id, unitId, kind: 'NFSE', status: 'AUTHORIZED', saleId: `${tag}-2`, saleKey: `${tag}-2`, anchorEntryId: 'entry-y', ambiente: 'producao',
          partner: 'manual', serie: 3, numero: 7n, nNFSe: '42', dCompet: '2026-09-14', vServCents: 15000n, chaveOuCodigo: CHAVE, ...outro,
        },
      });
      return { scope, doc, usado };
    }

    it('pré-checagem ⇒ tipo + número + série; sem número ⇒ tipo + data; de outra unidade ⇒ "outro documento"', async () => {
      const a = await cenaDoc('doc');
      nomeiaSemId(await recusa(lifecycle.retornoManual(a.scope, a.doc.id, xml)), 422, 'dfe_identidade_divergente: chave já registrada em NFS-e nº 42, série 3', a.usado.id);

      const b = await cenaDoc('doc-sem-numero', { nNFSe: null });
      nomeiaSemId(await recusa(lifecycle.retornoManual(b.scope, b.doc.id, xml)), 422, 'chave já registrada em NFS-e de 14/09/2026', b.usado.id, 'série');

      const c = await cenaDoc('doc-outra-unidade', { unitId: 'unit-l7-de-outro-acesso' });
      nomeiaSemId(await recusa(lifecycle.retornoManual(c.scope, c.doc.id, xml)), 422, 'chave já registrada em outro documento', c.usado.id, '42', 'NFS-e');
    });

    it('dentro da transação (o outro grava a chave depois da pré-checagem) ⇒ o mesmo rótulo', async () => {
      const a = await cenaDoc('doc-corrida');
      const original = FiscalDocumentRepository.prototype.findByChaveOuCodigo;
      jest.spyOn(repo, 'findByChaveOuCodigo').mockImplementation(async (scope, chave, tx) => (tx ? original.call(repo, scope, chave, tx) : null));
      nomeiaSemId(await recusa(lifecycle.retornoManual(a.scope, a.doc.id, xml)), 422, 'dfe_identidade_divergente: chave já registrada em NFS-e nº 42, série 3', a.usado.id);
    });
  });

  it('benefício municipal de ISS sobreposto ⇒ município + serviço + início da vigência', async () => {
    const { dono, unitId } = await unidade('iss');
    const criar = (over: Record<string, unknown> = {}) =>
      request(app)
        .post('/api/accounting/iss-beneficios-municipais')
        .set(authHeader(dono))
        .send({ unitId, codMun: '3550308', tipo: 'REDUCAO_PERCENTUAL', reducaoBpPorFaixa: [2000], legislacao: 'Lei Municipal FICTÍCIA 1/2026', vigenteDesde: '2026-01-01', ...over });
    const um = await criar({ cTribNacPrefixos: ['0601'] });
    expect(um.status).toBe(201);
    nomeiaSemId(await criar(), 409, 'Já existe benefício do Município 3550308 com vigência e serviços em comum (serviço 0601, desde 01/01/2026)', um.body.data.id);

    const outra = await criar({ codMun: '3304557' });
    expect(outra.status).toBe(201);
    nomeiaSemId(await criar({ codMun: '3304557', cTribNacPrefixos: ['0602'] }), 409, '(todos os serviços, desde 01/01/2026)', outra.body.data.id);
  });

  it('perfil de retenção com vigência sobreposta ⇒ natureza por extenso + vigência', async () => {
    const { dono, unitId } = await unidade('ret');
    const forn = await request(app).post('/api/counterparties').set(authHeader(dono)).send({ unitId, type: 'SUPPLIER', name: 'Fisio Perfil Ltda', taxId: '11222333000181' });
    expect(forn.status).toBe(201);
    const criar = (vigenteDesde: string) =>
      request(app)
        .post('/api/accounting/withholding-profiles')
        .set(authHeader(dono))
        .send({ unitId, counterpartyId: forn.body.data.id, naturezaServico: 'SERVICO_PROFISSIONAL', natRend: '15022', irrf: true, csrf: true, inss: false, issRetido: false, fonte: 'RIR/2018 art. 714', vigenteDesde });
    const um = await criar('2026-01-01');
    expect({ status: um.status, body: um.status === 201 ? undefined : um.body }).toEqual({ status: 201, body: undefined });
    const r = await criar('2026-06-01');
    expect(r.body).toMatchObject({ code: 'VIGENCIA_SOBREPOSTA' });
    nomeiaSemId(r, 409, 'VIGENCIA_SOBREPOSTA: a contraparte já tem perfil de retenção para serviço profissional, vigente desde 01/01/2026, em aberto, que se cruza com', um.body.data.id);
  });

  it('vigência de sócio que se cruza com outra ⇒ as duas vigências em dd/mm/aaaa', async () => {
    const { dono, unitId } = await unidade('socio');
    const criar = (entradaEm: string, saidaEm?: string) =>
      request(app)
        .post('/api/accounting/partners')
        .set(authHeader(dono))
        .send({ unitId, nome: 'Maria Sócia', taxId: '52998224725', residenteBrasil: true, participacaoBp: 6000, entradaEm, ...(saidaEm ? { saidaEm } : {}) });
    const um = await criar('2026-01-01');
    expect({ status: um.status, body: um.status === 201 ? undefined : um.body }).toEqual({ status: 201, body: undefined });
    const r = await criar('2026-06-01', '2026-12-31');
    expect(r.body).toMatchObject({ code: 'VIGENCIA_SOBREPOSTA' });
    nomeiaSemId(
      r, 409,
      'VIGENCIA_SOBREPOSTA: o sócio já tem cadastro vigente desde 01/01/2026, em aberto, que se cruza com o informado, vigente de 01/06/2026 a 31/12/2026.',
      um.body.data.id, '2026-01-01', '2026-06-01',
    );
  });
});
