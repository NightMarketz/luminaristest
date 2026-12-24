/**
 * FIX-TESTES item 5, lote 6 (BRIEF `docs/accounting/FIX-MENSAGENS-ID-INTERNO-brief.md`; inventário
 * `docs/operating-manual/MENSAGENS-ID-INTERNO-2026-11-05.md`). A mensagem que o operador lê nomeia a apuração, o lançamento
 * e a conta pelo rótulo (F-MSG-2 a1), nunca pelo cuid. Um caso por site do lote 6: IBS/CBS (3), Simples (1), IRPJ/CSLL (3) e, no
 * complemento, a confirmação que não casa com a apuração viva: IRPJ/CSLL (1) e PIS/COFINS (2).
 *
 * Rótulos: apuração = tributo + período; lançamento = nº + data + descrição; conta do perfil fiscal = papel da conta. A
 * apuração é da empresa, não da unidade: quando ela foi lida em outra unidade, a mensagem diz só "outra apuração".
 *
 * Estado que a HTTP não produz (vínculo perdido, provisão estornada fora do fluxo, memória alterada, conta apagada) é montado
 * pelo prisma. A conta do Simples é lida pelo método privado: a provisão do DAS é best-effort e a recusa só vai ao log.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const TAX = '/api/accounting/tax-assessments';
const IBS = '/api/accounting/ibs-cbs-assessments';
type U = { id: string; username: string };
type Cena = { dono: U; unitId: string; contas: Record<string, string> };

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

const CONTAS = [
  { code: '1.1.1', name: 'Banco', nature: 'Asset' },
  { code: '2.3.1', name: 'Lucros ou Prejuízos Acumulados', nature: 'Equity' },
  { code: '3.1', name: 'Receita de Serviços', nature: 'Revenue' },
  { code: '3.3', name: 'Receita de Revenda de Mercadorias', nature: 'Revenue' },
  { code: '4.9.1', name: 'IRPJ', nature: 'Expense' },
  { code: '4.9.2', name: 'CSLL', nature: 'Expense' },
  { code: '2.1.9.1', name: 'IRPJ a recolher', nature: 'Liability' },
  { code: '2.1.9.2', name: 'CSLL a recolher', nature: 'Liability' },
  { code: '2.1.8.01', name: 'IBS a Recolher', nature: 'Liability' },
];

/** Um dono por caso: a apuração é da empresa (dono), e cada caso confirma a sua. */
async function cena(tag: string, ano: number): Promise<Cena> {
  const dono = await prisma.user.create({ data: { name: tag, username: `msg-l6-${tag}`, email: `msg-l6-${tag}@test.local`, password: 'x', role: 'USER' } });
  const unitId = `unit-l6-${tag}`;
  await seedUnit({ userId: dono.id, id: unitId });
  const contas: Record<string, string> = {};
  for (const c of CONTAS) contas[c.code] = (await prisma.account.create({ data: { userId: dono.id, unitId, ...c, acceptsEntries: true } })).id;
  for (let month = 1; month <= 12; month++) {
    await prisma.accountingPeriod.create({ data: { userId: dono.id, unitId, year: ano, month, status: 'OPEN', openedAt: new Date() } });
  }
  await prisma.companyFiscalProfile.create({ data: { userId: dono.id, anoCalendario: ano, regime: 'PRESUMIDO', ecfIndAliqCsll: '1', ecfIndRecReceita: '2' } });
  await prisma.fiscalProfile.create({
    data: {
      userId: dono.id, unitId, regimeTributario: 'PRESUMIDO', pisCofinsRegime: 'CUMULATIVO',
      irpjDespesaAccountId: contas['4.9.1'], csllDespesaAccountId: contas['4.9.2'], irpjRecolherAccountId: contas['2.1.9.1'], csllRecolherAccountId: contas['2.1.9.2'],
      ibsRecolherAccountId: contas['2.1.8.01'],
    },
  });
  return { dono, unitId, contas };
}

/** Outra unidade do mesmo dono: é dela que o operador pede a conclusão da provisão. */
async function outraUnidade(c: Cena): Promise<string> {
  const id = `${c.unitId}-b`;
  await seedUnit({ userId: c.dono.id, id });
  return id;
}

async function confirmarTrimestre(c: Cena, ano: number, supersedesIds?: string[]) {
  const corpo = { unitId: c.unitId, anoCalendario: ano, periodo: 'T01' };
  const p = await request(app).post(`${TAX}/preview`).set(authHeader(c.dono)).send(corpo);
  expect({ status: p.status, body: p.status === 200 ? undefined : p.body }).toEqual({ status: 200, body: undefined });
  return request(app)
    .post(TAX)
    .set(authHeader(c.dono))
    .send({ ...corpo, expectedAPagarCents: { IRPJ: p.body.data.irpj.aPagarCents, CSLL: p.body.data.csll.aPagarCents }, ...(supersedesIds ? { supersedesIds } : {}) });
}

/** PIS/COFINS de um mês de 2026 (a pagar conferido pela prévia, como a tela faria). */
async function confirmarMes(c: Cena, periodo: string, supersedesIds?: string[]) {
  const corpo = { unitId: c.unitId, anoCalendario: 2026, periodo };
  const p = await request(app).post(`${TAX}/pis-cofins/preview`).set(authHeader(c.dono)).send(corpo);
  expect({ status: p.status, body: p.status === 200 ? undefined : p.body }).toEqual({ status: 200, body: undefined });
  return request(app)
    .post(`${TAX}/pis-cofins`)
    .set(authHeader(c.dono))
    .send({ ...corpo, expectedAPagarCents: { PIS: p.body.data.pis.aPagarCents, COFINS: p.body.data.cofins.aPagarCents }, ...(supersedesIds ? { supersedesIds } : {}) });
}

/** Os ids das duas apurações de uma confirmação aceita. */
function idsDe(r: request.Response, ...tributos: string[]): string[] {
  expect({ status: r.status, body: r.status === 201 ? undefined : r.body }).toEqual({ status: 201, body: undefined });
  return tributos.map((t) => r.body.data[t].id as string);
}

async function receita(c: Cena, ano: number) {
  await ApplicationFactory.getInstance()
    .getPostingService()
    .postEntry(resolveAccountingScopeInternal({ userId: c.dono.id }, c.unitId), {
      unitId: c.unitId, date: `${ano}-02-10`, sourceType: 'manual', description: 'Serviço',
      lines: [{ accountCode: '1.1.1', debitCents: 10_000_000, creditCents: 0 }, { accountCode: '3.1', debitCents: 0, creditCents: 10_000_000 }],
    });
}

const reconcileTax = (c: Cena, id: string, unitId = c.unitId) => request(app).post(`${TAX}/${id}/provisao`).set(authHeader(c.dono)).send({ unitId });
const reconcileIbs = (c: Cena, id: string, unitId = c.unitId) => request(app).post(`${IBS}/${id}/provisao`).set(authHeader(c.dono)).query({ unitId });

/** Vínculo perdido + lançamento estornado: o estado "estornada fora do fluxo". Devolve o id do lançamento. */
async function estornarForaDoFluxo(sourceId: string): Promise<{ id: string; entryNumber: number | null }> {
  const e = await prisma.journalEntry.findFirstOrThrow({ where: { sourceId } });
  await prisma.journalEntry.update({ where: { id: e.id }, data: { status: 'Reversed' } });
  return e;
}

async function confirmarIbs(c: Cena) {
  await prisma.fiscalDocument.create({
    data: {
      userId: c.dono.id, unitId: c.unitId, kind: 'NFSE', status: 'AUTHORIZED', saleId: `s-${c.unitId}`, saleKey: `s-${c.unitId}`, anchorEntryId: `e-${c.unitId}`,
      ambiente: 'producao', partner: 'manual', serie: 1, dCompet: '2027-02-10', vServCents: 100_000n, vIbsCents: 1_000n, vCbsCents: 0n,
    },
  });
  const r = await request(app).post(IBS).set(authHeader(c.dono)).send({ unitId: c.unitId, anoCalendario: 2027, mes: 2, tributo: 'IBS', expectedSupersedesId: null });
  expect({ status: r.status, body: r.status === 201 ? undefined : r.body }).toEqual({ status: 201, body: undefined });
  return r.body.data.assessment as { id: string; provisaoEntryId: string | null };
}

describe('FIX-MENSAGENS-ID-INTERNO lote 6 — apuração, lançamento e conta pelo rótulo, nunca pelo cuid', () => {
  beforeAll(() => pushTestSchema(), 120000);
  afterAll(() => prisma.$disconnect());

  it('IBS/CBS: reclassificação estornada fora do fluxo ⇒ tributo + mês e o lançamento; de outra unidade ⇒ "outra apuração"', async () => {
    const c = await cena('ibs-estorno', 2027);
    const a = await confirmarIbs(c);
    await prisma.consumptionTaxAssessment.update({ where: { id: a.id }, data: { provisaoEntryId: null } });
    const e = await estornarForaDoFluxo(a.id);

    const r = await reconcileIbs(c, a.id);
    nomeiaSemId(r, 400, `A reclassificação da apuração de IBS de 02/2027 (lançamento nº ${e.entryNumber} de 28/02/2027 — IBS 02/2027: receita → IBS a recolher) foi estornada`, a.id, e.id);

    const b = await reconcileIbs(c, a.id, await outraUnidade(c));
    nomeiaSemId(b, 400, 'A reclassificação de outra apuração foi estornada fora do fluxo', a.id, e.id, '02/2027', 'lançamento');
  });

  it('IBS/CBS: memória que não fecha com os documentos ⇒ tributo + mês; de outra unidade ⇒ "outra apuração", sem valores', async () => {
    const c = await cena('ibs-memoria', 2027);
    await prisma.fiscalProfile.updateMany({ where: { userId: c.dono.id }, data: { ibsRecolherAccountId: null } });
    const a = await confirmarIbs(c);
    expect(a.provisaoEntryId).toBeNull();
    await prisma.fiscalProfile.updateMany({ where: { userId: c.dono.id }, data: { ibsRecolherAccountId: c.contas['2.1.8.01'] } });
    const row = await prisma.consumptionTaxAssessment.findUniqueOrThrow({ where: { id: a.id } });
    const memoria = (row.memoria as Array<{ codigo: string; valorCents: string }>).map((l) => (l.codigo === 'RECLASSIFICACAO_SERVICO' ? { ...l, valorCents: '999' } : l));
    await prisma.consumptionTaxAssessment.update({ where: { id: a.id }, data: { memoria } });

    nomeiaSemId(await reconcileIbs(c, a.id), 400, 'apuração de IBS de 02/2027: reclassificação (999 + 0) difere dos débitos dos documentos (1000)', a.id);
    nomeiaSemId(await reconcileIbs(c, a.id, await outraUnidade(c)), 400, 'outra apuração: a reclassificação difere dos débitos dos documentos', a.id, '02/2027', '999');
  });

  it('IBS/CBS: conta do perfil fiscal apagada ⇒ papel da conta', async () => {
    const c = await cena('ibs-conta', 2027);
    await prisma.account.update({ where: { id: c.contas['2.1.8.01'] }, data: { deletedAt: new Date() } });
    const a = await confirmarIbs(c);
    expect(a.provisaoEntryId).toBeNull();
    nomeiaSemId(await reconcileIbs(c, a.id), 400, 'Conta de IBS a recolher não encontrada na unidade da apuração', a.id, c.contas['2.1.8.01']);
  });

  it('Simples: conta do perfil fiscal apagada ⇒ papel da conta (a recusa vai ao log da provisão pendente)', async () => {
    const c = await cena('simples-conta', 2026);
    const id = c.contas['4.9.1'];
    await prisma.account.update({ where: { id }, data: { deletedAt: new Date() } });
    const service = ApplicationFactory.getInstance().getSimplesApuracaoService() as unknown as { conta(scope: unknown, id: string, rotulo: string): Promise<string> };
    const erro = await service.conta(resolveAccountingScopeInternal({ userId: c.dono.id }, c.unitId), id, 'Simples Nacional a recolher').catch((e: unknown) => e);
    const { statusCode, message } = erro as { statusCode: number; message: string };
    nomeiaSemId({ status: statusCode, body: { message } }, 400, 'Conta de Simples Nacional a recolher não encontrada nesta unidade', id);
  });

  it('IRPJ/CSLL: trimestre já confirmado ⇒ tributo + período de cada apuração; lida em outra unidade ⇒ "outra apuração"', async () => {
    const c = await cena('tax-vivas', 2026);
    await receita(c, 2026);
    const ok = await confirmarTrimestre(c, 2026);
    expect(ok.status).toBe(201);
    const ids = [ok.body.data.irpj.id as string, ok.body.data.csll.id as string];

    const r = await confirmarTrimestre(c, 2026);
    expect(r.body).toMatchObject({ code: 'TAX_ASSESSMENT_ALREADY_CONFIRMED' });
    nomeiaSemId(r, 409, 'apuração de IRPJ do 1º trimestre/2026', ...ids);
    expect(r.body.message).toContain('apuração de CSLL do 1º trimestre/2026');

    await prisma.taxAssessment.updateMany({ where: { id: { in: ids } }, data: { unitId: await outraUnidade(c) } });
    nomeiaSemId(await confirmarTrimestre(c, 2026), 409, 'já tem apuração confirmada (outra apuração)', ...ids, 'IRPJ', 'CSLL');
  });

  it('IRPJ/CSLL: supersedesIds de apuração já substituída ⇒ a mensagem nomeia as vivas, sem repetir id', async () => {
    const c = await cena('tax-estranhos', 2026);
    const velhas = idsDe(await confirmarTrimestre(c, 2026), 'irpj', 'csll');
    const vivas = idsDe(await confirmarTrimestre(c, 2026, velhas), 'irpj', 'csll');

    const r = await confirmarTrimestre(c, 2026, velhas);
    expect(r.body).toMatchObject({ code: 'TAX_ASSESSMENT_SUPERSEDES' });
    nomeiaSemId(r, 409, 'viva de T01/2026 (apuração de CSLL do 1º trimestre/2026, apuração de IRPJ do 1º trimestre/2026).', ...velhas, ...vivas);
  });

  it('PIS/COFINS: mês já confirmado ⇒ tributo + período de cada apuração; lida em outra unidade ⇒ "outra apuração"', async () => {
    const c = await cena('pis-viva', 2026);
    const ids = idsDe(await confirmarMes(c, 'M01'), 'pis', 'cofins');

    const r = await confirmarMes(c, 'M01');
    expect(r.body).toMatchObject({ code: 'TAX_ASSESSMENT_ALREADY_CONFIRMED' });
    nomeiaSemId(r, 409, 'M01/2026 já tem apuração confirmada (apuração de COFINS de 01/2026, apuração de PIS de 01/2026)', ...ids);

    await prisma.taxAssessment.updateMany({ where: { id: { in: ids } }, data: { unitId: await outraUnidade(c) } });
    nomeiaSemId(await confirmarMes(c, 'M01'), 409, 'já tem apuração confirmada (outra apuração)', ...ids, 'PIS', 'COFINS');
  });

  it('PIS/COFINS: supersedesIds que não é a viva ⇒ nomeia as vivas do mês; mês sem confirmação ⇒ diz que não há; outra unidade ⇒ "outra apuração"', async () => {
    const c = await cena('pis-estranhos', 2026);
    const velhas = idsDe(await confirmarMes(c, 'M01'), 'pis', 'cofins');
    const vivas = idsDe(await confirmarMes(c, 'M01', velhas), 'pis', 'cofins');

    const r = await confirmarMes(c, 'M01', velhas);
    expect(r.body).toMatchObject({ code: 'TAX_ASSESSMENT_SUPERSEDES' });
    nomeiaSemId(r, 409, 'viva de M01/2026 (apuração de COFINS de 01/2026, apuração de PIS de 01/2026).', ...velhas, ...vivas);
    nomeiaSemId(await confirmarMes(c, 'M02', velhas), 409, 'M02/2026 não tem apuração confirmada', ...velhas, ...vivas);

    await prisma.taxAssessment.updateMany({ where: { id: { in: vivas } }, data: { unitId: await outraUnidade(c) } });
    nomeiaSemId(await confirmarMes(c, 'M01', velhas), 409, 'viva de M01/2026 (outra apuração).', ...velhas, ...vivas, 'PIS', 'COFINS');
  });

  it('IRPJ/CSLL: provisão estornada fora do fluxo ⇒ tributo + período e o lançamento; de outra unidade ⇒ "outra apuração"', async () => {
    const c = await cena('tax-estorno', 2026);
    await receita(c, 2026);
    const ok = await confirmarTrimestre(c, 2026);
    const id = ok.body.data.irpj.id as string;
    await prisma.taxAssessment.update({ where: { id }, data: { provisaoEntryId: null } });
    const e = await estornarForaDoFluxo(id);

    nomeiaSemId(
      await reconcileTax(c, id), 400,
      `A provisão da apuração de IRPJ do 1º trimestre/2026 (lançamento nº ${e.entryNumber} de 31/03/2026 — Provisão de IRPJ — T01/2026) foi estornada`,
      id, e.id,
    );
    nomeiaSemId(await reconcileTax(c, id, await outraUnidade(c)), 400, 'A provisão de outra apuração foi estornada fora do fluxo', id, e.id, 'IRPJ', 'lançamento');
  });

  it('IRPJ/CSLL: conta do perfil fiscal apagada ⇒ papel da conta', async () => {
    const c = await cena('tax-conta', 2026);
    await receita(c, 2026);
    await prisma.account.update({ where: { id: c.contas['4.9.1'] }, data: { deletedAt: new Date() } });
    const ok = await confirmarTrimestre(c, 2026);
    expect(ok.body.data.irpj.provisaoPendente).toBe(true);
    const id = ok.body.data.irpj.id as string;
    nomeiaSemId(await reconcileTax(c, id), 400, 'Conta de despesa de IRPJ não encontrada na unidade da apuração', id, c.contas['4.9.1']);
  });
});
