/**
 * BE-INCR-LEGAL-PARAMS PR-1 (BRIEF §3 itens 1–5, 8, 11, 12; emenda §9 L-2, L-5, L-6, L-7) — a tabela de plataforma
 * ponta a ponta pelo HTTP: leitura por qualquer autenticado, gestão só por PLATFORM_ADMIN, DRAFT → PUBLISHED →
 * REVOKED, substituição, empate de vigência, auditoria na corrente da plataforma e o cache visto pela fotografia
 * que os cálculos recebem.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, authHeader, seedUser } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { Role } from '@/features/users/models/User.model';
import { PLATFORM_AUDIT_SCOPE } from '@/features/legalParameters/services/LegalParameterService';
import { LegalParameterService } from '@/features/legalParameters/services/LegalParameterService';
import { LegalParameterRepository } from '@/features/legalParameters/repositories/LegalParameterRepository';
import { LegalParameterRecalcJobRepository } from '@/features/legalParameters/repositories/LegalParameterRecalcJobRepository';
import { LegalParameterDependentsConflictSchema } from '@/features/legalParameters/dtos/LegalParameterDto';
import { createFormatRegistry } from '@/features/legalParameters/models/formatRegistry';
import { tabelaApuracaoDe, parametroVigente } from '@/features/accounting/models/taxAssessmentParams';

const app = makeApp();
const BASE = '/api/legal-parameters';
const USER = { id: 'lp-user', username: 'lp-user' };
const ADMIN = { id: 'lp-admin', username: 'lp-admin', role: Role.ADMIN };
// O papel não existe no enum do domínio (L-2: ninguém o recebe pela API) — só no Prisma e no JWT.
const PADMIN = { id: 'lp-padmin', username: 'lp-padmin', role: 'PLATFORM_ADMIN' as Role };

const proposta = (extra: Record<string, unknown> = {}) => ({
  tabela: 'TAX_ASSESSMENT',
  chave: 'IRPJ_ALIQ',
  valorInt: 1700,
  fonte: 'Lei hipotética de teste art. 1º',
  vigenteDesde: '2027-01-01',
  motivo: 'teste de publicação',
  ...extra,
});

async function propor(extra: Record<string, unknown> = {}): Promise<string> {
  const r = await request(app).post(BASE).set(authHeader(PADMIN)).send(proposta(extra));
  expect(r.status).toBe(201);
  return r.body.data.id as string;
}

const vigente = (chave: string, data: string, extra = '') =>
  request(app).get(`${BASE}/vigente?tabela=TAX_ASSESSMENT&chave=${chave}&data=${data}${extra}`).set(authHeader(USER));

describe('BE-INCR-LEGAL-PARAMS PR-1 — /api/legal-parameters', () => {
  beforeAll(() => pushTestSchema());
  // A sessão exige a linha do usuário: cada papel do token existe no banco com o mesmo id.
  beforeEach(async () => {
    for (const a of [USER, ADMIN, PADMIN]) await seedUser({ id: a.id, username: a.username, role: (a as { role?: Role }).role ?? Role.USER });
  });
  afterEach(() => resetDb());
  afterAll(() => disconnectDb());

  it('item 11 — qualquer autenticado lê a lista e o lookup (a semente da migração está lá); sem token ⇒ 401', async () => {
    const lista = await request(app).get(`${BASE}?tabela=PIS_COFINS&status=PUBLISHED`).set(authHeader(USER));
    expect(lista.status).toBe(200);
    // 4 linhas lp1-pc-* (v1) + 4 lp-pc-lc214-* (migração 20261125120000: republicam a fonte com a LC 214/2025 art. 542
    // e supersedem as v1 — a v1 continua PUBLISHED como histórico; 84ad).
    expect(lista.body.data).toHaveLength(8);
    expect(lista.body.data.filter((l: { supersedesId: string | null }) => l.supersedesId !== null)).toHaveLength(4);
    const v = await vigente('PRESUNCAO_IRPJ', '2026-03-31', '&discriminador=SERVICO');
    expect(v.status).toBe(200);
    expect(v.body.data).toMatchObject({ valorInt: 3200, fonte: 'Lei 9.249/1995 art. 15 § 1º III a', status: 'PUBLISHED' });
    expect((await vigente('IRPJ_ALIQ', '1990-12-31')).status).toBe(404);
    expect((await request(app).get(BASE)).status).toBe(401);
  });

  it('F-LP-2 b / item 12 — USER e ADMIN não propõem, publicam nem revogam (403); PLATFORM_ADMIN propõe DRAFT', async () => {
    for (const ator of [USER, ADMIN]) {
      expect((await request(app).post(BASE).set(authHeader(ator)).send(proposta())).status).toBe(403);
      expect((await request(app).post(`${BASE}/lp1-ta-irpj_aliq/revoke`).set(authHeader(ator))).status).toBe(403);
    }
    const id = await propor();
    for (const ator of [USER, ADMIN]) expect((await request(app).post(`${BASE}/${id}/publish`).set(authHeader(ator))).status).toBe(403);
    const row = await prisma.legalParameter.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: 'DRAFT', proposedById: PADMIN.id, publishedAt: null });
  });

  it('PAIS-NA-BORDA-F3 item 13 — tabela fora do registro ⇒ 400 PARAMETRO_LEGAL_TABELA_DESCONHECIDA no propose, no list e no vigente', async () => {
    const r = await request(app).post(BASE).set(authHeader(PADMIN)).send(proposta({ tabela: 'NAO_EXISTE' }));
    expect([r.status, r.body.code]).toEqual([400, 'PARAMETRO_LEGAL_TABELA_DESCONHECIDA']);
    const l = await request(app).get(`${BASE}?tabela=NAO_EXISTE`).set(authHeader(USER));
    expect([l.status, l.body.code]).toEqual([400, 'PARAMETRO_LEGAL_TABELA_DESCONHECIDA']);
    const v = await request(app).get(`${BASE}/vigente?tabela=NAO_EXISTE&chave=X&data=2027-01-01`).set(authHeader(USER));
    expect([v.status, v.body.code]).toEqual([400, 'PARAMETRO_LEGAL_TABELA_DESCONHECIDA']);
  });

  it('PAIS-NA-BORDA-F3 item 13 — GET /tabelas: o catálogo do registro, 53 itens (+3 da ponte PR-P0) com pais br; qualquer autenticado lê', async () => {
    expect((await request(app).get(`${BASE}/tabelas`)).status).toBe(401);
    const r = await request(app).get(`${BASE}/tabelas`).set(authHeader(USER));
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(53);
    expect((r.body.data as { pais: string }[]).every((t) => t.pais === 'br')).toBe(true);
    expect(r.body.data).toContainEqual({ tabela: 'INSS_EMPREGADO', dominio: 'dp', pais: 'br', tipoValor: 'json' });
  });

  it('itens 2–3 + DTO — fonte vazia, tabela fora do registro, data fora do calendário, dois valores ⇒ 400', async () => {
    const casos: Record<string, unknown>[] = [
      { fonte: '   ' },
      { tabela: 'INVENTADA' },
      { vigenteDesde: '2027-02-30' },
      { valorTexto: 'X' }, // com valorInt da proposta = dois valores
      { vigenteAte: '2026-12-31' }, // antes do vigenteDesde
      { tabela: 'FERIADO_NACIONAL', chave: '2027-11-20', valorInt: undefined, valorTexto: 'Consciência Negra' }, // PR-2
      { valorInt: undefined, valorTexto: 'TEXTO' }, // IRPJ_ALIQ é valorInt
      { tabela: 'PIS_COFINS', chave: 'PIS', discriminador: 'OUTRA' },
      { tabela: 'DEPRECIACAO_ANEXO_III', chave: '2', discriminador: 'ANEXO_III_IN_1700_2017' }, // PR-3: a taxa vai no valorJson, não em valorInt
      { extra: 1 }, // .strict()
    ];
    for (const c of casos) {
      const r = await request(app).post(BASE).set(authHeader(PADMIN)).send(proposta(c));
      expect([JSON.stringify(c), r.status]).toEqual([JSON.stringify(c), 400]);
    }
    // A semente já traz uma linha DRAFT (CBS 2027, IBS-CBS-2027 PR-1): nenhuma proposta recusada pode ter gravado outra.
    expect(await prisma.legalParameter.count({ where: { status: 'DRAFT', proposedById: PADMIN.id } })).toBe(0);
  });

  it('item 8 + item 5 — publicar faz a linha valer no lookup E na fotografia dos cálculos (cache invalidado); revogar volta', async () => {
    const svc = getFactory().getLegalParameterService();
    const aliq = async (data: string) => parametroVigente(tabelaApuracaoDe(await svc.fotografia(['TAX_ASSESSMENT', 'CSLL_ALIQUOTA', 'CODIGO_RECEITA'])), 'IRPJ_ALIQ', data);
    expect(await aliq('2027-03-31')).toBe(1500); // aquece o cache
    const id = await propor();
    expect(await aliq('2027-03-31')).toBe(1500); // DRAFT não vale
    const pub = await request(app).post(`${BASE}/${id}/publish`).set(authHeader(PADMIN));
    expect(pub.status).toBe(200);
    expect(pub.body.data).toMatchObject({ status: 'PUBLISHED', publishedById: PADMIN.id });
    expect(await aliq('2027-03-31')).toBe(1700);
    expect(await aliq('2026-12-31')).toBe(1500); // antes da vigência da nova
    expect((await vigente('IRPJ_ALIQ', '2027-03-31')).body.data.id).toBe(id);
    expect((await request(app).post(`${BASE}/${id}/publish`).set(authHeader(PADMIN))).status).toBe(409); // não é mais DRAFT

    const rev = await request(app).post(`${BASE}/${id}/revoke`).set(authHeader(PADMIN));
    expect(rev.status).toBe(200);
    expect(await aliq('2027-03-31')).toBe(1500);
    // L-6: só o status mudou — valor, fonte e vigência ficaram.
    expect(await prisma.legalParameter.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'REVOKED', valorInt: 1700, vigenteDesde: '2027-01-01', revokedById: PADMIN.id });
    expect((await request(app).post(`${BASE}/${id}/revoke`).set(authHeader(PADMIN))).status).toBe(409);
  });

  it('L-7 — substituta publicada tira a anterior do lookup mesmo com o mesmo vigenteDesde; outra chave ⇒ 400; revogar a substituta devolve a anterior', async () => {
    const outra = await request(app).post(BASE).set(authHeader(PADMIN)).send(proposta({ chave: 'IRPJ_ADIC_ALIQ', supersedesId: 'lp1-ta-irpj_aliq' }));
    expect(outra.status).toBe(400);
    expect((await request(app).post(BASE).set(authHeader(PADMIN)).send(proposta({ supersedesId: 'nao-existe' }))).status).toBe(404);

    const id = await propor({ vigenteDesde: '2017-03-16', valorInt: 1501, supersedesId: 'lp1-ta-irpj_aliq', fonte: 'IN RFB 1.700/2017 art. 29 caput (correção de teste)' });
    expect((await request(app).post(`${BASE}/${id}/publish`).set(authHeader(PADMIN))).status).toBe(200);
    expect((await vigente('IRPJ_ALIQ', '2026-03-31')).body.data).toMatchObject({ id, valorInt: 1501 });
    expect((await request(app).post(`${BASE}/${id}/revoke`).set(authHeader(PADMIN))).status).toBe(200);
    expect((await vigente('IRPJ_ALIQ', '2026-03-31')).body.data).toMatchObject({ id: 'lp1-ta-irpj_aliq', valorInt: 1500 });
  });

  it('publish — empate de vigenteDesde sem supersedesId ⇒ 409 (lookup ambíguo); substituída revogada antes da publicação ⇒ 409', async () => {
    const empate = await propor({ vigenteDesde: '2017-03-16' });
    expect((await request(app).post(`${BASE}/${empate}/publish`).set(authHeader(PADMIN))).status).toBe(409);

    const subst = await propor({ vigenteDesde: '2017-03-16', supersedesId: 'lp1-ta-irpj_aliq' });
    expect((await request(app).post(`${BASE}/lp1-ta-irpj_aliq/revoke`).set(authHeader(PADMIN))).status).toBe(200);
    expect((await request(app).post(`${BASE}/${subst}/publish`).set(authHeader(PADMIN))).status).toBe(409);
  });

  it('L-5 / item 8 — proposed, published e revoked na corrente da PLATAFORMA (nenhuma empresa), encadeados', async () => {
    const id = await propor();
    await request(app).post(`${BASE}/${id}/publish`).set(authHeader(PADMIN));
    await request(app).post(`${BASE}/${id}/revoke`).set(authHeader(PADMIN));
    const ev = await prisma.auditEvent.findMany({ where: { targetId: id }, orderBy: { seq: 'asc' } });
    expect(ev.map((e) => e.eventType)).toEqual(['legal_parameter.proposed', 'legal_parameter.published', 'legal_parameter.revoked']);
    expect(ev.every((e) => e.scopeUserId === PLATFORM_AUDIT_SCOPE.ownerUserId && e.unitId === PLATFORM_AUDIT_SCOPE.unitId && e.actorUserId === PADMIN.id)).toBe(true);
    expect(ev[1].prevHash).toBe(ev[0].hash);
    expect(JSON.parse(ev[0].payload)).toMatchObject({ legalParameterId: id, tabela: 'TAX_ASSESSMENT', chave: 'IRPJ_ALIQ', valorInt: '1700' });
    const verify = await getFactory().getAuditService().verifyAuditChain(PLATFORM_AUDIT_SCOPE);
    expect(verify).toMatchObject({ ok: true, checkedEvents: 3 });
  });
});

/** PR-F3-2 (a381) — banco real e registro de brinquedo: nenhuma tabela real usa `requires` ainda (chegam com a ponte). Nomes TOY_*: com o nome de tabela real, a semente responde pela linha revogada. */
describe('BE-INCR-PAIS-NA-BORDA-F3 PR-F3-2 — 409 PARAMETRO_LEGAL_COM_DEPENDENTE', () => {
  const formatos = createFormatRegistry([
    { table: 'TOY_ALIQUOTA', domain: 'toy', country: 'br', value: 'int', check: () => null },
    {
      table: 'TOY_GRAU', domain: 'toy', country: 'br', value: 'int', check: () => null, requires: ['TOY_ALIQUOTA'],
      checkAgainst: (l, ctx) => (ctx.rowsInForce('TOY_ALIQUOTA').some((r) => r.chave === `GRAU_${l.valorInt}`) ? null : `sem TOY_ALIQUOTA/GRAU_${l.valorInt}`),
    },
  ]);
  const servico = (repo = new LegalParameterRepository()) =>
    new LegalParameterService(repo, { canRead: () => true, canManage: (a) => a.role === 'PLATFORM_ADMIN' }, getFactory().getAuditService(), new LegalParameterRecalcJobRepository(), formatos);
  const ATOR = { userId: PADMIN.id, role: 'PLATFORM_ADMIN' };
  const aliquota = { tabela: 'TOY_ALIQUOTA', chave: 'GRAU_3', valorInt: 300 };
  const grau = { tabela: 'TOY_GRAU', chave: 'ESTAB', valorInt: 3 };
  const status = async (id: string) => (await prisma.legalParameter.findUniqueOrThrow({ where: { id } })).status;
  const post = (rota: string) => request(app).post(`${BASE}/${rota}`).set(authHeader(PADMIN));

  beforeAll(() => pushTestSchema());
  beforeEach(() => seedUser({ id: PADMIN.id, username: PADMIN.username, role: PADMIN.role }));
  afterEach(async () => {
    jest.restoreAllMocks();
    await resetDb();
  });
  afterAll(() => disconnectDb());

  it('critério 3 — revogar TOY_ALIQUOTA/GRAU_3 com dependente publicada ⇒ 409 com a lista; nada muda no banco', async () => {
    jest.spyOn(getFactory(), 'getLegalParameterService').mockReturnValue(servico());
    const a = await propor(aliquota);
    expect((await post(`${a}/publish`)).status).toBe(200);
    const b = await propor(grau);
    expect((await post(`${b}/publish`)).status).toBe(200);
    const r = await post(`${a}/revoke`);
    expect(r.status).toBe(409);
    expect(LegalParameterDependentsConflictSchema.parse(r.body)).toMatchObject({ total: 1, dependentes: [{ id: b, tabela: 'TOY_GRAU', chave: 'ESTAB', discriminador: null }] });
    expect(await status(a)).toBe('PUBLISHED');
    expect((await prisma.auditEvent.findMany({ where: { targetId: a }, orderBy: { seq: 'asc' } })).map((e) => e.eventType)).toEqual(['legal_parameter.proposed', 'legal_parameter.published']);
    expect(await prisma.legalParameterRecalcJob.count({ where: { legalParameterId: a, evento: 'REVOKED' } })).toBe(0);
    // Revogada a dependente, a requerida sai.
    expect((await post(`${b}/revoke`)).status).toBe(200);
    expect((await post(`${a}/revoke`)).status).toBe(200);
  });

  /** Para na escrita (dentro da tx, status gravado e sem commit) até a outra operação ter pedido a própria tx. */
  class RepoComBarreira extends LegalParameterRepository {
    private escrita!: () => void;
    private liberar!: () => void;
    readonly escreveu = new Promise<void>((ok) => { this.escrita = ok; });
    private readonly liberada = new Promise<void>((ok) => { this.liberar = ok; });
    readonly eventos: string[] = [];
    private async parar<T>(quem: string, r: T): Promise<T> {
      this.eventos.push(`${quem} escreveu`);
      this.escrita();
      await this.liberada;
      return r;
    }
    override async markRevoked(...a: Parameters<LegalParameterRepository['markRevoked']>) { return this.parar('revoke', await super.markRevoked(...a)); }
    override async markPublished(...a: Parameters<LegalParameterRepository['markPublished']>) { return this.parar('publish', await super.markPublished(...a)); }
    private abertas = 0;
    override runTransaction: LegalParameterRepository['runTransaction'] = (fn) => {
      this.eventos.push('pediu tx');
      const p = super.runTransaction(fn);
      if (++this.abertas === 2) setTimeout(this.liberar, 100); // a 2ª já está na fila da trava do banco
      return p;
    };
  }

  it.each(['revoke', 'publish'] as const)('item 18 — revogar A × publicar B ao mesmo tempo, %s escreve primeiro: uma termina, a outra recebe 409', async (primeira) => {
    const semBarreira = servico();
    const propoe = (d: typeof aliquota) => semBarreira.propose(ATOR, { ...d, fonte: 'Lei de teste', vigenteDesde: '2027-01-01', motivo: 'm' });
    const a = (await propoe(aliquota)).id;
    await semBarreira.publish(ATOR, a);
    const b = (await propoe(grau)).id;

    const repo = new RepoComBarreira();
    const svc = servico(repo);
    const op = { revoke: () => svc.revoke(ATOR, a), publish: () => svc.publish(ATOR, b) };
    const p1 = op[primeira]();
    await repo.escreveu;
    const p2 = op[primeira === 'revoke' ? 'publish' : 'revoke']();
    const [r1, r2] = await Promise.allSettled([p1, p2]);

    expect(repo.eventos.slice(0, 3)).toEqual(['pediu tx', `${primeira} escreveu`, 'pediu tx']); // intercaladas de fato
    expect(r1.status).toBe('fulfilled');
    expect(r2).toMatchObject({ status: 'rejected', reason: { statusCode: 409, errorCode: primeira === 'revoke' ? 'CONFLICT' : 'PARAMETRO_LEGAL_COM_DEPENDENTE' } });
    expect([await status(a), await status(b)]).toEqual(primeira === 'revoke' ? ['REVOKED', 'DRAFT'] : ['PUBLISHED', 'PUBLISHED']);
  });
});
