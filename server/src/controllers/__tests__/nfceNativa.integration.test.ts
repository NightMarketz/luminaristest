/**
 * EMISSAO-NATIVA-A1 PR-A (EN-7, EN-9, EN-11, EN-12): a NFC-e do balcão assinada e transmitida com o A1 da própria unidade,
 * pela HTTP e em SQLite real: envio do certificado → perfis → venda finalizada → prévia → emissão → desfecho.
 * A SEFAZ é a falsa local (`FakeSefaz`), que exige certificado de cliente e confere a assinatura. Nada sai da máquina, e
 * o único dublê é o endereço do serviço (`endpointSefaz`). O ambiente é `producao` porque só nele o nfeProc é anexado (ADR §9.2
 * item 5); a referência do parecer é fictícia.
 */
const mockSefaz = { baseUrl: '' };
jest.mock('@/features/accounting/adapters/dfe/sefaz/sefazConfig', () => ({
  __esModule: true,
  ...jest.requireActual('@/features/accounting/adapters/dfe/sefaz/sefazConfig'),
  endpointSefaz: (_uf: string, _modelo: number, _ambiente: string, servico: string) => `${mockSefaz.baseUrl}/ws/${servico}.asmx`,
}));

import { X509Certificate, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { verifyNfeSignature } from '@/lib/nfeSignature';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { maybeSyncSaleFinalized } from '@/features/accounting/services/bridges/SaleSalesAccountingBridge';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { FakeSefaz, makeTlsPki } from '@test/helpers/fakeSefaz';
import { EKU_CLIENTE, makeTestCa, makeTestPfx } from '@test/helpers/fiscalCertificate';

const app = makeApp();
const DFE = '/api/nfe/dfe';
const SENHA = 'senha-FIXTURE-nativa-4471';
const XJUST = 'Cliente desistiu da compra no balcao';
const HOJE = '2026-12-10';
const CNPJ = { matriz: '11222333000181', filial: '11444777000161' };
type Loja = keyof typeof CNPJ;

let dono: { id: string; username: string };
const unidade = {} as Record<Loja, string>;
const digital = {} as Record<Loja, string>;
const tabela = {} as Record<'sales' | 'saleItems' | 'units' | 'products', string>;
let produtoId: string;
let sefaz: FakeSefaz;
let dir: string;
const ac = makeTestCa('AC DAS UNIDADES DE TESTE');
const envAntes = { ...process.env };
const saidas: string[] = [];
const respostas: string[] = [];
const espioes: jest.SpyInstance[] = [];

const linha = (t: keyof typeof tabela, data: Record<string, unknown>) =>
  prisma.dynamicTableData.create({ data: { dynamicTableId: tabela[t], data: data as never } });

/** Toda resposta HTTP do arquivo entra em `respostas`, para o teste da chave privada. */
async function http(metodo: 'get' | 'post' | 'put', url: string, body?: Record<string, unknown>) {
  const r = await request(app)[metodo](url).set(authHeader(dono)).send(body);
  respostas.push(JSON.stringify(r.body));
  return r;
}
const enviarCertificado = async (loja: Loja, opts: Parameters<typeof makeTestPfx>[0] = {}) => {
  const pfx = makeTestPfx({ cnpj: CNPJ[loja], password: SENHA, eku: [EKU_CLIENTE], cadeia: { emissor: ac, noArquivo: [] }, ...opts });
  const r = await request(app)
    .put(`/api/accounting/fiscal-certificates/${unidade[loja]}`)
    .set(authHeader(dono))
    .field('senha', SENHA)
    .attach('file', pfx, { filename: 'a1.pfx', contentType: 'application/x-pkcs12' });
  respostas.push(JSON.stringify(r.body));
  return r;
};
async function venda(loja: Loja): Promise<string> {
  const sale = await linha('sales', {
    status: 'Finalized', unitId: unidade[loja], totalAmount: 60, currency: 'BRL', date: `${HOJE}T00:00:00.000Z`, paymentStatus: 'Pending', paymentMethod: 'Pix',
  });
  await linha('saleItems', { saleId: sale.id, type: 'Product', productId: produtoId, description: 'Shampoo', quantity: 2, unitPrice: 30 });
  await maybeSyncSaleFinalized({ userId: dono.id }, tabela.sales, { id: sale.id, data: sale.data });
  return sale.id;
}
async function emitir(loja: Loja) {
  const saleId = await venda(loja);
  const r = await http('post', `${DFE}/documents`, { unitId: unidade[loja], saleId, kind: 'NFCE' });
  return { r, saleId, doc: () => prisma.fiscalDocument.findFirstOrThrow({ where: { saleId }, include: { attempts: { orderBy: { attemptNo: 'asc' } } } }) };
}
const acao = (id: string, nome: string, loja: Loja, extra: Record<string, unknown> = {}) =>
  http('post', `${DFE}/documents/${id}/${nome}`, { unitId: unidade[loja], ...extra });
const chamadas = (servico: string) => sefaz.controle.chamadas.filter((c) => c.servico === servico);
const depois = () => new Date(Date.now() + 3_600_000);
/** Corte da varredura de órfãs: o `createdAt` delas vem do relógio do banco (o de verdade), não do relógio fixo do teste. */
const CORTE_ORFAS = new Date('2100-01-01T00:00:00Z');
const contadores = () => prisma.fiscalDocumentSequence.findMany({ orderBy: { unitId: 'asc' }, select: { unitId: true, kind: true, serie: true, last: true } }).then((l) => JSON.stringify(l, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
/** Toda chamada desde `inicio` apresentou o certificado da unidade. */
function soComOCertificadoDe(loja: Loja, inicio = 0) {
  const usados = sefaz.certificados.slice(inicio);
  expect(usados.length).toBeGreaterThan(0);
  expect(new Set(usados.map((c) => c.fingerprintSha256))).toEqual(new Set([digital[loja]]));
}

describe('NFC-e nativa: do certificado da unidade ao desfecho, contra a SEFAZ falsa', () => {
  beforeAll(async () => {
    const pki = makeTlsPki();
    dir = mkdtempSync(path.join(tmpdir(), 'nfce-nativa-'));
    writeFileSync(path.join(dir, 'ca.pem'), pki.caPem);
    Object.assign(process.env, {
      DFE_PARTNER_NFCE: 'sefaz', DFE_PARTNER_ENV_NFCE: 'producao', DFE_ASSINADOR: 'a1', DFE_A1_GUARDA_PARECER_REF: 'PARECER-DE-TESTE',
      DFE_CERT_KEYS: `1:${randomBytes(32).toString('base64')}`, DFE_CERT_KEY_ACTIVE: '1',
      DFE_PSC_KEYS: `1:${randomBytes(32).toString('base64')}`, DFE_PSC_KEY_ACTIVE: '1',
      DFE_SEFAZ_CA_FILE: path.join(dir, 'ca.pem'),
    });
    // O Simples sai do leiaute vigente em 04/01/2027 (RTC_SIMPLES_DESDE): o dia da venda é fixo, os temporizadores são os reais.
    jest.useFakeTimers({
      now: new Date(`${HOJE}T15:00:00Z`),
      doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
    });
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      espioes.push(jest.spyOn(console, m).mockImplementation((...args: unknown[]) => { saidas.push(JSON.stringify(args)); }));
    }
    for (const s of [process.stdout, process.stderr]) {
      const real = s.write.bind(s);
      espioes.push(jest.spyOn(s, 'write').mockImplementation(((...a: Parameters<typeof real>) => { saidas.push(String(a[0])); return real(...a); }) as never));
    }

    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'nativa', username: 'nativa-dono', email: 'nativa@test.local', password: 'x', role: 'USER' } });
    const suite = await request(app).post('/api/dashboard/create').set(authHeader(dono)).send({ suiteKey: 'beautySalon', unit: { name: 'Sede' } });
    expect(suite.status).toBe(201);
    for (const n of Object.keys({ sales: 1, saleItems: 1, units: 1, products: 1 }) as (keyof typeof tabela)[]) {
      tabela[n] = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: dono.id, internalName: n } })).id;
    }
    produtoId = (await linha('products', { name: 'Shampoo Exemplo' })).id;
    for (const loja of ['matriz', 'filial'] as const) {
      unidade[loja] = (await linha('units', { name: loja, cnpj: CNPJ[loja] })).id;
      const unitId = unidade[loja];
      await getFactory().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: dono.id }, unitId));
      await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId, year: 2026, month: 12, status: 'OPEN', openedAt: new Date() } });
      const perfis = [
        await http('put', '/api/accounting/company-fiscal-profile/2026', { unitId, regime: 'SIMPLES' }),
        await http('put', '/api/accounting/fiscal-profile', {
          unitId, regimeTributario: 'SIMPLES', icmsContribuinte: false, pisCofinsRegime: 'SIMPLES', codMun: '3550308', inscricaoEstadual: '111222333444',
          razaoSocial: 'Salao Exemplo Ltda', enderLogradouro: 'Rua Exemplo', enderNumero: '100', enderBairro: 'Centro', enderMunicipio: 'Sao Paulo',
          enderCep: '01001000', nfceSerie: 3,
        }),
        await http('put', `/api/accounting/product-fiscal-profiles/${produtoId}`, {
          unitId, ncm: '33051000', origem: 0, cfopPadrao: '5102', csosn: '102', uCom: 'UN', cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49',
        }),
      ];
      expect(perfis.map((p) => [p.status, p.status < 300 ? '' : JSON.stringify(p.body)])).toEqual(perfis.map(() => [200, '']));
    }
    sefaz = new FakeSefaz(pki, [ac.certPem]);
    mockSefaz.baseUrl = await sefaz.start();
  }, 180000);

  afterAll(async () => {
    espioes.forEach((s) => s.mockRestore());
    jest.useRealTimers();
    await sefaz?.stop();
    rmSync(dir, { recursive: true, force: true });
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
    await prisma.$disconnect();
  });

  beforeEach(() => {
    Object.assign(sefaz.controle, {
      cStatAutorizacao: null, perderRespostaAutorizacao: false, cStatConsulta: null, recusarQrV3: false, foraDoAr: false, chamadas: [],
    });
    sefaz.certificados.length = 0;
  });

  it('EN-9: sem certificado, vencido, de outro CNPJ ou sem "autenticação de cliente": 400 com o motivo, nada transmitido, nenhum número gasto', async () => {
    const antes = await contadores();
    const recusa = async (motivo: RegExp) => {
      const { r, saleId } = await emitir('matriz');
      expect([r.status, JSON.stringify(r.body)]).toEqual([400, expect.stringMatching(motivo)]);
      expect(JSON.stringify(r.body)).toContain('emissao_bloqueada');
      const previa = await http('post', `${DFE}/preview`, { unitId: unidade.matriz, saleId, kind: 'NFCE' });
      expect(previa.body.data.ok).toBe(false);
      expect(JSON.stringify(previa.body.data.faltantes)).toMatch(motivo);
      expect(await prisma.fiscalDocument.count({ where: { saleId } })).toBe(0);
    };
    await recusa(/certificado/i);

    expect((await enviarCertificado('matriz', { eku: [] })).status).toBe(200);
    await recusa(/autentica..o de cliente/i);

    expect((await enviarCertificado('matriz')).status).toBe(200);
    const vigente = await prisma.fiscalCertificate.findFirstOrThrow({ where: { unitId: unidade.matriz, deletedAt: null } });
    jest.setSystemTime(new Date('2050-01-02T15:00:00Z'));
    await recusa(/venc/i).finally(() => jest.setSystemTime(new Date(`${HOJE}T15:00:00Z`)));

    const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: unidade.matriz } });
    await prisma.dynamicTableData.update({ where: { id: row.id }, data: { data: { ...(row.data as object), cnpj: '45723174000110' } as never } });
    await recusa(/CNPJ/);
    await prisma.dynamicTableData.update({ where: { id: row.id }, data: { data: row.data as never } });

    digital.matriz = vigente.fingerprintSha256;
    expect(sefaz.controle.chamadas).toHaveLength(0);
    expect(await contadores()).toBe(antes);
  });

  it('EN-11: certificado enviado, prévia limpa e emissão autorizada, com o nfeProc anexado e a assinatura do A1 conferida', async () => {
    expect((await enviarCertificado('filial')).status).toBe(200);
    digital.filial = (await prisma.fiscalCertificate.findFirstOrThrow({ where: { unitId: unidade.filial, deletedAt: null } })).fingerprintSha256;
    const saleId = await venda('matriz');
    const previa = await http('post', `${DFE}/preview`, { unitId: unidade.matriz, saleId, kind: 'NFCE' });
    expect(previa.body.data).toMatchObject({ ok: true, faltantes: [], tieOut: { matches: true } });
    expect(sefaz.controle.chamadas).toHaveLength(0);

    const r = await http('post', `${DFE}/documents`, { unitId: unidade.matriz, saleId, kind: 'NFCE' });
    expect([r.status, JSON.stringify(r.body)]).toEqual([200, expect.stringContaining('AUTHORIZED')]);
    const doc = await prisma.fiscalDocument.findFirstOrThrow({ where: { saleId }, include: { attempts: true } });
    expect(doc).toMatchObject({ status: 'AUTHORIZED', partner: 'sefaz', ambiente: 'producao', serie: 3 });
    expect(doc.attempts).toEqual([expect.objectContaining({ certFingerprintSha256: digital.matriz })]);
    expect(sefaz.autorizadas.size).toBe(1);
    expect(chamadas('NFeAutorizacao4')).toHaveLength(1);
    soComOCertificadoDe('matriz');

    const proc = await lerAnexo(doc.xmlAttachmentId as string);
    expect(proc).toContain('<nfeProc');
    const nfe = /<NFe[\s\S]*<\/NFe>/.exec(proc)![0];
    expect(() => verifyNfeSignature(nfe)).not.toThrow();
    const cert = new X509Certificate(Buffer.from(/<X509Certificate>([^<]+)</.exec(nfe)![1], 'base64'));
    expect(cert.fingerprint256.replace(/:/g, '').toLowerCase()).toBe(digital.matriz);
  });

  it('EN-7: cada unidade transmite, consulta (inclusive pelo job) e cancela com o próprio certificado', async () => {
    const abertas: Record<Loja, string> = { matriz: '', filial: '' };
    sefaz.controle.perderRespostaAutorizacao = true;
    sefaz.controle.cStatConsulta = '105';
    for (const loja of ['matriz', 'filial'] as const) {
      const inicio = sefaz.certificados.length;
      const e = await emitir(loja);
      abertas[loja] = (await e.doc()).id;
      soComOCertificadoDe(loja, inicio);
    }
    sefaz.controle.perderRespostaAutorizacao = false;
    sefaz.controle.cStatConsulta = null;
    sefaz.certificados.length = 0;
    await getFactory().getFiscalDocumentLifecycleService().pollPendingOnce(depois(), { now: depois() });
    expect(sefaz.certificados.map((c) => c.fingerprintSha256).sort()).toEqual([digital.matriz, digital.filial].sort());
    for (const loja of ['matriz', 'filial'] as const) {
      expect((await prisma.fiscalDocument.findUniqueOrThrow({ where: { id: abertas[loja] } })).status).toBe('AUTHORIZED');
      const inicio = sefaz.certificados.length;
      expect((await acao(abertas[loja], 'cancelar', loja, { xJust: XJUST })).status).toBe(200);
      soComOCertificadoDe(loja, inicio);
    }
  });

  it('EN-12: resposta perdida é recuperada pela consulta, com uma única autorização', async () => {
    const antes = sefaz.autorizadas.size;
    sefaz.controle.perderRespostaAutorizacao = true;
    const { doc } = await emitir('matriz');
    sefaz.controle.perderRespostaAutorizacao = false;
    const d = await doc();
    if (d.status !== 'AUTHORIZED') await acao(d.id, 'consultar', 'matriz');
    const fim = await doc();
    expect(fim).toMatchObject({ status: 'AUTHORIZED', currentAttemptNo: 1 });
    expect(fim.xmlAttachmentId).toBeTruthy();
    expect(sefaz.autorizadas.size).toBe(antes + 1);
    expect(chamadas('NFeAutorizacao4')).toHaveLength(1);
  });

  it('EN-12: rejeitada, corrigida e reenviada: a 2ª tentativa autoriza', async () => {
    sefaz.controle.cStatAutorizacao = '225';
    const { doc } = await emitir('matriz');
    const rejeitada = await doc();
    expect(rejeitada.status).toBe('REJECTED');
    expect(rejeitada.errorsJson).toContain('225');
    sefaz.controle.cStatAutorizacao = null;
    expect((await acao(rejeitada.id, 'reenviar', 'matriz')).status).toBe(200);
    expect(await doc()).toMatchObject({ status: 'AUTHORIZED', currentAttemptNo: 2 });
  });

  it('EN-12: cancelamento 110111 e inutilização de um número pulado', async () => {
    const { doc } = await emitir('matriz');
    const d = await doc();
    const r = await acao(d.id, 'cancelar', 'matriz', { xJust: XJUST });
    expect(r.status).toBe(200);
    expect((await doc()).status).toBe('CANCELLED');
    expect(chamadas('NFeRecepcaoEvento4')[0].corpo).toContain('<tpEvento>110111</tpEvento>');

    await prisma.fiscalDocumentSequence.updateMany({ where: { unitId: unidade.matriz }, data: { last: { increment: 1 } } });
    const pulado = Number(d.numero) + 1;
    const inut = await http('post', `${DFE}/inutilizacoes`, { unitId: unidade.matriz, kind: 'NFCE', serie: 3, nIni: pulado, nFin: pulado, xJust: 'Numero pulado por falha do sistema' });
    expect([inut.status, inut.body.data?.status, inut.body.error]).toEqual([200, 'HOMOLOGATED', undefined]);
    expect(chamadas('NFeInutilizacao4')).toHaveLength(1);
    soComOCertificadoDe('matriz');
  });

  it('EN-12: SEFAZ fora do ar: a venda sai off-line (tpEmis 9, QR v3 assinado pelo A1) e é transmitida quando ela volta', async () => {
    sefaz.controle.foraDoAr = true;
    const { doc } = await emitir('matriz');
    const off = await doc();
    expect(off.status).toBe('CONTINGENCY');
    expect(JSON.parse(off.attempts[off.attempts.length - 1].payloadJson).infNFe.ide.tpEmis).toBe(9);
    expect(JSON.parse(off.contingenciaSuplJson as string).qrCode).toMatch(/\?p=\d{44}\|3\|1\|/);

    sefaz.controle.foraDoAr = false;
    sefaz.controle.chamadas.length = 0;
    sefaz.certificados.length = 0;
    const s = await getFactory().getNfceContingenciaService().tick(CORTE_ORFAS);
    expect(s).toMatchObject({ transmitidas: 1, orfasResolvidas: 1, failed: 0 });
    expect((await doc()).status).toBe('AUTHORIZED');
    soComOCertificadoDe('matriz');
  });

  it('EN-12: a nota normal que tinha sido autorizada sem resposta é cancelada por substituição (110112)', async () => {
    sefaz.controle.foraDoAr = true;
    const { doc } = await emitir('filial');
    const off = await doc();
    expect(off.status).toBe('CONTINGENCY');
    const orfa = await prisma.nfceContingenciaOrfa.findFirstOrThrow({ where: { documentId: off.id } });
    sefaz.autorizadas.set(orfa.chave, { digVal: 'x', nProt: '135000000099999' });
    sefaz.controle.foraDoAr = false;
    sefaz.certificados.length = 0;
    await getFactory().getNfceContingenciaService().tick(CORTE_ORFAS);
    await getFactory().getNfceContingenciaService().tick(CORTE_ORFAS);
    expect(chamadas('NFeRecepcaoEvento4').map((c) => c.corpo).join()).toContain('<tpEvento>110112</tpEvento>');
    expect((await doc()).status).toBe('AUTHORIZED');
    soComOCertificadoDe('filial');
  });

  it('EN-12: a UF recusa o QR v3 (407): a nota sai em v2 com o CSC, e a off-line seguinte já nasce em v2', async () => {
    const csc = await request(app).put(`/api/accounting/nfce-cscs/${unidade.matriz}`).set(authHeader(dono)).send({ ambiente: 'producao', cscId: '000001', csc: 'A1B2C3D4E5F6G7H8I9J0K1L2' });
    expect(csc.status).toBe(200);
    sefaz.controle.recusarQrV3 = true;
    const e = await emitir('matriz');
    expect((await e.doc()).status).toBe('AUTHORIZED');
    expect(chamadas('NFeAutorizacao4').pop()!.corpo).toMatch(/\?p=\d{44}\|2\|1\|/);

    sefaz.controle.foraDoAr = true;
    const off = await emitir('matriz');
    expect(JSON.parse((await off.doc()).contingenciaSuplJson as string).qrCode).toMatch(/\?p=\d{44}\|2\|1\|/);
    sefaz.controle.foraDoAr = false;
    await getFactory().getNfceContingenciaService().tick(CORTE_ORFAS);
    expect((await off.doc()).status).toBe('AUTHORIZED');
  });

  it('a chave privada não aparece em log, resposta, auditoria nem na tentativa gravada', async () => {
    const gravado = JSON.stringify([await prisma.auditEvent.findMany(), await prisma.fiscalDocumentAttempt.findMany()], (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    expect(saidas.length).toBeGreaterThan(0);
    expect(saidas.join('\n')).toContain('dfe.certificate_used');
    for (const texto of [saidas.join('\n'), respostas.join('\n'), gravado]) {
      expect(texto).not.toMatch(/PRIVATE KEY|chavePrivada/);
      expect(texto).not.toContain(SENHA);
    }
  });
});

async function lerAnexo(id: string): Promise<string> {
  const a = await prisma.documentAttachment.findUniqueOrThrow({ where: { id } });
  const r = await request(app).get(`/api/accounting/attachments/${a.id}`).set(authHeader(dono)).query({ unitId: a.unitId }).buffer(true).parse((res, cb) => {
    const partes: Buffer[] = [];
    res.on('data', (c: Buffer) => partes.push(c));
    res.on('end', () => cb(null, Buffer.concat(partes)));
  });
  expect(r.status).toBe(200);
  return (r.body as Buffer).toString('utf8');
}
