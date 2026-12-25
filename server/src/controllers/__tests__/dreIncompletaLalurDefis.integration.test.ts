/**
 * BE-INCR-DRE-MAPEAMENTO item 19 (lacuna L-20261127-074908-17fd, P0) — o fechamento da Parte B do e-Lalur e a DEFIS leem
 * `incomeStatement().netResult`. Com conta de resultado com saldo e sem seção (a 3.7 "Outra Receita" do usuário) a DRE sai
 * `INVALID` e o resultado, sem a conta. Os dois recusam com 422 `DRE_INCOMPLETA`, sem gravar nada, como a ECD já faz.
 *
 * Controles: a mesma receita na 3.1 passa nas três rotas; saldo da 3.7 só em exercício anterior não recusa o ano sem
 * movimento (zero × histórico), e o `WARNING` de resultado não encerrado também não.
 *
 * App Express REAL (supertest) + SQLite REAL; nada mockado no caminho razão → DRE → LALUR/DEFIS.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';

const app = makeApp();
const ANO = 2025;
const BANCO = '1.1.1.01';
const RECEITA = '3.1';
const OUTRA_RECEITA = '3.7';
const VALOR = 500_000;

interface Cenario {
  user: { id: string; username: string };
  unitId: string;
}

const scopeDe = (c: Cenario) => resolveAccountingScopeInternal({ userId: c.user.id }, c.unitId);

/** Dono próprio por cenário: plano padrão, a 3.7 do usuário pela rota real, perfil do ano e períodos abertos. */
async function cenario(tag: string, perfil: Record<string, unknown>): Promise<Cenario> {
  const u = await prisma.user.create({ data: { name: tag, username: tag, email: `${tag}@test.local`, password: 'x', role: 'USER' } });
  const c: Cenario = { user: { id: u.id, username: u.username }, unitId: `unit-${tag}` };
  await seedUnit({ userId: u.id, id: c.unitId });
  await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(scopeDe(c));
  const conta = await request(app)
    .post('/api/accounting/accounts')
    .set(authHeader(c.user))
    .send({ unitId: c.unitId, code: OUTRA_RECEITA, name: 'Outra Receita', nature: 'Revenue', acceptsEntries: true });
  expect(conta.status).toBe(201);
  await prisma.companyFiscalProfile.create({ data: { userId: u.id, anoCalendario: ANO, createdById: u.id, updatedById: u.id, ...perfil } as never });
  for (const [year, month] of [[ANO - 1, 6], [ANO, 3], [ANO, 6]]) {
    await prisma.accountingPeriod.create({ data: { userId: u.id, unitId: c.unitId, year, month, status: 'OPEN', openedAt: new Date() } });
  }
  return c;
}

async function lancar(c: Cenario, date: string, debito: string, credito: string): Promise<void> {
  await ApplicationFactory.getInstance().getPostingService().postEntry(scopeDe(c), {
    unitId: c.unitId, date, sourceType: 'manual', description: `${debito} a ${credito}`,
    lines: [
      { accountCode: debito, debitCents: VALOR, creditCents: 0 },
      { accountCode: credito, debitCents: 0, creditCents: VALOR },
    ],
  });
}

const RECUSA = { status: 422, code: 'DRE_INCOMPLETA', message: expect.stringContaining('3.7 Outra Receita') };
const resposta = (r: request.Response) => ({ status: r.status, code: r.body.code, message: r.body.message });

beforeAll(() => pushTestSchema());
afterAll(() => prisma.$disconnect());

describe('17fd — POST /api/lalur/parte-b/close com a DRE INVALID', () => {
  const ANUAL = { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL', lucroRealObrigatorio: false };
  const TRIMESTRAL = { regime: 'REAL', lucroRealObrigatorio: true };
  const fechar = (c: Cenario, quarter: string) =>
    request(app).post('/api/lalur/parte-b/close').set(authHeader(c.user)).send({ unitId: c.unitId, year: ANO, quarter });
  const fechamentos = (c: Cenario) => prisma.lalurParteBClosing.count({ where: { userId: c.user.id } });

  it('A00 com saldo na 3.7 ⇒ 422 que nomeia a conta, nenhum fechamento; reclassificado para a 3.1, fecha', async () => {
    const c = await cenario('lalur-dre-a00', ANUAL);
    await lancar(c, `${ANO}-03-10`, BANCO, OUTRA_RECEITA);
    expect(resposta(await fechar(c, 'A00'))).toEqual(RECUSA);
    expect(await fechamentos(c)).toBe(0);

    await lancar(c, `${ANO}-06-10`, OUTRA_RECEITA, RECEITA);
    expect((await fechar(c, 'A00')).status).toBe(200);
    expect(await fechamentos(c)).toBe(1);
  });

  it('T02: a 2ª leitura (fim do T01) também recusa — a 3.7 já zerou no T02, mas o T01 a deixou de fora', async () => {
    const c = await cenario('lalur-dre-t02', TRIMESTRAL);
    // O T02 exige o T01 fechado; com a 3.7 a rota já o recusa, então a linha entra direto (o fechamento feito antes deste gate).
    await prisma.lalurParteBClosing.create({ data: { userId: c.user.id, unitId: c.unitId, year: ANO, quarter: 'T01', balancesSha256: 'x' } });
    await lancar(c, `${ANO}-03-10`, BANCO, OUTRA_RECEITA);
    await lancar(c, `${ANO}-06-10`, OUTRA_RECEITA, RECEITA);
    const r = resposta(await fechar(c, 'T02'));
    expect(r).toEqual(RECUSA);
    expect(r.message).toContain(`31/03/${ANO}`);
    expect(await fechamentos(c)).toBe(1); // só o T01
  });

  it('CONTROLE: a mesma receita na 3.1 ⇒ 200', async () => {
    const c = await cenario('lalur-dre-controle', ANUAL);
    await lancar(c, `${ANO}-03-10`, BANCO, RECEITA);
    expect((await fechar(c, 'A00')).status).toBe(200);
  });

  it('zero × histórico: 3.7 só no ano anterior, não encerrado (DRE do ano em WARNING), e ano sem movimento ⇒ 200', async () => {
    const c = await cenario('lalur-dre-historico', ANUAL);
    await lancar(c, `${ANO - 1}-06-10`, BANCO, OUTRA_RECEITA);
    await lancar(c, `${ANO - 1}-06-11`, BANCO, RECEITA);
    const dre = await ApplicationFactory.getInstance().getAccountingReportService().incomeStatement(scopeDe(c), new Date(`${ANO}-12-31T23:59:59.999Z`));
    expect(dre.reportStatus).toBe('WARNING');
    expect((await fechar(c, 'A00')).status).toBe(200);
  });
});

describe('17fd — GET e PUT /api/accounting/simples/defis/:ano com a DRE INVALID', () => {
  const corpo = (empregadosFim: number) => ({
    empregadosInicio: 2, empregadosFim, ganhosCapitalCents: 0, ganhosRendaVariavelCents: 0, exportacaoDiretaCents: 0,
    exportacaoComercial: [], cotasTesourariaBp: 0, doacoesEleitorais: [],
    socios: [{ contactId: 'ct-1', rendimentosIsentosCents: 0, rendimentosTributaveisCents: 0, participacaoBp: 10_000, irrfCents: 0 }],
  });
  const rota = `/api/accounting/simples/defis/${ANO}`;
  const ler = (c: Cenario) => request(app).get(rota).query({ unitId: c.unitId }).set(authHeader(c.user));
  const gravar = (c: Cenario, empregadosFim: number) =>
    request(app).put(rota).set(authHeader(c.user)).send({ unitId: c.unitId, ...corpo(empregadosFim) });
  const linhas = (c: Cenario) => prisma.simplesDeclaracaoAnual.findMany({ where: { userId: c.user.id } });

  /** Um mês com DAS registrado: a DEFIS espelho só cobre ano apurado aqui. */
  async function optante(tag: string): Promise<Cenario> {
    const c = await cenario(tag, { regime: 'SIMPLES' });
    await prisma.simplesApuracao.create({
      data: {
        userId: c.user.id, unitId: c.unitId, competencia: `${ANO}-03`, regime: 'SIMPLES', valorOficialCents: 0n, numeroDocumento: '1',
        vencimento: `${ANO}-04-20`, totalCalculadoCents: 0n, divergenciaCents: 0n, memoria: { atividades: [] }, tabelaVersao: [],
        status: 'CONFIRMED', createdById: c.user.id,
      },
    });
    return c;
  }

  it('saldo na 3.7 ⇒ 422 no GET e no PUT, e o digitado de antes fica intacto; reclassificado, os dois voltam', async () => {
    const c = await optante('defis-dre-invalid');
    expect((await gravar(c, 3)).status).toBe(200);
    const antes = await linhas(c);
    await lancar(c, `${ANO}-03-10`, BANCO, OUTRA_RECEITA);

    expect(resposta(await ler(c))).toEqual(RECUSA);
    expect(resposta(await gravar(c, 9))).toEqual(RECUSA);
    expect(await linhas(c)).toEqual(antes);

    await lancar(c, `${ANO}-06-10`, OUTRA_RECEITA, RECEITA);
    const depois = await gravar(c, 9);
    expect(depois.status).toBe(200);
    expect(depois.body.data.lucroContabil.valorCents).toBe(VALOR);
    expect(depois.body.data.digitado.empregadosFim).toBe(9);
  });

  it('primeiro PUT com a DRE INVALID ⇒ 422 e nenhuma declaração criada', async () => {
    const c = await optante('defis-dre-primeiro');
    await lancar(c, `${ANO}-03-10`, BANCO, OUTRA_RECEITA);
    expect(resposta(await gravar(c, 3))).toEqual(RECUSA);
    expect(await linhas(c)).toEqual([]);
  });

  it('CONTROLE: a mesma receita na 3.1 ⇒ 200 no GET e no PUT', async () => {
    const c = await optante('defis-dre-controle');
    await lancar(c, `${ANO}-03-10`, BANCO, RECEITA);
    expect((await gravar(c, 3)).status).toBe(200);
    const r = await ler(c);
    expect(r.status).toBe(200);
    expect(r.body.data.lucroContabil.valorCents).toBe(VALOR);
  });

  it('lacuna b104: outra unidade da empresa com movimento no ano ⇒ 400 no GET e no PUT, sem gravar; no ano anterior não impede', async () => {
    const matriz = await optante('defis-multiunidade');
    const filial: Cenario = { user: matriz.user, unitId: 'unit-defis-multiunidade-filial' };
    await seedUnit({ userId: matriz.user.id, id: filial.unitId });
    for (const [year, month] of [[ANO - 1, 6], [ANO, 6]]) {
      await prisma.accountingPeriod.create({ data: { userId: matriz.user.id, unitId: filial.unitId, year, month, status: 'OPEN', openedAt: new Date() } });
    }
    await lancar(matriz, `${ANO}-03-10`, BANCO, RECEITA);
    await lancar(filial, `${ANO - 1}-06-10`, BANCO, RECEITA);
    expect((await ler(matriz)).status).toBe(200);

    await lancar(filial, `${ANO}-06-10`, BANCO, RECEITA);
    for (const r of [await ler(matriz), await gravar(matriz, 3)]) {
      expect(r.status).toBe(400);
      expect(r.body.message).toContain('a DEFIS é uma só por empresa');
      expect(JSON.stringify(r.body)).toContain(filial.unitId);
    }
    expect(await linhas(matriz)).toEqual([]);
  });

  it('zero × histórico: 3.7 só no ano anterior e ano sem movimento ⇒ 200, lucro zero', async () => {
    const c = await optante('defis-dre-historico');
    await lancar(c, `${ANO - 1}-06-10`, BANCO, OUTRA_RECEITA);
    const r = await ler(c);
    expect(r.status).toBe(200);
    expect(r.body.data.lucroContabil.valorCents).toBe(0);
  });
});
