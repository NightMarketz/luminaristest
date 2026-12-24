/**
 * BE-INCR-DP-CONVENCAO PR-1 — critérios de aceite 6, 7, 8, 14, 16 (parte de integração) e 23, mais o não funcional de
 * dado pessoal, pelo contrato HTTP: convenção do estabelecimento, certificado REPIS, regime e admissão no piso.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';
import { authHeader, makeApp, pushTestSchema, resetDb, seedUnit } from '@test/helpers';

const app = makeApp();
const CNPJ_A = '11222333000181';
const CNPJ_B = '11444777000161';
const CUID = 'ckq1x2y3z0000abcd1234efgh';
type Usuario = { id: string; username: string };

let dono: Usuario;
let outro: Usuario;

const unidade = async (u: Usuario, id: string, cnpj: string | null) => {
  await seedUnit({ userId: u.id, id });
  if (cnpj) await prisma.dynamicTableData.update({ where: { id }, data: { data: { name: id, cnpj } } });
};
const post = (u: Usuario, path: string, body: object) => request(app).post(`/api/dp/${path}`).set(authHeader(u)).send(body);
const patch = (u: Usuario, path: string, body: object) => request(app).patch(`/api/dp/${path}`).set(authHeader(u)).send(body);
const get = (u: Usuario, path: string, unitId: string) => request(app).get(`/api/dp/${path}`).set(authHeader(u)).query({ unitId });
const del = (u: Usuario, path: string, unitId: string) => request(app).delete(`/api/dp/${path}`).set(authHeader(u)).query({ unitId });

const criado = async (r: request.Test): Promise<{ id: string } & Record<string, unknown>> => {
  const res = await r;
  if (res.status !== 201) throw new Error(`esperava 201, veio ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body.data;
};
const convencao = async (u: Usuario, unitId: string, extra: object = {}) => {
  const existente = await prisma.dpSindicato.findFirst({ where: { userId: u.id, deletedAt: null } });
  const sindicatoId = existente?.id ?? (await criado(post(u, 'sindicatos', { unitId, cnpj: CNPJ_A, nome: 'Sindicato de teste' }))).id;
  return criado(
    post(u, 'convencoes', {
      unitId, sindicatoId, identificacao: 'Convenção de teste', vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', fonte: 'registro de teste',
      temTabelaDeJornada: false, exigeTermoRt: false, ...extra,
    }),
  );
};
const aponta = (convencaoId: string, unitId: string, extra: object = {}) => ({
  unitId, convencaoId, vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', fonte: 'declaração de teste', ...extra,
});
const pleno = (convencaoId: string, unitId: string, extra: object = {}) => ({
  unitId, convencaoId, identificacao: 'CERT-1', tipo: 'PLENO', adotaHoraExtraReduzida: true, adotaAdicionalTempoReduzido: false,
  vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', fonte: 'certificado de teste', ...extra,
});
const soPiso = (convencaoId: string, unitId: string, extra: object = {}) => ({
  unitId, convencaoId, identificacao: 'CERT-2', tipo: 'SO_PISO', motivoSoPiso: 'EMPRESA_ACIMA_DO_LIMITE',
  vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', fonte: 'certificado de teste', ...extra,
});

describe('/api/dp convenção do estabelecimento e certificado REPIS (BE-INCR-DP-CONVENCAO PR-1)', () => {
  beforeAll(() => pushTestSchema(), 120000);
  beforeEach(async () => {
    await resetDb();
    dono = await prisma.user.create({ data: { name: 'conv1', username: 'conv-dono', email: 'conv1@test.local', password: 'x', role: 'USER' } });
    outro = await prisma.user.create({ data: { name: 'conv2', username: 'conv-outro', email: 'conv2@test.local', password: 'x', role: 'USER' } });
    await unidade(dono, 'u1', CNPJ_A);
    await unidade(dono, 'u2', CNPJ_A);
    await unidade(dono, 'u3', CNPJ_B);
    await unidade(dono, 'u-sem', null);
    await unidade(outro, 'x1', CNPJ_A);
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('critério 6 — mesmo CNPJ com outra convenção na mesma data ⇒ 409 e nada grava; CNPJ diferente ou a mesma convenção grava', async () => {
    const a = await convencao(dono, 'u1');
    const b = await convencao(dono, 'u1', { identificacao: 'Outra' });
    await criado(post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u1')));

    const r = await post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u2'));
    expect([r.status, r.body.code]).toEqual([409, 'DP_CNPJ_OUTRA_CONVENCAO']);
    const nenhuma = await post(dono, 'estabelecimento-convencoes', { unitId: 'u2', motivoNenhuma: 'sem empregado', vigenteDesde: '2026-06-01', fonte: 'declaração' });
    expect([nenhuma.status, nenhuma.body.code]).toEqual([409, 'DP_CNPJ_OUTRA_CONVENCAO']);
    expect(await prisma.dpEstabelecimentoConvencao.count({ where: { unitId: 'u2' } })).toBe(0);

    await criado(post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u3')));
    const u2 = await criado(post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u2', { vigenteAte: '2026-06-30' })));
    // Fora do período da outra unidade, a convenção diferente cabe; o PATCH que faz cruzar volta a dar 409.
    expect((await del(dono, `estabelecimento-convencoes/${u2.id}`, 'u2')).status).toBe(204);
    const u1 = (await get(dono, 'estabelecimento-convencoes', 'u1')).body.data.items[0];
    expect((await patch(dono, `estabelecimento-convencoes/${u1.id}`, { unitId: 'u1', vigenteAte: '2026-06-30' })).status).toBe(200);
    await criado(post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u2', { vigenteDesde: '2026-07-01' })));
    const volta = await patch(dono, `estabelecimento-convencoes/${u1.id}`, { unitId: 'u1', vigenteAte: '2026-07-01' });
    expect([volta.status, volta.body.code]).toEqual([409, 'DP_CNPJ_OUTRA_CONVENCAO']);
    expect((await get(dono, `estabelecimento-convencoes/${u1.id}`, 'u1')).body.data.vigenteAte).toBe('2026-06-30');
  });

  it('item 6 — unidade sem CNPJ ⇒ 400 com o dado que falta e nada grava', async () => {
    const a = await convencao(dono, 'u-sem');
    const r = await post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u-sem'));
    expect([r.status, r.body.code]).toEqual([400, 'DP_UNIDADE_SEM_CNPJ']);
    expect(await prisma.dpEstabelecimentoConvencao.count()).toBe(0);
  });

  it('critério 7 — certificado sem data final ⇒ 400; duas convenções da unidade no mesmo período ⇒ 409; nada grava', async () => {
    const a = await convencao(dono, 'u1');
    const b = await convencao(dono, 'u1', { identificacao: 'Outra' });
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { vigenteAte: undefined }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { vigenteAte: null }))).status).toBe(400);
    expect(await prisma.dpRepisCertificado.count()).toBe(0);

    await criado(post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u1')));
    const r = await post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u1', { vigenteDesde: '2026-12-31' }));
    expect([r.status, r.body.code]).toEqual([409, 'DP_VERSAO_SOBREPOSTA']);
    expect(await prisma.dpEstabelecimentoConvencao.count()).toBe(1);

    await criado(post(dono, 'repis-certificados', pleno(a.id, 'u1')));
    const c = await post(dono, 'repis-certificados', pleno(a.id, 'u1', { vigenteDesde: '2026-12-31' }));
    expect([c.status, c.body.code]).toEqual([409, 'DP_VERSAO_SOBREPOSTA']);
    // Fora da vigência da convenção ⇒ 400, no apontamento e no certificado.
    expect((await post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u3', { vigenteAte: '2027-01-31' }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', pleno(b.id, 'u3', { vigenteAte: '2027-01-31' }))).status).toBe(400);
    expect([await prisma.dpEstabelecimentoConvencao.count(), await prisma.dpRepisCertificado.count()]).toEqual([1, 1]);
  });

  it('critério 8 — unidade, convenção, sindicato patronal ou certificado de outro dono ⇒ 404 e nada grava', async () => {
    const minha = await convencao(dono, 'u1');
    const alheia = await convencao(outro, 'x1');
    const ap = await criado(post(outro, 'estabelecimento-convencoes', aponta(alheia.id, 'x1')));
    const cert = await criado(post(outro, 'repis-certificados', pleno(alheia.id, 'x1')));

    // Apontado: convenção alheia na minha unidade; unidade alheia com a minha convenção.
    for (const [path, corpo] of [['estabelecimento-convencoes', aponta], ['repis-certificados', pleno]] as const) {
      expect((await post(dono, path, corpo(alheia.id, 'u1'))).status).toBe(404);
      expect((await post(dono, path, corpo(minha.id, 'x1'))).status).toBe(404);
      expect((await get(dono, path, 'x1')).status).toBe(404);
    }
    // Lido, editado, apagado e desenquadrado.
    for (const p of [`estabelecimento-convencoes/${ap.id}`, `repis-certificados/${cert.id}`]) {
      expect((await get(dono, p, 'u1')).status).toBe(404);
      expect((await patch(dono, p, { unitId: 'u1', fonte: 'invadida' })).status).toBe(404);
      expect((await del(dono, p, 'u1')).status).toBe(404);
    }
    const des = await post(dono, `repis-certificados/${cert.id}/desenquadramento`, { unitId: 'u1', desde: '2026-08-01', motivo: 'motivo' });
    expect(des.status).toBe(404);
    const sindAlheio = await prisma.dpSindicato.findFirstOrThrow({ where: { userId: outro.id } });
    expect((await patch(dono, `convencoes/${minha.id}`, { unitId: 'u1', sindicatoPatronalId: sindAlheio.id })).status).toBe(404);

    expect(await prisma.dpEstabelecimentoConvencao.findMany()).toMatchObject([{ id: ap.id, fonte: 'declaração de teste', deletedAt: null }]);
    expect(await prisma.dpRepisCertificado.findMany()).toMatchObject([{ id: cert.id, fonte: 'certificado de teste', deletedAt: null, desenquadradoDesde: null }]);

    // A mesma regra vale entre unidades do mesmo dono: o registro é lido pela unidade dele.
    const meu = await criado(post(dono, 'repis-certificados', pleno(minha.id, 'u1')));
    expect((await get(dono, `repis-certificados/${meu.id}`, 'u3')).status).toBe(404);
  });

  it('critério 14 — certificado sem tipo ⇒ 400; PLENO sem as duas respostas de adoção ⇒ 400', async () => {
    const a = await convencao(dono, 'u1');
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { tipo: undefined }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { adotaHoraExtraReduzida: undefined }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { adotaAdicionalTempoReduzido: undefined }))).status).toBe(400);
    expect(await prisma.dpRepisCertificado.count()).toBe(0);
  });

  it('critério 16 — SO_PISO de empresa acima do limite sem o benefício ou sem a certidão ⇒ 400; com os dois grava', async () => {
    const a = await convencao(dono, 'u1');
    const b = { beneficioConcedido: 'benefício descrito', certidaoBeneficio: 'certidão 1' };
    expect((await post(dono, 'repis-certificados', soPiso(a.id, 'u1'))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', soPiso(a.id, 'u1', { ...b, beneficioConcedido: undefined }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', soPiso(a.id, 'u1', { ...b, certidaoBeneficio: undefined }))).status).toBe(400);
    expect((await post(dono, 'repis-certificados', soPiso(a.id, 'u1', { ...b, motivoSoPiso: undefined }))).status).toBe(400);
    expect(await prisma.dpRepisCertificado.count()).toBe(0);
    const c = await criado(post(dono, 'repis-certificados', soPiso(a.id, 'u1', b)));
    expect(c).toMatchObject({ tipo: 'SO_PISO', motivoSoPiso: 'EMPRESA_ACIMA_DO_LIMITE', ...b, adotaHoraExtraReduzida: null });
    const limpa = await patch(dono, `repis-certificados/${c.id}`, { unitId: 'u1', beneficioConcedido: null });
    expect([limpa.status, limpa.body.code]).toEqual([400, 'DP_CERTIFICADO_INVALIDO']);
    await criado(post(dono, 'repis-certificados', soPiso(a.id, 'u3', { motivoSoPiso: 'EQUIVALENCIA_SALARIAL' })));
  });

  it('certificado — convenção sem as respostas obrigatórias ⇒ 400 com o campo; termo aos pares; desenquadramento com data e motivo', async () => {
    const a = await convencao(dono, 'u1', { exigeTermoRt: true });
    await prisma.dpConvencaoColetiva.update({ where: { id: a.id }, data: { exigeTermoRt: null } }); // convenção anterior ao PR-1
    const sem = await post(dono, 'repis-certificados', pleno(a.id, 'u1'));
    expect([sem.status, sem.body.code]).toEqual([400, 'DP_CONVENCAO_INCOMPLETA']);
    expect((await patch(dono, `convencoes/${a.id}`, { unitId: 'u1', exigeTermoRt: true })).status).toBe(200);
    expect((await post(dono, 'repis-certificados', pleno(a.id, 'u1', { termoRtDesde: '2026-01-01' }))).status).toBe(400);

    const c = await criado(post(dono, 'repis-certificados', pleno(a.id, 'u1', { termoRtDesde: '2026-01-01', termoRtAte: '2026-06-30' })));
    const des = `repis-certificados/${c.id}/desenquadramento`;
    expect((await post(dono, des, { unitId: 'u1', desde: '2026-08-01' })).status).toBe(400);
    expect((await post(dono, des, { unitId: 'u1', desde: '2027-08-01', motivo: 'fora' })).status).toBe(400);
    const ok = await post(dono, des, { unitId: 'u1', desde: '2026-08-01', motivo: 'declaração corrigida' });
    expect([ok.status, ok.body.data]).toEqual([200, expect.objectContaining({ desenquadradoDesde: '2026-08-01', desenquadramentoMotivo: 'declaração corrigida' })]);
    expect((await patch(dono, `repis-certificados/${c.id}`, { unitId: 'u1', vigenteAte: '2026-07-31' })).status).toBe(400);
  });

  it('convenção em uso — encolher que deixa apontamento ou certificado fora ⇒ 400; apagar ⇒ 409', async () => {
    const a = await convencao(dono, 'u1');
    const ap = await criado(post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u1')));
    expect((await patch(dono, `convencoes/${a.id}`, { unitId: 'u1', vigenteAte: '2026-06-30' })).status).toBe(400);
    const r = await del(dono, `convencoes/${a.id}`, 'u1');
    expect([r.status, r.body.code]).toEqual([409, 'DP_CONVENCAO_EM_USO']);
    expect((await del(dono, `estabelecimento-convencoes/${ap.id}`, 'u1')).status).toBe(204);
    expect((await del(dono, `convencoes/${a.id}`, 'u1')).status).toBe(204);
  });

  it('critério 23 — piso sem data de admissão e outro com data não convivem (409); piso sem fim ⇒ 400; regime separa', async () => {
    const a = await convencao(dono, 'u1');
    const cargo = await criado(post(dono, 'cargos', { unitId: 'u1', nome: 'Cargo de teste', cbo: '516110' }));
    const path = `convencoes/${a.id}/parametros`;
    const piso = (extra: object) => ({
      unitId: 'u1', chave: 'PISO_SALARIAL_CENTS', discriminador: cargo.id, regime: 'GERAL', funcao: 'função escrita na convenção', valorInt: '180000',
      clausula: 'cláusula 3', vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31', ...extra,
    });
    expect((await post(dono, path, piso({ vigenteAte: undefined }))).status).toBe(400);
    expect((await post(dono, path, piso({ vigenteAte: null }))).status).toBe(400);
    expect((await post(dono, path, piso({ regime: undefined }))).status).toBe(400);
    expect((await post(dono, path, piso({ funcao: undefined }))).status).toBe(400);
    expect(await prisma.dpConvencaoParametro.count()).toBe(0);

    const geral = await criado(post(dono, path, piso({})));
    const comData = await post(dono, path, piso({ admitidoDesde: '2026-03-01' }));
    expect([comData.status, comData.body.code]).toEqual([409, 'DP_VERSAO_SOBREPOSTA']);
    expect(await prisma.dpConvencaoParametro.count()).toBe(1);

    // REPIS é outro regime; dentro dele, faixas de admissão que não se cruzam convivem.
    const r1 = await criado(post(dono, path, piso({ regime: 'REPIS', admitidoAte: '2026-02-28', instrumento: 'Aditivo 1' })));
    await criado(post(dono, path, piso({ regime: 'REPIS', admitidoDesde: '2026-03-01' })));
    expect((await post(dono, path, piso({ regime: 'REPIS', admitidoDesde: '2026-05-01', admitidoAte: '2026-05-31' }))).status).toBe(409);
    expect((await patch(dono, `${path}/${r1.id}`, { unitId: 'u1', admitidoAte: null })).status).toBe(409);
    expect((await post(dono, path, piso({ regime: 'REPIS', admitidoDesde: '2026-05-02', admitidoAte: '2026-05-01' }))).status).toBe(400);

    // Piso anterior ao PR-1, sem fim: qualquer edição pede o fim.
    await prisma.dpConvencaoParametro.update({ where: { id: geral.id }, data: { vigenteAte: null } });
    expect((await patch(dono, `${path}/${geral.id}`, { unitId: 'u1', valorInt: '190000' })).status).toBe(400);
    expect((await patch(dono, `${path}/${geral.id}`, { unitId: 'u1', valorInt: '190000', vigenteAte: '2026-12-31' })).status).toBe(200);
  });

  it('item 8 — cargo guarda a resposta do piso estadual com a fonte; uma sem a outra ⇒ 400', async () => {
    const c = { unitId: 'u1', nome: 'Cargo', cbo: '516110' };
    expect((await post(dono, 'cargos', { ...c, pisoEstadualResposta: 'ALCANCA' })).status).toBe(400);
    const cargo = await criado(post(dono, 'cargos', { ...c, pisoEstadualResposta: 'NAO_ALCANCA', pisoEstadualFonte: 'resposta por escrito' }));
    expect(cargo).toMatchObject({ pisoEstadualResposta: 'NAO_ALCANCA', pisoEstadualFonte: 'resposta por escrito' });
    expect((await patch(dono, `cargos/${cargo.id}`, { unitId: 'u1', pisoEstadualFonte: null })).status).toBe(400);
    const limpa = await patch(dono, `cargos/${cargo.id}`, { unitId: 'u1', pisoEstadualResposta: null, pisoEstadualFonte: null });
    expect([limpa.status, limpa.body.data.pisoEstadualResposta]).toEqual([200, null]);
  });

  it('401 sem token nas rotas novas', async () => {
    for (const p of ['estabelecimento-convencoes', 'repis-certificados']) {
      expect((await request(app).get(`/api/dp/${p}`).query({ unitId: 'u1' })).status).toBe(401);
      expect((await request(app).post(`/api/dp/${p}`).send({})).status).toBe(401);
      expect((await request(app).patch(`/api/dp/${p}/${CUID}`).send({})).status).toBe(401);
      expect((await request(app).delete(`/api/dp/${p}/${CUID}`).query({ unitId: 'u1' })).status).toBe(401);
    }
    expect((await request(app).post(`/api/dp/repis-certificados/${CUID}/desenquadramento`).send({})).status).toBe(401);
  });

  it('não funcional — texto livre não aparece em log, auditoria nem mensagem de erro', async () => {
    const SEGREDO = 'Pessoa Ficticia 39053344705 R$ 2.345,67';
    const logs: unknown[] = [];
    const espioes = (['info', 'warn', 'error', 'debug'] as const).map((n) =>
      jest.spyOn(logger, n).mockImplementation(((...args: unknown[]) => void logs.push(args)) as never),
    );
    const erros: string[] = [];
    const guarda = async (r: request.Test) => {
      const res = await r;
      if (res.status >= 400) erros.push(JSON.stringify(res.body));
      return res;
    };
    try {
      const a = await convencao(dono, 'u1', { identificacao: SEGREDO, fonte: SEGREDO });
      const b = await convencao(dono, 'u1', { identificacao: SEGREDO });
      const ap = await criado(post(dono, 'estabelecimento-convencoes', aponta(a.id, 'u1', { fonte: SEGREDO })));
      await guarda(post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u1', { fonte: SEGREDO }))); // 409
      await guarda(post(dono, 'estabelecimento-convencoes', aponta(b.id, 'u2', { fonte: SEGREDO }))); // 409 do CNPJ
      const texto = { identificacao: SEGREDO, fonte: SEGREDO, beneficioConcedido: SEGREDO, certidaoBeneficio: SEGREDO };
      const cert = await criado(post(dono, 'repis-certificados', soPiso(a.id, 'u1', texto)));
      await guarda(post(dono, 'repis-certificados', soPiso(a.id, 'u1', texto))); // 409
      await guarda(post(dono, 'repis-certificados', soPiso(a.id, 'u3', { ...texto, tipo: SEGREDO }))); // 400
      await guarda(post(dono, `repis-certificados/${cert.id}/desenquadramento`, { unitId: 'u1', desde: SEGREDO, motivo: SEGREDO })); // 400
      await guarda(post(dono, `repis-certificados/${cert.id}/desenquadramento`, { unitId: 'u1', desde: '2026-08-01', motivo: SEGREDO }));
      await guarda(patch(dono, `estabelecimento-convencoes/${ap.id}`, { unitId: 'u1', fonte: SEGREDO }));
      await guarda(del(dono, `convencoes/${a.id}`, 'u1')); // 409
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
    expect(erros).toHaveLength(6);
    const eventos = await prisma.auditEvent.findMany({ where: { eventType: { startsWith: 'dp.' } } });
    expect(eventos.map((e) => e.eventType)).toEqual(
      expect.arrayContaining(['dp.estabelecimento_convencao.created', 'dp.estabelecimento_convencao.updated', 'dp.repis_certificado.created', 'dp.repis_certificado.desenquadrado']),
    );
    const tudo = [JSON.stringify(logs), ...erros, ...eventos.map((e) => JSON.stringify(e.payload))].join('\n');
    for (const pedaco of ['Pessoa Ficticia', '39053344705', '2.345,67']) expect(tudo).not.toContain(pedaco);
  });
});
