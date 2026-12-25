/**
 * BE-INCR-DP-F0-F1 item 46 (PR-4) — contrato HTTP do trabalhador, do vínculo e das versões: 401 em todas as rotas, 400
 * do DTO e do `reason`, Tier-0 (404 de unidade e de registro alheio), envelope, 201/204, `salarioCents` em string e a
 * porta `EmployeeRowLookup` do factory sobre o motor (linha de `employees` do dono, apagada depois ⇒ marca no read).
 */
import { randomBytes } from 'crypto';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { authHeader, makeApp, pushTestSchema, seedUnit } from '@test/helpers';
import type { ZodType } from 'zod';
import * as R from '@/features/dp/dtos/DpRespostasDto';

// O mesmo cliente, com o evento de consulta ligado: é como a prova de "nenhuma consulta por linha" conta o SQL real.
jest.mock('@/lib/prisma', () => {
  const { PrismaClient: Cliente } = jest.requireActual('generated/prisma');
  return { __esModule: true, default: new Cliente({ log: [{ emit: 'event', level: 'query' }] }) };
});

const app = makeApp();
const UNIT = 'unit-dp-vinc';
const UNIT_OUTRO = 'unit-dp-vinc-outro';
const CUID = 'ckq1x2y3z0000abcd1234efgh';
const CPF = '52998224725';

let dono: { id: string; username: string };
let outro: { id: string; username: string };

async function employeesRow(userId: string): Promise<string> {
  const t = await prisma.dynamicTable.create({ data: { userId, name: 'Employees', internalName: 'employees', category: 'people', schema: { fields: [] } } });
  return (await prisma.dynamicTableData.create({ data: { dynamicTableId: t.id, data: { name: 'Ana' } } })).id;
}

/** Todo log do processo sai por `console` (`lib/logger`); devolve a função que encerra o espião e entrega o texto. */
function espiaLog(): () => string {
  const saida: string[] = [];
  const grava = (...a: unknown[]) => void saida.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const espias = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(grava));
  return () => {
    espias.forEach((e) => e.mockRestore());
    return saida.join('\n');
  };
}

describe('/api/dp trabalhador, vínculo e versões (item 46)', () => {
  beforeAll(async () => {
    process.env.DP_AUDIT_KEYS = `1:${randomBytes(32).toString('base64')}`;
    process.env.DP_AUDIT_KEY_ACTIVE = '1';
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'dpvr', username: 'dpvr-dono', email: 'dpvr@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: dono.id, id: UNIT });
    outro = await prisma.user.create({ data: { name: 'dpvr2', username: 'dpvr-outro', email: 'dpvr2@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: outro.id, id: UNIT_OUTRO });
  }, 120000);
  afterAll(async () => {
    delete process.env.DP_AUDIT_KEYS;
    delete process.env.DP_AUDIT_KEY_ACTIVE;
    await prisma.$disconnect();
  });

  it('401 sem token em todas as rotas', async () => {
    const rotas: [string, string][] = [
      ['get', '/api/dp/trabalhadores'], ['post', '/api/dp/trabalhadores'], ['get', `/api/dp/trabalhadores/${CUID}`],
      ['patch', `/api/dp/trabalhadores/${CUID}`], ['delete', `/api/dp/trabalhadores/${CUID}`],
      ['get', '/api/dp/vinculos'], ['post', '/api/dp/vinculos'], ['get', `/api/dp/vinculos/${CUID}`], ['delete', `/api/dp/vinculos/${CUID}`],
      ['post', `/api/dp/vinculos/${CUID}/versoes`], ['patch', `/api/dp/vinculos/${CUID}/versoes/${CUID}`],
    ];
    for (const [m, p] of rotas) {
      const r = request(app) as unknown as Record<string, (u: string) => request.Test>;
      expect((await r[m](p).query({ unitId: UNIT }).send({})).status).toBe(401);
    }
  });

  it('trabalhador: CPF sem DV ⇒ 400; unidade alheia ⇒ 404; employeeRef do motor; 201 → GET → PATCH → GET alheio 404', async () => {
    const auth = authHeader(dono);
    const corpo = { unitId: UNIT, cpf: CPF, nome: 'Ana', nascimento: '1990-03-10' };
    expect((await request(app).post('/api/dp/trabalhadores').set(auth).send({ ...corpo, cpf: '52998224724' })).status).toBe(400);
    expect((await request(app).post('/api/dp/trabalhadores').set(auth).send({ ...corpo, unitId: UNIT_OUTRO })).status).toBe(404);
    // Linha de `employees` de OUTRO dono ⇒ 400 com o reason (guarda cross-tenant da porta). A tabela do dono existe ANTES,
    // para o 400 sair do `row.dynamicTableId === table.id`, e não do "dono sem tabela" (achado 1 do revisor do #1032).
    const linha = await employeesRow(dono.id);
    const alheia = await employeesRow(outro.id);
    const r400 = await request(app).post('/api/dp/trabalhadores').set(auth).send({ ...corpo, employeeRef: alheia });
    expect([r400.status, r400.body.code]).toEqual([400, 'DP_EMPLOYEE_REF_INVALIDO']);
    const t = await request(app).post('/api/dp/trabalhadores').set(auth).send({ ...corpo, employeeRef: linha });
    expect([t.status, t.body.success, t.body.data.pessoaOperacionalRemovida]).toEqual([201, true, false]);
    const id = t.body.data.id;
    await prisma.dynamicTableData.update({ where: { id: linha }, data: { deletedAt: new Date() } });
    expect((await request(app).get(`/api/dp/trabalhadores/${id}`).set(auth).query({ unitId: UNIT })).body.data.pessoaOperacionalRemovida).toBe(true);
    expect((await request(app).patch(`/api/dp/trabalhadores/${id}`).set(auth).send({ unitId: UNIT, pcd: true })).body.data).toMatchObject({ pcd: true, nome: 'Ana' });
    expect((await request(app).get(`/api/dp/trabalhadores/${id}`).set(authHeader(outro)).query({ unitId: UNIT_OUTRO })).status).toBe(404);
    const dup = await request(app).post('/api/dp/trabalhadores').set(auth).send(corpo);
    expect([dup.status, dup.body.code]).toEqual([409, 'DP_CPF_DUPLICADO']);
  });

  it('vínculo + versões por HTTP: 104 ⇒ 400 com reason; 201 com a 1ª versão; versão nova; correção; salário em string; DELETE 204', async () => {
    const auth = authHeader(dono);
    const lot = await request(app).post('/api/dp/lotacoes').set(auth).send({ unitId: UNIT, codigo: 'VL1', descricao: 'Loja' });
    const car = await request(app).post('/api/dp/cargos').set(auth).send({ unitId: UNIT, nome: 'Manicure', cbo: '516120' });
    const jor = await request(app).post('/api/dp/jornadas').set(auth).send({ unitId: UNIT, nome: '44h', minutosSemanais: 2640, diasTrabalho: ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'], minutosPorDia: 440, tipoJornada: '9' });
    const t = await request(app).post('/api/dp/trabalhadores').set(auth).send({ unitId: UNIT, cpf: '11144477735', nome: 'Bia', nascimento: '1995-01-01' });
    const versao = { lotacaoId: lot.body.data.id, cargoId: car.body.data.id, jornadaId: jor.body.data.id, salarioCents: '300000', unidadeSalario: '5' };
    const base = { unitId: UNIT, trabalhadorId: t.body.data.id, matricula: 'V-1', dataInicio: '2026-01-01', versao };
    const fora = await request(app).post('/api/dp/vinculos').set(auth).send({ ...base, categoria: '104' });
    expect([fora.status, fora.body.code]).toEqual([400, 'DP_CATEGORIA_FORA_DO_NUCLEO']);
    expect((await request(app).post('/api/dp/vinculos').set(auth).send({ ...base, categoria: '101', extra: 1 })).status).toBe(400);
    const v = await request(app).post('/api/dp/vinculos').set(auth).send({ ...base, categoria: '101' });
    expect([v.status, v.body.data.versoes.length, v.body.data.versoes[0].salarioCents]).toEqual([201, 1, '300000']);
    const vid = v.body.data.id;
    const nova = await request(app).post(`/api/dp/vinculos/${vid}/versoes`).set(auth).send({ unitId: UNIT, vigenteDesde: '2026-06-01', ...versao, salarioCents: '330000' });
    expect([nova.status, nova.body.data.salarioCents]).toEqual([201, '330000']);
    const corr = await request(app).patch(`/api/dp/vinculos/${vid}/versoes/${nova.body.data.id}`).set(auth).send({ unitId: UNIT, salarioCents: '331000' });
    expect([corr.status, corr.body.data.salarioCents, corr.body.data.vigenteDesde]).toEqual([200, '331000', '2026-06-01']);
    const det = await request(app).get(`/api/dp/vinculos/${vid}`).set(auth).query({ unitId: UNIT });
    expect(det.body.data.versoes.map((x: { vigenteAte: string | null }) => x.vigenteAte)).toEqual(['2026-05-31', null]);
    expect((await request(app).get('/api/dp/vinculos').set(auth).query({ unitId: UNIT })).body.data.items.map((x: { id: string }) => x.id)).toEqual([vid]);
    expect((await request(app).get(`/api/dp/vinculos/${vid}`).set(authHeader(outro)).query({ unitId: UNIT_OUTRO })).status).toBe(404);
    const ocupado = await request(app).delete(`/api/dp/trabalhadores/${t.body.data.id}`).set(auth).query({ unitId: UNIT });
    expect([ocupado.status, ocupado.body.code]).toEqual([409, 'DP_TRABALHADOR_COM_VINCULO']);
    expect((await request(app).delete(`/api/dp/vinculos/${vid}`).set(auth).query({ unitId: UNIT })).status).toBe(204);
    expect((await request(app).delete(`/api/dp/trabalhadores/${t.body.data.id}`).set(auth).query({ unitId: UNIT })).status).toBe(204);
  });

  it('FE-INCR-DP PR-0: 201 trabalhadores — página 5 de 50 traz 1 e total 201; sem CPF na lista nem em log; consultas não crescem com as linhas', async () => {
    const grande: typeof dono = await prisma.user.create({ data: { name: 'dpvr3', username: 'dpvr-201', email: 'dpvr3@test.local', password: 'x', role: 'USER' } });
    await seedUnit({ userId: grande.id, id: 'unit-dp-201' });
    const viva = await employeesRow(grande.id);
    const cpf = (i: number) => String(10000000000 + i * 37);
    await prisma.dpTrabalhador.createMany({
      data: Array.from({ length: 201 }, (_, i) => ({
        userId: grande.id, createdById: grande.id, origem: 'DIGITADA', pcd: false, nascimento: '1990-01-01',
        nome: `Pessoa ${String(i).padStart(3, '0')}`, cpf: cpf(i),
        employeeRef: i === 0 ? viva : i === 1 ? 'apagada' : i === 2 ? null : `sem-linha-${i}`,
      })),
    });
    const fimDoLog = espiaLog();
    let sql: string[] = [];
    (prisma as unknown as { $on(e: 'query', f: (q: { query: string }) => void): void }).$on('query', (q) => void sql.push(q.query));
    const lista = async (query: object) => {
      sql = [];
      const r = await request(app).get('/api/dp/trabalhadores').set(authHeader(grande)).query({ unitId: 'unit-dp-201', ...query });
      await new Promise((ok) => setTimeout(ok, 50)); // o evento de consulta é entregue fora da chamada
      return { r, selects: sql.filter((q) => q.startsWith('SELECT')) };
    };
    const p5 = await lista({ page: 5, limit: 50 });
    const p1 = await lista({ page: 1, limit: 50 });
    const toda = await lista({ limit: 200 });
    const log = fimDoLog();

    expect([p5.r.status, p5.r.body.data.items.length, p5.r.body.data.total, p5.r.body.data.page, p5.r.body.data.limit]).toEqual([200, 1, 201, 5, 50]);
    expect(p5.r.body.data.items[0]).toMatchObject({ nome: 'Pessoa 200', cpfMascarado: `***.***.${cpf(200).slice(6, 9)}-${cpf(200).slice(9)}` });
    expect(p1.r.body.data.items.slice(0, 3).map((x: { pessoaOperacionalRemovida: boolean }) => x.pessoaOperacionalRemovida)).toEqual([false, true, false]);
    expect(toda.r.body.data.items).toHaveLength(200);
    // Procura os CPFs que o teste cadastrou (sem e com pontuação), não 11 dígitos seguidos: um id gerado pode trazê-los por acaso.
    const formatado = (c: string) => `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
    const corpoDaLista = JSON.stringify(toda.r.body.data);
    expect(Array.from({ length: 201 }, (_, i) => cpf(i)).filter((c) => corpoDaLista.includes(c) || corpoDaLista.includes(formatado(c)))).toEqual([]);
    expect(toda.r.body.data.items.some((x: object) => 'cpf' in x)).toBe(false);
    expect(log).toContain('/api/dp/trabalhadores'); // o espião vê o log de acesso
    expect(Array.from({ length: 201 }, (_, i) => cpf(i)).filter((c) => log.includes(c))).toEqual([]);
    // 1 linha, 50 linhas ou 200 linhas: o mesmo número de consultas (linhas, total e o lote de `employees`).
    expect(p1.selects.length).toBeGreaterThan(0);
    expect([p5.selects.length, toda.selects.length]).toEqual([p1.selects.length, p1.selects.length]);
    expect(toda.selects.filter((q) => q.includes('dp_trabalhadores'))).toHaveLength(2);
  });

  it('FE-INCR-DP PR-0: vínculos por trabalhador e busca; toda resposta do DP cabe no schema estrito; CPF inteiro só no detalhe', async () => {
    const auth = authHeader(dono);
    const fimDoLog = espiaLog();
    const ler = async (path: string, query: object = {}) => request(app).get(`/api/dp/${path}`).set(auth).query({ unitId: UNIT, ...query });
    const confere = (schema: ZodType, r: request.Response) => {
      expect({ url: r.request.url, status: r.status < 300, issues: schema.safeParse(r.body.data).error?.issues }).toEqual({ url: r.request.url, status: true, issues: undefined });
      return r.body.data;
    };
    const cria = async (schema: ZodType, path: string, corpo: object) => confere(schema, await request(app).post(`/api/dp/${path}`).set(auth).send({ unitId: UNIT, ...corpo }));
    const muda = async (schema: ZodType, path: string, corpo: object) => confere(schema, await request(app).patch(`/api/dp/${path}`).set(auth).send({ unitId: UNIT, ...corpo }));

    const lot = await cria(R.DpLotacaoViewSchema, 'lotacoes', { codigo: 'PR0', descricao: 'Loja' });
    const car = await cria(R.DpCargoViewSchema, 'cargos', { nome: 'Barbeiro', cbo: '516105' });
    const jor = await cria(R.DpJornadaComAvisosSchema, 'jornadas', { nome: '50h', minutosSemanais: 3000, diasTrabalho: ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'], minutosPorDia: 500, tipoJornada: '9' });
    expect(jor.avisos.length).toBeGreaterThan(0);
    const sin = await cria(R.DpSindicatoViewSchema, 'sindicatos', { cnpj: '11222333000181', nome: 'Sind' });
    const conv = await cria(R.DpConvencaoViewSchema, 'convencoes', { sindicatoId: sin.id, identificacao: 'MR1/2026', vigenteDesde: '2026-01-01', fonte: 'Mediador', temTabelaDeJornada: true, exigeTermoRt: false });
    await cria(R.DpConvencaoParametroViewSchema, `convencoes/${conv.id}/parametros`, { chave: 'PISO_SALARIAL_CENTS', discriminador: car.id, valorInt: '180000', clausula: '3ª', vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', regime: 'GERAL', funcao: 'Cabeleireiro' });

    const eva = await cria(R.DpTrabalhadorItemSchema, 'trabalhadores', { cpf: '39053344705', nome: 'Eva', nascimento: '1992-02-02' });
    const gil = await cria(R.DpTrabalhadorItemSchema, 'trabalhadores', { cpf: '11144477735', nome: 'Gil', nascimento: '1991-01-01' });
    await muda(R.DpTrabalhadorItemSchema, `trabalhadores/${eva.id}`, { pcd: true });
    expect(confere(R.DpTrabalhadorViewSchema, await ler(`trabalhadores/${eva.id}`)).cpf).toBe('39053344705');
    const versao = { lotacaoId: lot.id, cargoId: car.id, jornadaId: jor.id, sindicatoId: sin.id, salarioCents: '300000', unidadeSalario: '5' };
    const v = await cria(R.DpVinculoDetalheViewSchema, 'vinculos', { trabalhadorId: eva.id, matricula: 'EV-1', categoria: '101', dataInicio: '2026-01-01', versao });
    await cria(R.DpVinculoDetalheViewSchema, 'vinculos', { trabalhadorId: gil.id, matricula: 'GI-1', categoria: '101', dataInicio: '2026-01-01', versao });
    confere(R.DpVinculoDetalheViewSchema, await ler(`vinculos/${v.id}`));
    const ver = await cria(R.DpVersaoViewSchema, `vinculos/${v.id}/versoes`, { vigenteDesde: '2026-06-01', ...versao });
    await muda(R.DpVersaoViewSchema, `vinculos/${v.id}/versoes/${ver.id}`, { salarioCents: '310000' });

    // Itens 0.1 e 0.2: filtro por trabalhador, busca por matrícula ou nome, nunca por CPF; trabalhador alheio ⇒ 404.
    const nomes = async (path: string, query: object) => confere(path === 'vinculos' ? R.DpVinculosPaginaSchema : R.DpTrabalhadoresPaginaSchema, await ler(path, query)).items.map((x: { nome?: string; trabalhadorNome?: string }) => x.trabalhadorNome ?? x.nome);
    expect(await nomes('vinculos', {})).toEqual(['Eva', 'Gil']);
    expect(await nomes('vinculos', { trabalhadorId: gil.id })).toEqual(['Gil']);
    expect(await nomes('vinculos', { q: 'ev' })).toEqual(['Eva']);
    expect(await nomes('vinculos', { q: 'gil' })).toEqual(['Gil']);
    expect(await nomes('trabalhadores', { q: 'GI-1' })).toEqual(['Gil']);
    expect(await nomes('trabalhadores', { q: '39053344705' })).toEqual([]);
    expect((await ler('vinculos', { trabalhadorId: 'x' })).status).toBe(400);
    const alheia = await prisma.dpTrabalhador.create({ data: { userId: outro.id, createdById: outro.id, cpf: CPF, nome: 'Alheia', nascimento: '1990-01-01', pcd: false, origem: 'DIGITADA' } });
    expect((await ler('vinculos', { trabalhadorId: alheia.id })).status).toBe(404);

    // Item 0.4: as demais respostas, pela rota real.
    const ev = `vinculos/${v.id}`;
    await cria(R.DpDependenteViewSchema, `trabalhadores/${eva.id}/dependentes`, { nome: 'Caio', cpf: '11144477735', nascimento: '2015-05-20', tipo: '03', deduzIrrf: true, salarioFamilia: true, vigenteDesde: '2026-03-01' });
    await cria(R.DpAfastamentoViewSchema, `${ev}/afastamentos`, { motivo: '01', inicio: '2026-03-01', fim: '2026-03-20' });
    await cria(R.DpFeriasImplantacaoViewSchema, `${ev}/ferias/implantacao`, { aquisitivoInicio: '2026-01-01', diasGozados: 10, fonte: 'ficha' });
    await cria(R.DpLancamentoViewSchema, `${ev}/lancamentos`, { competencia: '2026-03', rubrica: 'COMISSAO', valorCents: '150000' });
    await cria(R.DpOutraRemuneracaoViewSchema, `${ev}/outras-remuneracoes`, { competencia: '2026-03', remuneracaoCents: '300000', contribuicaoCents: '24858', ordem: 'ANTES', categoriaOutraFonte: 'EMPREGADO', cnpjOutroEmpregador: '11222333000181', documento: 'Declaração' });
    await prisma.dpModuloAtivacao.create({ data: { userId: dono.id, moduleKey: 'DP-PONTO', competenciaInicio: '2027-01', motivo: 'semeada', createdById: dono.id } });
    const leituras: [string, ZodType, object?][] = [
      ['modules', R.DpModuleViewSchema.array()], ['modules/activations', R.DpModuloAtivacaoViewSchema.array()], ['rubricas', R.DpRubricasViewSchema],
      ['lotacoes', R.DpLotacoesPaginaSchema], ['cargos', R.DpCargosPaginaSchema, { q: '516105' }], ['jornadas', R.DpJornadasPaginaSchema, { q: '50h' }],
      ['sindicatos', R.DpSindicatosPaginaSchema, { q: '11222333' }], ['convencoes', R.DpConvencoesPaginaSchema, { q: 'mr1' }],
      [`convencoes/${conv.id}/parametros`, R.DpConvencaoParametroViewSchema.array()], [`trabalhadores/${eva.id}/dependentes`, R.DpDependenteViewSchema.array()],
      [`${ev}/afastamentos`, R.DpAfastamentoViewSchema.array()], [`${ev}/ferias`, R.DpFeriasViewSchema, { dataRef: '2026-03-10' }],
      [`${ev}/ferias/implantacao`, R.DpFeriasImplantacaoViewSchema.array()], [`${ev}/lancamentos`, R.DpLancamentoViewSchema.array()],
      [`${ev}/outras-remuneracoes`, R.DpOutraRemuneracaoViewSchema.array()],
    ];
    for (const [path, schema, query] of leituras) {
      const d = confere(schema, await ler(path, query));
      expect([path, (d.items ?? d.periodos ?? d.rubricas ?? d).length > 0]).toEqual([path, true]); // lista vazia não prova nada
    }
    const log = fimDoLog();
    expect(log).toContain('/api/dp/vinculos');
    expect(log).not.toMatch(/39053344705|11144477735|\b3[01]0000\b/); // CPF e salário desta prova
  });

  // L-20261216-094338-eb52: a lista de vínculos é filtrada por dono. Sem o `userId` no where, o vínculo do outro aparece aqui.
  it('vínculo de outro dono não aparece na lista nem conta no total, com e sem busca', async () => {
    const auth = authHeader(outro);
    const post = async (rota: string, corpo: object) => {
      const r = await request(app).post(`/api/dp/${rota}`).set(auth).send({ unitId: UNIT_OUTRO, ...corpo });
      expect(r.status).toBe(201);
      return r.body.data.id as string;
    };
    const lotacaoId = await post('lotacoes', { codigo: 'ALH', descricao: 'Alheia' });
    const cargoId = await post('cargos', { nome: 'Alheio', cbo: '516120' });
    const jornadaId = await post('jornadas', { nome: '44h', minutosSemanais: 2640, diasTrabalho: ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'], minutosPorDia: 440, tipoJornada: '9' });
    const trabalhadorId = await post('trabalhadores', { cpf: '39053344705', nome: 'Zuleica Alheia', nascimento: '1990-03-10' });
    const alheio = await post('vinculos', {
      trabalhadorId, matricula: 'ALHEIA-1', dataInicio: '2026-01-01', categoria: '101',
      versao: { lotacaoId, cargoId, jornadaId, salarioCents: '300000', unidadeSalario: '5' },
    });

    const lista = async (q?: string) => {
      const r = await request(app).get('/api/dp/vinculos').set(authHeader(dono)).query({ unitId: UNIT, ...(q && { q }) });
      expect(r.status).toBe(200);
      return r.body.data as { items: { id: string }[]; total: number };
    };
    const doDono = await prisma.dpVinculo.count({ where: { userId: dono.id, deletedAt: null } });
    const todos = await lista();
    expect(todos.items.map((v) => v.id)).not.toContain(alheio);
    expect(todos.total).toBe(doDono);
    for (const q of ['ALHEIA-1', 'Zuleica']) expect(await lista(q)).toMatchObject({ items: [], total: 0 });
  });
});
