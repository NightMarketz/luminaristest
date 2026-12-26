/**
 * BE-INCR-PIS-COFINS PR-2 (nó X8, BRIEF itens 7–16, 20–23) — prévia, confirmação e leitura da apuração mensal de PIS e
 * Cofins ponta a ponta pelo HTTP. Cada cenário usa um dono próprio (a apuração é da PJ inteira).
 *
 * Números:
 *  - Presumido (cumulativo), M03/2026, serviço R$ 100.000,00 ⇒ PIS 0,65% = 650,00; Cofins 3% = 3.000,00 (IN 2.121 art. 128).
 *  - Real (não cumulativo), M01/2026, serviço R$ 100,00 ⇒ débito PIS 1,65 / Cofins 7,60; NF-e de janeiro: nota nova
 *    (PIS 10,00 + Cofins 46,00 = 56,00) + nota antiga (9,25 ⇒ DERIVADO 165:760 = 1,65 + 7,60) + saldo informado no 1º mês
 *    (PIS 1,00 / Cofins 2,00) ⇒ crédito 12,65 / 55,60 ⇒ a pagar 0, saldo credor 11,00 / 48,00.
 *    M02, serviço R$ 100.000,00 ⇒ 1.650,00 − 11,00 = 1.639,00; 7.600,00 − 48,00 = 7.552,00.
 *  - X7 Presumido T01 com os R$ 100.000,00 de março: base 32% = 32.000,00; IRPJ 4.800,00; CSLL 9% = 2.880,00.
 * Os itens 17–19 (provisão) estão em `pisCofinsProvision.integration.test.ts` (PR-3); (f) e (g) seguem com um lançamento
 * manual D despesa / C a recolher de mesma forma (o que provam é a natureza Expense da conta, não o bridge).
 */
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { AUDIT_EVENT_CATALOG, ApplicationFactory } from '@/lib/factory';
import { resolveReadPath } from '@/lib/attachmentStorage';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import type { SpedEcfRequestDto } from '@/features/accounting/dtos/SpedEcfDto';

const app = makeApp();
const UNIT = 'unit-x8-pr2';
const BASE = '/api/accounting/tax-assessments';
type Dono = { id: string; username: string; unitId: string };
type Linha = { codigo: string; valorCents: string; descricao: string; fonte: string };

let seq = 0;
async function novoDono(regime: string, opts: { modalidade?: string; empresa?: Record<string, unknown>; unidade?: Record<string, unknown> } = {}): Promise<Dono> {
  seq += 1;
  const u = await prisma.user.create({ data: { name: `x8p2-${seq}`, username: `x8p2-${seq}`, email: `x8p2-${seq}@test.local`, password: 'x', role: 'USER' } });
  await prisma.companyFiscalProfile.create({
    data: { userId: u.id, anoCalendario: 2026, regime, ecfIndAliqCsll: '1', ecfIndRecReceita: '2', createdById: u.id, updatedById: u.id, ...opts.empresa },
  });
  const modalidade = opts.modalidade ?? (regime === 'REAL' ? 'NAO_CUMULATIVO' : regime === 'PRESUMIDO' ? 'CUMULATIVO' : 'SIMPLES');
  // I6: unitId tem de ser linha de `units` do dono — id GLOBAL, então cada dono ganha a sua.
  const unitId = `${UNIT}-${seq}`;
  await seedUnit({ userId: u.id, id: unitId });
  await prisma.fiscalProfile.create({ data: { userId: u.id, unitId, regimeTributario: regime, pisCofinsRegime: modalidade, ...opts.unidade } });
  return { ...u, unitId };
}

const conta = async (dono: Dono, unitId: string, code: string, nature: string) =>
  (await prisma.account.findFirst({ where: { userId: dono.id, unitId, code } })) ??
  prisma.account.create({ data: { userId: dono.id, unitId, code, name: code, nature, acceptsEntries: true } });

async function lancar(dono: Dono, unitId: string, data: string, cents: number, debito = '1.1', credito = '3.1'): Promise<void> {
  const nat = (c: string) => (c.startsWith('1') ? 'Asset' : c.startsWith('2') ? 'Liability' : c.startsWith('3') ? 'Revenue' : 'Expense');
  const d = await conta(dono, unitId, debito, nat(debito));
  const c = await conta(dono, unitId, credito, nat(credito));
  const e = await prisma.journalEntry.create({ data: { userId: dono.id, unitId, date: new Date(`${data}T12:00:00.000Z`), description: 'lançamento', status: 'Posted' } });
  await prisma.posting.create({ data: { userId: dono.id, unitId, entryId: e.id, accountId: d.id, debitCents: cents, creditCents: 0 } });
  await prisma.posting.create({ data: { userId: dono.id, unitId, entryId: e.id, accountId: c.id, debitCents: 0, creditCents: cents } });
}

/** Nota de compra já importada (o PR-1 grava a linha `PIS_COFINS`); `parcelas` ausente = nota antiga (DERIVADO). */
async function nota(dono: Dono, issueDate: string, amountCents: number, parcelas?: { pisCents: number; cofinsCents: number }): Promise<void> {
  const cp =
    (await prisma.counterparty.findFirst({ where: { userId: dono.id, unitId: dono.unitId } })) ??
    (await prisma.counterparty.create({ data: { userId: dono.id, unitId: dono.unitId, type: 'SUPPLIER', name: 'Fornecedor', nameNormalized: 'fornecedor' } }));
  const rec = await conta(dono, dono.unitId, '1.1.9', 'Asset');
  await prisma.payable.create({
    data: {
      userId: dono.id, unitId: dono.unitId, supplierName: 'Fornecedor', counterpartyId: cp.id, documentNumber: `NF-${issueDate}-${amountCents}`, description: 'compra',
      issueDate: new Date(`${issueDate}T00:00:00.000Z`), dueDate: new Date(`${issueDate}T00:00:00.000Z`), amountCents: 100_000n, status: 'OPEN',
      recoverableTaxLines: JSON.stringify([{ accountId: rec.id, accountCode: '1.1.9', amountCents, kind: 'PIS_COFINS', ...parcelas }]),
    },
  });
}

/** NFS-e de serviço do mês; a âncora diz de onde veio (`sale.package.sold` = pacote vendido, receita só no consumo). */
let nNfse = 0;
async function nfse(dono: Dono, dCompet: string, vServCents: bigint, vIssCents: bigint | null, over: Record<string, unknown> = {}, ancora = 'sale.finalized'): Promise<void> {
  nNfse += 1;
  const e = await prisma.journalEntry.create({
    data: { userId: dono.id, unitId: dono.unitId, date: new Date(`${dCompet}T12:00:00.000Z`), description: 'âncora', status: 'Posted', sourceType: ancora, sourceId: `sale-iss-${nNfse}` },
  });
  await prisma.fiscalDocument.create({
    data: {
      userId: dono.id, unitId: dono.unitId, kind: 'NFSE', status: 'AUTHORIZED', saleId: `sale-iss-${nNfse}`, saleKey: `sale-iss-${nNfse}`, cTribNac: '060101', anchorEntryId: e.id,
      ambiente: 'producao', partner: 'manual', serie: 1, numero: BigInt(nNfse), dCompet, vServCents, baseIssCents: vServCents, aliqIssBp: 500, vIssCents, tpRetISSQN: 1, currentAttemptNo: 1, ...over,
    },
  });
}

const preview = (dono: Dono, periodo: string, extra: Record<string, unknown> = {}) =>
  request(app).post(`${BASE}/pis-cofins/preview`).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo, ...extra });
const confirm = (dono: Dono, periodo: string, pis: string, cofins: string, extra: Record<string, unknown> = {}) =>
  request(app)
    .post(`${BASE}/pis-cofins`)
    .set(authHeader(dono))
    .send({ unitId: dono.unitId, anoCalendario: 2026, periodo, expectedAPagarCents: { PIS: pis, COFINS: cofins }, ...extra });
const linhas = (dono: Dono) => prisma.taxAssessment.findMany({ where: { userId: dono.id }, orderBy: [{ periodo: 'asc' }, { tributo: 'asc' }, { createdAt: 'asc' }] });
const eventos = async (dono: Dono, eventType: string): Promise<Record<string, string>[]> =>
  (await prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType }, orderBy: { seq: 'asc' } })).map((e) => JSON.parse(e.payload));
const mem = (memoria: Linha[], codigo: string) => memoria.find((m) => m.codigo === codigo)?.valorCents;
const corpo = (r: request.Response) => JSON.stringify(r.body);

describe('X8 PR-2 — apuração mensal de PIS/Cofins: prévia, confirmação, leitura', () => {
  beforeAll(async () => {
    pushTestSchema();
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // L-20261225-171717-61f8 (dono, questionário, 25/12/2026: "Excluir o ISS já"; STF, Tema 118).
  it('ISS das NFS-e do mês sai da base do PIS/Cofins; cancelada, de homologação, de outro mês e de pacote vendido não contam', async () => {
    const dono = await novoDono('PRESUMIDO');
    await lancar(dono, dono.unitId, '2026-03-10', 100_000_00);
    await nfse(dono, '2026-03-01', 60_000_00n, 3_000_00n);
    await nfse(dono, '2026-03-31', 40_000_00n, 2_000_00n, { tpRetISSQN: 2, status: 'AUTHORIZED_DIVERGENT' });
    await nfse(dono, '2026-03-10', 10_000_00n, 500_00n, { status: 'CANCELLED' });
    await nfse(dono, '2026-03-10', 10_000_00n, 500_00n, { ambiente: 'homologacao' });
    await nfse(dono, '2026-02-28', 10_000_00n, 500_00n);
    await nfse(dono, '2026-04-01', 10_000_00n, 500_00n);
    await nfse(dono, '2026-03-10', 10_000_00n, 500_00n, {}, 'sale.package.sold');

    const p = await preview(dono, 'M03');
    expect(p.status).toBe(200);
    expect(p.body.data.pis).toMatchObject({ baseCents: '9500000', aPagarCents: '61750' });
    expect(p.body.data.cofins).toMatchObject({ baseCents: '9500000', aPagarCents: '285000' });
    expect(mem(p.body.data.pis.memoria, 'ISS_FORA_DA_BASE')).toBe('500000');
    expect(p.body.data.avisos.join(' ')).toMatch(/R\$\s500,00 de ISS de pacote vendido/);
    expect(p.body.data.avisos.join(' ')).not.toContain('sem NFS-e');
    // quem viu a prévia antiga não confirma o valor cheio; o valor sem o ISS confirma e fica gravado
    expect((await confirm(dono, 'M03', '65000', '300000')).status).toBe(409);
    expect((await confirm(dono, 'M03', '61750', '285000')).status).toBe(201);
    expect((await linhas(dono)).map((r) => [r.tributo, Number(r.baseCents)])).toEqual([['COFINS', 9_500_000], ['PIS', 9_500_000]]);
  });

  it('o IRPJ e a CSLL do Presumido seguem com o ISS na base (STJ, Tema 1.240)', async () => {
    const dono = await novoDono('PRESUMIDO');
    await lancar(dono, dono.unitId, '2026-03-10', 100_000_00);
    await nfse(dono, '2026-03-10', 100_000_00n, 5_000_00n);
    const t = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo: 'T01' });
    expect(t.status).toBe(200);
    expect(corpo(t)).toContain('"480000"'); // IRPJ 15% de 32% de R$ 100.000,00
  });

  it('ISS retido deduzido na própria 3.1 não sai duas vezes', async () => {
    const dono = await novoDono('PRESUMIDO');
    await lancar(dono, dono.unitId, '2026-03-10', 100_000_00);
    await nfse(dono, '2026-03-10', 100_000_00n, 5_000_00n, { tpRetISSQN: 2 });
    await lancar(dono, dono.unitId, '2026-03-10', 5_000_00, '3.1', '1.1');
    const receita = await conta(dono, dono.unitId, '3.1', 'Revenue');
    await prisma.fiscalProfile.updateMany({ where: { userId: dono.id }, data: { issDeducaoAccountId: receita.id } });
    const p = await preview(dono, 'M03');
    expect(p.body.data.pis.baseCents).toBe('9500000');
    expect(p.body.data.avisos.join(' ')).toMatch(/R\$\s5\.000,00 de ISS retido/);
  });

  it('23 (a) / itens 13, 14, 16, 22: Presumido M03 — prévia, CAS 409, confirmação 201, auditoria, 2ª 409, leitura, substituição; o X7 não enxerga as linhas', async () => {
    const dono = await novoDono('PRESUMIDO');
    await lancar(dono, dono.unitId, '2026-03-10', 100_000_00);

    const p = await preview(dono, 'M03');
    expect(p.status).toBe(200);
    expect(p.body.data.pis).toMatchObject({ periodo: 'M03', modo: 'PIS_COFINS_CUMULATIVO', codigoReceita: '810902', baseCents: '10000000', devidoCents: '65000', aPagarCents: '65000' });
    expect(p.body.data.cofins).toMatchObject({ codigoReceita: '217201', devidoCents: '300000', aPagarCents: '300000' });
    expect(p.body.data.provisaoContasConfiguradas).toBe(false);
    expect(p.body.data.avisos.join(' ')).toContain('provisão ficará pendente');
    expect(await linhas(dono)).toHaveLength(0); // a prévia não persiste

    const cas = await confirm(dono, 'M03', '64999', '300000');
    expect(cas.status).toBe(409);
    expect(corpo(cas)).toContain('TAX_ASSESSMENT_CAS');
    expect(await linhas(dono)).toHaveLength(0);

    const ok = await confirm(dono, 'M03', '65000', '300000');
    expect(ok.status).toBe(201);
    expect(ok.body.data.pis).toMatchObject({ tributo: 'PIS', periodo: 'M03', status: 'CONFIRMED', supersedesId: null, provisaoPendente: true, aPagarCents: '65000' });
    expect(ok.body.data.cofins).toMatchObject({ tributo: 'COFINS', aPagarCents: '300000' });
    const rows = await linhas(dono);
    expect(rows.map((r) => [r.tributo, r.status, r.regime, r.forma, r.periodo, r.modo, r.codigoReceita, r.unitId])).toEqual([
      ['COFINS', 'CONFIRMED', 'PRESUMIDO', 'MENSAL', 'M03', 'PIS_COFINS_CUMULATIVO', '217201', dono.unitId],
      ['PIS', 'CONFIRMED', 'PRESUMIDO', 'MENSAL', 'M03', 'PIS_COFINS_CUMULATIVO', '810902', dono.unitId],
    ]);
    // Sem trava de forma (item 14): PIS/Cofins não travam o perfil.
    expect((await prisma.companyFiscalProfile.findFirstOrThrow({ where: { userId: dono.id } })).formaApuracaoTravadaEm).toBeNull();

    const ev = await eventos(dono, 'tax.assessment.confirmed');
    expect(ev).toHaveLength(2);
    expect(Object.keys(ev[0]).sort()).toEqual([...AUDIT_EVENT_CATALOG['tax.assessment.confirmed'].keys].sort());
    expect(ev.find((e) => e.tributo === 'PIS')).toMatchObject({ periodo: 'M03', anoCalendario: '2026', aPagarCents: '65000', modo: 'PIS_COFINS_CUMULATIVO', diferencaPostergadaCents: '0' });

    expect((await confirm(dono, 'M03', '65000', '300000')).status).toBe(409);
    expect(corpo(await confirm(dono, 'M03', '65000', '300000'))).toContain('TAX_ASSESSMENT_ALREADY_CONFIRMED');

    // Item 16: os GET do X7 servem; o filtro tributo aceita PIS/COFINS.
    const lista = await request(app).get(BASE).query({ unitId: dono.unitId, anoCalendario: 2026, tributo: 'PIS' }).set(authHeader(dono));
    expect(lista.status).toBe(200);
    expect(lista.body.data.map((r: { tributo: string; periodo: string }) => [r.tributo, r.periodo])).toEqual([['PIS', 'M03']]);
    const um = await request(app).get(`${BASE}/${ok.body.data.cofins.id}`).query({ unitId: dono.unitId }).set(authHeader(dono));
    expect(um.status).toBe(200);
    expect(mem(um.body.data.memoria, 'DEBITO')).toBe('300000');

    // PR-3 (item 18): o reconcile do X7 serve a linha de PIS; sem as contas de PIS/Cofins no perfil ⇒ 400 nomeando a
    // conta (F-TA-7), nunca as contas da CSLL.
    const rec = await request(app).post(`${BASE}/${ok.body.data.pis.id}/provisao`).set(authHeader(dono)).send({ unitId: dono.unitId });
    expect(rec.status).toBe(400);
    expect(corpo(rec)).toContain('despesa de PIS');
    expect(await prisma.journalEntry.count({ where: { userId: dono.id, sourceType: 'tax.assessment.provision' } })).toBe(0);

    // O X7 não enxerga as linhas de PIS/Cofins: o T01 de IRPJ/CSLL confirma normalmente.
    const x7 = await request(app).post(BASE).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo: 'T01', expectedAPagarCents: { IRPJ: '480000', CSLL: '288000' } });
    expect(x7.status).toBe(201);

    // Substituição (item 14): supersedesIds com as 2 linhas vivas.
    const sub = await confirm(dono, 'M03', '65000', '300000', { supersedesIds: [ok.body.data.pis.id, ok.body.data.cofins.id] });
    expect(sub.status).toBe(201);
    expect(sub.body.data.pis.supersedesId).toBe(ok.body.data.pis.id);
    const pis = (await linhas(dono)).filter((r) => r.tributo === 'PIS');
    expect(Object.fromEntries(pis.map((r) => [r.id, r.status]))).toEqual({ [ok.body.data.pis.id]: 'SUPERSEDED', [sub.body.data.pis.id]: 'CONFIRMED' });
    expect((await eventos(dono, 'tax.assessment.superseded')).map((e) => e.tributo).sort()).toEqual(['COFINS', 'PIS']);
  });

  it('BE-INCR-H1-REFERENCIAL-3-4 (review #630 achado 5): Presumido M03 com 3.4 — base (100.000 + 10.000) ⇒ PIS 715,00 / Cofins 3.300,00', async () => {
    const dono = await novoDono('PRESUMIDO');
    await lancar(dono, dono.unitId, '2026-03-10', 100_000_00);
    await lancar(dono, dono.unitId, '2026-03-20', 10_000_00, '1.1', '3.4');
    const p = await preview(dono, 'M03');
    expect(p.status).toBe(200);
    expect(p.body.data.pis).toMatchObject({ baseCents: '11000000', devidoCents: '71500' });
    expect(p.body.data.cofins).toMatchObject({ devidoCents: '330000' });
    expect((p.body.data.pis.memoria as { codigo: string; valorCents: string }[]).find((m) => m.codigo === 'RECEITA_NAO_USO')?.valorCents).toBe('1000000');
  });

  it('23 (a)(b)(c) / itens 6, 8, 11: Real — crédito da NF-e (nova + DERIVADO) > débito ⇒ saldo credor; M02 o consome; ordem e "de trás para frente"', async () => {
    const dono = await novoDono('REAL');
    await lancar(dono, dono.unitId, '2026-01-15', 100_00);
    await nota(dono, '2026-01-10', 56_00, { pisCents: 10_00, cofinsCents: 46_00 });
    await nota(dono, '2026-01-31', 9_25); // nota antiga ⇒ 925 × 165/925 = 165 / 760
    await nota(dono, '2026-02-01', 1_000_00, { pisCents: 165_00, cofinsCents: 835_00 }); // fevereiro — fora do M01

    const saldo = { saldoCredorAnterior: { PIS: '100', COFINS: '200' } }; // 1º mês apurado (F-PCB-2 a)
    const p = await preview(dono, 'M01', saldo);
    expect(p.status).toBe(200);
    const { pis, cofins } = p.body.data;
    expect(pis).toMatchObject({ modo: 'PIS_COFINS_NAO_CUMULATIVO', codigoReceita: '691201', devidoCents: '165', aPagarCents: '0', saldoNegativoCents: '1100' });
    expect(cofins).toMatchObject({ codigoReceita: '585601', devidoCents: '760', aPagarCents: '0', saldoNegativoCents: '4800' });
    // 23 (c): Σ PIS + Σ Cofins das NF-e do mês = Σ amountCents das linhas PIS_COFINS (5.600 + 925)
    const somaNfe = ['CREDITO_NFE', 'CREDITO_NFE_DERIVADO'].reduce((s, c) => s + Number(mem(pis.memoria, c)) + Number(mem(cofins.memoria, c)), 0);
    expect(somaNfe).toBe(56_00 + 9_25);
    expect([mem(pis.memoria, 'CREDITO_NFE_DERIVADO'), mem(cofins.memoria, 'CREDITO_NFE_DERIVADO')]).toEqual(['165', '760']);
    expect(pis.memoria.find((m: Linha) => m.codigo === 'SALDO_CREDOR_ANTERIOR').descricao).toContain('informado');
    expect(p.body.data.avisos.join(' ')).toContain('derivado por 165:760');
    expect((await confirm(dono, 'M01', '0', '0', saldo)).status).toBe(201);

    // M02: o saldo credor é lido de M01 — informar de novo ⇒ 400.
    await lancar(dono, dono.unitId, '2026-02-15', 100_000_00);
    const informado = await preview(dono, 'M02', saldo);
    expect(informado.status).toBe(400);
    expect(corpo(informado)).toContain('saldoCredorAnterior só no 1º mês apurado');
    const m02 = await preview(dono, 'M02');
    expect(m02.status).toBe(200);
    // crédito de fevereiro (16.500 / 83.500) + saldo de janeiro (1.100 / 4.800)
    expect(m02.body.data.pis).toMatchObject({ devidoCents: '165000', aPagarCents: String(165_000 - 16_500 - 1_100), saldoNegativoCents: '0' });
    expect(m02.body.data.cofins).toMatchObject({ devidoCents: '760000', aPagarCents: String(760_000 - 83_500 - 4_800) });
    expect(m02.body.data.pis.memoria.find((m: Linha) => m.codigo === 'SALDO_CREDOR_ANTERIOR')).toMatchObject({ valorCents: '1100', descricao: expect.stringContaining('M01/2026') });
    expect((await confirm(dono, 'M02', m02.body.data.pis.aPagarCents, m02.body.data.cofins.aPagarCents)).status).toBe(201);

    // Ordem (item 11): M04 sem M03 ⇒ 409 na prévia e na confirmação.
    for (const r of [await preview(dono, 'M04'), await confirm(dono, 'M04', '0', '0')]) {
      expect(r.status).toBe(409);
      expect(corpo(r)).toContain('TAX_ASSESSMENT_ORDER');
    }
    // Item 14 + LEGAL-PARAMS PR-4 (dono 07/10 "Abrir cascata no PIS/Cofins"): substituir M01 com M02 confirmado derruba
    // o M02 junto e o devolve em `reconfirmar` (antes: 409 "de trás para frente").
    const m01 = (await linhas(dono)).filter((r) => r.periodo === 'M01').map((r) => r.id);
    const idsM02 = (await linhas(dono)).filter((r) => r.periodo === 'M02').map((r) => r.id);
    const tras = await confirm(dono, 'M01', '0', '0', { ...saldo, supersedesIds: m01 });
    expect(tras.status).toBe(201);
    expect(tras.body.data.reconfirmar).toEqual(['M02/2026']);
    const depois = await linhas(dono);
    expect(depois.filter((r) => [...m01, ...idsM02].includes(r.id)).every((r) => r.status === 'SUPERSEDED')).toBe(true);
    expect(depois.filter((r) => r.status === 'CONFIRMED').map((r) => r.periodo)).toEqual(['M01', 'M01']);
  });

  it('item 8 / 23 (d): Real com outros créditos e retenções; cumulativo com outros créditos ⇒ 400; ajuste acima da receita ⇒ 400; aviso de ajustes', async () => {
    const real = await novoDono('REAL');
    await lancar(real, real.unitId, '2026-05-10', 10_000_00);
    const r = await preview(real, 'M05', {
      outrosCreditos: [{ inciso: 'IV_ALUGUEL_PJ', baseCents: '200000', documento: 'contrato de locação' }],
      retencoes: [{ tributo: 'COFINS', valorCents: '1000' }],
    });
    expect(r.status).toBe(200);
    // débito 16.500 / 76.000; aluguel 2.000,00 × 1,65% = 3.300 / × 7,6% = 15.200
    expect(r.body.data.pis).toMatchObject({ devidoCents: '16500', aPagarCents: String(16_500 - 3_300) });
    expect(r.body.data.cofins).toMatchObject({ aPagarCents: String(76_000 - 15_200 - 1_000) });
    expect(r.body.data.pis.memoria.find((m: Linha) => m.codigo === 'CREDITO_IV_ALUGUEL_PJ_1').fonte).toBe('Lei 10.833/2003 art. 3º IV');

    const presumido = await novoDono('PRESUMIDO');
    await lancar(presumido, presumido.unitId, '2026-05-10', 10_000_00);
    await lancar(presumido, presumido.unitId, '2026-05-11', 2_000_00, '1.1', '3.3'); // revenda
    const cum = await preview(presumido, 'M05', { outrosCreditos: [{ inciso: 'III_ENERGIA', baseCents: '100' }] });
    expect(cum.status).toBe(400);
    expect(corpo(cum)).toContain('cumulativo não tem crédito');
    const acima = await preview(presumido, 'M05', { ajustesBase: [{ tipo: 'ALIQUOTA_ZERO_REVENDA', valorCents: '200001' }] });
    expect(acima.status).toBe(400);
    expect(corpo(acima)).toContain('ALIQUOTA_ZERO_REVENDA');
    const semDoc = await preview(presumido, 'M05', { ajustesBase: [{ tipo: 'COTA_PARTE_PARCEIRO', valorCents: '100' }] });
    expect(semDoc.status).toBe(400);
    expect(corpo(semDoc)).toContain('contrato de parceria');
    const aviso = await preview(presumido, 'M05');
    expect(aviso.status).toBe(200);
    expect(aviso.body.data.avisos.join(' ')).toContain('ajustes não informados: a base tributa toda a receita');
    expect(aviso.body.data.pis.baseCents).toBe('1200000');
  });

  it('23 (e) / item 9: 2027 ⇒ 400; SIMPLES ⇒ 400; caixa ⇒ 400; unidade divergente (REAL + CUMULATIVO) ⇒ 400; multiunidade ⇒ 400; perfil ausente ⇒ 400', async () => {
    const dono = await novoDono('PRESUMIDO');
    const em2027 = await request(app).post(`${BASE}/pis-cofins/preview`).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2027, periodo: 'M01' });
    expect(em2027.status).toBe(400);
    expect(corpo(em2027)).toContain('fonte da linha: IN RFB 2.121/2022');

    const semPerfil = await request(app).post(`${BASE}/pis-cofins/preview`).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2025, periodo: 'M12' });
    expect(semPerfil.status).toBe(400);
    expect(corpo(semPerfil)).toContain('perfil fiscal da empresa de 2025 ausente');

    const simples = await novoDono('SIMPLES');
    for (const r of [await preview(simples, 'M01'), await confirm(simples, 'M01', '0', '0')]) {
      expect(r.status).toBe(400);
      expect(corpo(r)).toContain('DAS');
    }

    const caixa = await novoDono('PRESUMIDO', { empresa: { ecfIndRecReceita: '1' } });
    const c = await preview(caixa, 'M01');
    expect(c.status).toBe(400);
    expect(corpo(c)).toContain('IN RFB 2.121/2022 art. 127');

    const divergente = await novoDono('REAL', { modalidade: 'CUMULATIVO' });
    const d = await preview(divergente, 'M01');
    expect(d.status).toBe(400);
    expect(corpo(d)).toContain('diverge da modalidade');

    const multi = await novoDono('PRESUMIDO');
    await lancar(multi, multi.unitId, '2026-04-10', 1_000_00);
    await lancar(multi, 'unit-x8-filial', '2026-04-20', 1_000_00);
    await lancar(multi, 'unit-x8-outra', '2026-05-01', 1_000_00); // maio — fora do M04
    const m = await preview(multi, 'M04');
    expect(m.status).toBe(400);
    expect(corpo(m)).toContain('unit-x8-filial');
    expect(corpo(m)).not.toContain('unit-x8-outra');

    for (const d2 of [simples, caixa, divergente, multi]) expect(await linhas(d2)).toHaveLength(0);
  });

  it('23 (g): a base do Real do X7 (LAIR) inclui a despesa de PIS/Cofins provisionada — fora da guarda de circularidade', async () => {
    const dono = await novoDono('REAL', { empresa: { lucroRealObrigatorio: true } });
    await lancar(dono, dono.unitId, '2026-02-10', 100_000_00);
    await lancar(dono, dono.unitId, '2026-03-31', 1_650_00, '4.9.3', '2.1.9.3'); // no lugar da provisão do PR-3: D despesa PIS / C PIS a recolher
    await prisma.lalurParteBClosing.create({ data: { userId: dono.id, unitId: dono.unitId, year: 2026, quarter: 'T01', balancesSha256: 'x' } });
    const p = await request(app).post(`${BASE}/preview`).set(authHeader(dono)).send({ unitId: dono.unitId, anoCalendario: 2026, periodo: 'T01' });
    expect(p.status).toBe(200);
    expect(mem(p.body.data.irpj.memoria, 'LAIR')).toBe(String(100_000_00 - 1_650_00));
  });
});

describe('X8 PR-2 — 23 (f): a ECF Presumido de um ano com provisão de PIS/Cofins lançada gera (F-PCB-1R a, dono 13/10: dedução Revenue, fora do gate só pelo perfil)', () => {
  const DONO = 'u-x8-pr2-ecf';
  const UNIDADE = 'unit-x8-pr2-ecf';
  const scope: AccountingScope = { ownerUserId: DONO, actorUserId: DONO, unitId: UNIDADE, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };
  const dto = {
    unitId: UNIDADE,
    year: 2025,
    declarant: {
      cnpj: '11222333000181', nome: 'SALAO TESTE LTDA', codNat: '2062', cnaeFiscal: '9602501', endereco: 'RUA DAS FLORES', num: '100', bairro: 'CENTRO',
      uf: 'DF', codMun: '5300108', cep: '70000000', numTel: '6133334444', email: 'salao@teste.com',
    },
    fiscal: { indAliqCsll: '1', indRecReceita: '2' },
    signers: [
      { identNom: 'CONTADOR', identCpfCnpj: '11122233396', identQualif: '900', indCrc: 'DF-123456/O-1', email: 'c@d.com', fone: '6133334444' },
      { identNom: 'SOCIO', identCpfCnpj: '98765432100', identQualif: '205', email: 's@d.com', fone: '6133335555' },
    ],
    // BE-INCR-ECF-Y600: o Y600 exige ≥ 1 ocorrência (item 11); sem sócio cadastrado, um dirigente transiente (item 5).
    socios: [] as SpedEcfRequestDto['socios'],
    dirigentes: [{ nome: 'DIRETORA', cpf: '52998224725', qualif: '10', dtAltSoc: '2020-01-01', valores: { remTrabCents: 0, lucDivCents: 0, jurCapCents: 0, demRendCents: 0, irRetCents: 0 } }] as SpedEcfRequestDto['dirigentes'],
  } as SpedEcfRequestDto;

  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' } });
    for (const acc of [
      { code: '1.1.1', nature: 'Asset' },
      { code: '2.1.9.3', nature: 'Liability' },
      { code: '2.1.9.4', nature: 'Liability' },
      { code: '2.3.1', nature: 'Equity' },
      { code: '3.1', nature: 'Revenue' },
      { code: '3.6.1', nature: 'Revenue' },
      { code: '3.6.2', nature: 'Revenue' },
    ]) {
      await prisma.account.create({ data: { userId: DONO, unitId: UNIDADE, name: acc.code, ...acc, acceptsEntries: true } });
    }
    const id = async (code: string) => (await prisma.account.findFirstOrThrow({ where: { userId: DONO, unitId: UNIDADE, code } })).id;
    await prisma.fiscalProfile.create({
      data: {
        userId: DONO, unitId: UNIDADE, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO',
        pisDespesaAccountId: await id('3.6.1'), cofinsDespesaAccountId: await id('3.6.2'),
        pisRecolherAccountId: await id('2.1.9.3'), cofinsRecolherAccountId: await id('2.1.9.4'),
      },
    });
    await prisma.accountingPeriod.create({ data: { userId: DONO, unitId: UNIDADE, year: 2025, month: 10, status: 'OPEN', openedAt: new Date() } });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('receita de serviço + D dedução de PIS/Cofins (3.6.x) / C a recolher ⇒ a ECF sai, com o serviço em P200(8) sem a dedução', async () => {
    const posting = ApplicationFactory.getInstance().getPostingService();
    await posting.postEntry(scope, {
      unitId: UNIDADE, date: '2025-10-15', sourceType: 'manual', description: 'Serviço prestado em outubro',
      lines: [
        { accountCode: '1.1.1', debitCents: 1_000_000, creditCents: 0 },
        { accountCode: '3.1', debitCents: 0, creditCents: 1_000_000 },
      ],
    });
    await posting.postEntry(scope, {
      unitId: UNIDADE, date: '2025-10-31', sourceType: 'manual', description: 'Provisão de PIS/Cofins de outubro (no lugar da do PR-3)',
      lines: [
        { accountCode: '3.6.1', debitCents: 6_500, creditCents: 0 },
        { accountCode: '3.6.2', debitCents: 30_000, creditCents: 0 },
        { accountCode: '2.1.9.3', debitCents: 0, creditCents: 6_500 },
        { accountCode: '2.1.9.4', debitCents: 0, creditCents: 30_000 },
      ],
    });
    const job = await ApplicationFactory.getInstance().getSpedEcfGenerationService().generate(scope, dto);
    const row = await prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id: job.id } });
    const text = (await readFile(resolveReadPath(row.storageKey!))).toString('latin1');
    expect(text).toContain('|P200|8||10000,00|');
  });

  it('a mesma dedução, com o perfil sem as contas ⇒ 400 unmappedRevenueAccounts (é o perfil que tira do gate, não o código)', async () => {
    await prisma.fiscalProfile.update({
      where: { userId_unitId: { userId: DONO, unitId: UNIDADE } },
      data: { pisDespesaAccountId: null, cofinsDespesaAccountId: null },
    });
    const err = await ApplicationFactory.getInstance().getSpedEcfGenerationService().generate(scope, dto).catch((e: unknown) => e);
    expect((err as { details?: unknown }).details).toEqual({
      unmappedRevenueAccounts: [
        { code: '3.6.1', name: '3.6.1' },
        { code: '3.6.2', name: '3.6.2' },
      ],
    });
  });
});
