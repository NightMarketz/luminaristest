/**
 * BE-INCR-PAIS-NA-BORDA-F3 PR-F3-2 itens 16–18 (F-F3-10 a, F-F3-13 a; critério 3 do DoR; lacuna a381) — revogar ou
 * publicar por cima de uma linha da qual outra depende ⇒ 409 `PARAMETRO_LEGAL_COM_DEPENDENTE`, com a escrita primeiro e
 * a releitura pelo mesmo `tx`. Registro de brinquedo com os nomes do contrato (as tabelas reais chegam com a ponte).
 */
import type { LegalParameter } from 'generated/prisma';
import { LegalParameterService } from '../LegalParameterService';
import { createFormatRegistry, type LegalParameterFormatRegistration } from '../../models/formatRegistry';
import { LegalParameterDependentsConflictSchema } from '../../dtos/LegalParameterDto';
import { ConflictError, LinhaLegalComDependenteError, ValidationError } from '../../../../lib/errors';
import { handleApiError } from '../../../../lib/apiUtils';

const ATOR = { userId: 'padmin', role: 'PLATFORM_ADMIN' };
const CODIGO = 'PARAMETRO_LEGAL_COM_DEPENDENTE';

const reg = (r: Partial<LegalParameterFormatRegistration> & { table: string }): LegalParameterFormatRegistration => ({ domain: 'toy', country: 'br', value: 'int', check: () => null, ...r });
const formatos = createFormatRegistry([
  reg({ table: 'RAT_ALIQUOTA' }),
  reg({ table: 'FAP_LIMITES' }),
  reg({ table: 'SOLTA' }),
  reg({
    table: 'RAT_GRAU_ESTABELECIMENTO',
    requires: ['RAT_ALIQUOTA'],
    checkAgainst: (l, ctx) => (ctx.rowsInForce('RAT_ALIQUOTA').some((r) => r.chave === `GRAU_${l.valorInt}`) ? null : `sem RAT_ALIQUOTA/GRAU_${l.valorInt}`),
  }),
  reg({
    table: 'FAP_ESTABELECIMENTO',
    value: (l) => (l.valorJson !== undefined ? 'json' : 'int'),
    requires: ['FAP_LIMITES'],
    checkAgainst(l, ctx) {
      const teto = [...ctx.rowsInForce('FAP_LIMITES')].sort((a, b) => b.vigenteDesde.localeCompare(a.vigenteDesde))[0]?.valorInt;
      return typeof teto === 'number' && (l.valorInt ?? 0) <= teto ? null : `FAP ${l.valorInt} acima do teto ${teto ?? 'ausente'}`;
    },
  }),
]);

function linha(over: Partial<LegalParameter> & { id: string; tabela: string }): LegalParameter {
  return {
    chave: 'X', discriminador: null, valorInt: 1, valorTexto: null, valorJson: null, fonte: 'Lei de teste', fonteUrl: null,
    fonteSha256: null, vigenteDesde: '2026-01-01', vigenteAte: null, status: 'PUBLISHED', supersedesId: null, motivo: 'm',
    proposedById: 'u', publishedById: 'u', publishedAt: new Date('2026-01-01T00:00:00Z'), revokedById: null, revokedAt: null,
    createdAt: new Date('2026-06-01T00:00:00Z'), ...over,
  };
}
const aliquota = (over: Partial<LegalParameter> = {}) => linha({ id: 'aliq-3', tabela: 'RAT_ALIQUOTA', chave: 'GRAU_3', valorInt: 300, ...over });
const grau = (id = 'grau', over: Partial<LegalParameter> = {}) => linha({ id, tabela: 'RAT_GRAU_ESTABELECIMENTO', chave: id, discriminador: 'filial', valorInt: 3, ...over });
const teto = (over: Partial<LegalParameter> = {}) => linha({ id: 'teto', tabela: 'FAP_LIMITES', chave: 'MAX_X10000', valorInt: 20000, ...over });
const fap = (over: Partial<LegalParameter> = {}) => linha({ id: 'fap', tabela: 'FAP_ESTABELECIMENTO', chave: 'ESTAB', valorInt: 18000, ...over });

/** Repositório falso com tx de verdade: erro desfaz o estado. `chamadas` anota a ordem e se a chamada veio pelo `tx`. */
function montar(inicio: LegalParameter[]) {
  let db = inicio.map((l) => ({ ...l }));
  const tx = { tx: true };
  const chamadas: string[] = [];
  const anota = (nome: string, t?: unknown) => void chamadas.push(`${nome}${t === tx ? '@tx' : ''}`);
  const marca = (id: string, de: string, campos: Partial<LegalParameter>) => {
    const ok = db.some((l) => l.id === id && l.status === de);
    if (ok) db = db.map((l) => (l.id === id ? { ...l, ...campos } : l));
    return ok;
  };
  const repo = {
    async runTransaction<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
      const antes = db;
      try { return await fn(tx); } catch (e) { db = antes; throw e; }
    },
    async findById(id: string, t?: unknown) { anota('findById', t); return db.find((l) => l.id === id) ?? null; },
    async findMany(f: { tabela?: string }, t?: unknown) { anota('findMany', t); return db.filter((l) => l.tabela === f.tabela); },
    async findPublished(ts: string[], t?: unknown) { anota('findPublished', t); return db.filter((l) => ts.includes(l.tabela) && l.status === 'PUBLISHED'); },
    async markPublished(id: string, _a: string, at: Date, t: unknown) { anota('markPublished', t); return marca(id, 'DRAFT', { status: 'PUBLISHED', publishedAt: at }); },
    async markRevoked(id: string, _a: string, at: Date, t: unknown) { anota('markRevoked', t); return marca(id, 'PUBLISHED', { status: 'REVOKED', revokedAt: at }); },
  };
  const audit = { append: jest.fn() };
  const jobs = { create: jest.fn() };
  const agendar = jest.fn();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- colaboradores falsos, só o que o caminho toca
  const svc = new LegalParameterService(repo as any, { canRead: () => true, canManage: () => true }, audit as any, jobs as any, formatos);
  svc.setAoEnfileirar(agendar);
  const semEfeito = () => {
    expect(audit.append).not.toHaveBeenCalled();
    expect(jobs.create).not.toHaveBeenCalled();
    expect(agendar).not.toHaveBeenCalled();
    expect(db).toEqual(inicio);
    expect(chamadas).not.toContain('findPublished'); // o `aquecer` lê fora da tx
  };
  return { svc, chamadas, audit, jobs, semEfeito, status: (id: string) => db.find((l) => l.id === id)?.status };
}

async function recusa(p: Promise<unknown>): Promise<LinhaLegalComDependenteError> {
  const e = await p.catch((x: unknown) => x);
  expect(e).toBeInstanceOf(LinhaLegalComDependenteError);
  expect(e).toBeInstanceOf(ConflictError);
  return e as LinhaLegalComDependenteError;
}

describe('item 16 — revoke com dependente', () => {
  it('critério 3: 409 com a dependente na lista; a linha continua PUBLISHED, sem auditoria, job nem aquecimento', async () => {
    const m = montar([aliquota(), grau()]);
    const e = await recusa(m.svc.revoke(ATOR, 'aliq-3'));
    m.semEfeito();
    // Escrita primeiro, releitura depois, tudo pelo tx; leituras do gate ≤ 1 + nº de tabelas dependentes (aqui, 1 ≤ 2).
    expect(m.chamadas).toEqual(['findById@tx', 'markRevoked@tx', 'findPublished@tx']);
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    handleApiError(e, res as never);
    expect(res.status).toHaveBeenCalledWith(409);
    const corpo = res.json.mock.calls[0][0] as unknown;
    expect(LegalParameterDependentsConflictSchema.parse(corpo)).toEqual({
      code: CODIGO, total: 1, message: expect.stringContaining('RAT_ALIQUOTA/GRAU_3') as string,
      dependentes: [{ id: 'grau', tabela: 'RAT_GRAU_ESTABELECIMENTO', chave: 'grau', discriminador: 'filial', erro: 'RAT_GRAU_ESTABELECIMENTO/grau: sem RAT_ALIQUOTA/GRAU_3 (em 2026-01-01).' }],
    });
  });

  it('tabela sem dependentes: o caminho de antes, com as mesmas chamadas ao repositório', async () => {
    const m = montar([linha({ id: 's', tabela: 'SOLTA' })]);
    await expect(m.svc.revoke(ATOR, 's')).resolves.toMatchObject({ status: 'REVOKED' });
    expect(m.chamadas).toEqual(['findById@tx', 'markRevoked@tx', 'findPublished']); // a última é o `aquecer`
    expect([m.audit.append.mock.calls.length, m.jobs.create.mock.calls.length]).toEqual([1, 1]);
  });

  it('linha já REVOKED ⇒ 409 CONFLICT de antes; o gate não roda', async () => {
    const m = montar([aliquota({ status: 'REVOKED' }), grau()]);
    await expect(m.svc.revoke(ATOR, 'aliq-3')).rejects.toMatchObject({ statusCode: 409, errorCode: 'CONFLICT' });
    expect(m.chamadas).toEqual(['findById@tx', 'markRevoked@tx']);
  });

  it.each<[string, LegalParameter[]]>([
    ['outra chave cobre', [aliquota(), aliquota({ id: 'aliq-3b', vigenteDesde: '2025-01-01' }), grau()]],
    ['vigência não cruza', [aliquota({ vigenteAte: '2026-06-30' }), aliquota({ id: 'aliq-3b', vigenteDesde: '2026-07-01' }), grau('grau', { vigenteDesde: '2026-07-01' })]],
    ['dependente já revogada', [aliquota(), grau('grau', { status: 'REVOKED' })]],
    ['dependente já fora do formato antes', [aliquota(), grau('grau', { valorInt: 9 })]],
    ['dependente com JSON corrompido', [teto({ id: 'aliq-3' }), fap({ valorInt: null, valorJson: '{' })]],
  ])('revoga quando a escrita não quebra nada: %s', async (_nome, db) => {
    const m = montar(db);
    await expect(m.svc.revoke(ATOR, 'aliq-3')).resolves.toMatchObject({ status: 'REVOKED' });
  });

  it.each([[50, 50], [53, 50]])('%i dependentes ⇒ lista com %i e o total real, ainda numa leitura', async (havia, listadas) => {
    const m = montar([aliquota(), ...Array.from({ length: havia }, (_, i) => grau(`g${i}`))]);
    const e = await recusa(m.svc.revoke(ATOR, 'aliq-3'));
    expect([e.dependentes.length, e.total]).toEqual([listadas, havia]);
    expect(m.chamadas.filter((c) => c === 'findPublished@tx')).toHaveLength(1);
  });
});

describe('revogar a substituta confere a linha que volta ao vigor (L-20261216-050735-42dd)', () => {
  const nova = (over: Partial<LegalParameter> = {}) => grau('grau-novo', { chave: 'grau', valorInt: 2, supersedesId: 'grau', ...over });
  const grau2 = aliquota({ id: 'aliq-2', chave: 'GRAU_2', valorInt: 200 });

  it('a antiga já não cabe na tabela requerida ⇒ 409 com a saída; a substituta segue PUBLISHED e nada é gravado', async () => {
    const m = montar([grau2, grau(), nova()]);
    const e = await m.svc.revoke(ATOR, 'grau-novo').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ConflictError);
    expect((e as Error).message).toContain('RAT_GRAU_ESTABELECIMENTO/grau');
    expect((e as Error).message).toContain('sem RAT_ALIQUOTA/GRAU_3');
    expect((e as Error).message).toContain('supersedesId');
    expect(m.status('grau-novo')).toBe('PUBLISHED');
    m.semEfeito();
  });

  it('a saída indicada funciona: publicar a linha certa por cima da substituta', async () => {
    const m = montar([grau2, grau(), nova(), grau('certa', { chave: 'grau', valorInt: 2, status: 'DRAFT', supersedesId: 'grau-novo' })]);
    await m.svc.publish(ATOR, 'certa');
    expect(m.status('certa')).toBe('PUBLISHED');
  });

  it.each([
    ['a antiga ainda cabe', [grau2, aliquota(), grau(), nova()]],
    ['a antiga já está revogada (ninguém volta)', [grau2, grau('grau', { status: 'REVOKED' }), nova()]],
    ['outra linha publicada também substitui a antiga', [grau2, grau(), nova(), grau('irma', { chave: 'grau', valorInt: 2, supersedesId: 'grau', vigenteDesde: '2027-01-01' })]],
    ['a revogada não substituía ninguém', [grau2, nova({ supersedesId: null })]],
  ])('controle: %s ⇒ revoga', async (_caso, inicio) => {
    const m = montar(inicio);
    await m.svc.revoke(ATOR, 'grau-novo');
    expect(m.status('grau-novo')).toBe('REVOKED');
  });
});

describe('item 17 — publish de linha com dependentes', () => {
  const novo = (over: Partial<LegalParameter>) => teto({ id: 'novo', status: 'DRAFT', publishedAt: null, ...over });

  it.each<[string, Partial<LegalParameter>]>([
    ['teto menor por supersedesId', { valorInt: 15000, supersedesId: 'teto' }],
    ['teto menor com vigência nova que cruza', { valorInt: 15000, vigenteDesde: '2027-01-01' }],
    ['mesmo teto com a vigência encurtada', { vigenteAte: '2026-12-31', supersedesId: 'teto' }],
  ])('FAP_LIMITES/MAX_X10000: %s ⇒ 409 e nada é gravado', async (_nome, over) => {
    const m = montar([teto(), fap(), novo(over)]);
    const e = await recusa(m.svc.publish(ATOR, 'novo'));
    expect(e.dependentes.map((d) => d.id)).toEqual(['fap']);
    m.semEfeito();
    // 1ª findPublished: o empate, como antes; 2ª: a do gate, depois da escrita.
    expect(m.chamadas).toEqual([...(over.supersedesId ? ['findById@tx', 'findById@tx'] : ['findById@tx']), 'findPublished@tx', 'markPublished@tx', 'findPublished@tx']);
  });

  it('encurtar a vigência só recusa quem ficou descoberto: a dependente que cabe no trecho novo passa', async () => {
    const m = montar([teto(), fap({ vigenteAte: '2026-12-31' }), novo({ vigenteAte: '2026-12-31', supersedesId: 'teto' })]);
    await expect(m.svc.publish(ATOR, 'novo')).resolves.toMatchObject({ status: 'PUBLISHED' });
  });

  it('dependente só no trecho que a substituta deixou de cobrir ⇒ 409', async () => {
    const m = montar([teto(), fap({ vigenteDesde: '2027-01-01' }), novo({ vigenteAte: '2026-12-31', supersedesId: 'teto' })]);
    expect((await recusa(m.svc.publish(ATOR, 'novo'))).total).toBe(1);
  });

  it('tabela sem dependentes nem requires: as mesmas chamadas de antes', async () => {
    const m = montar([linha({ id: 's', tabela: 'SOLTA', status: 'DRAFT' })]);
    await m.svc.publish(ATOR, 's');
    expect(m.chamadas).toEqual(['findById@tx', 'findPublished@tx', 'markPublished@tx', 'findPublished']);
  });
});

describe('item 18 — publish da dependente confere as requeridas depois da escrita', () => {
  const rascunho = grau('grau', { status: 'DRAFT', publishedAt: null });

  it('requerida em vigor ⇒ publica, com a releitura depois do markPublished', async () => {
    const m = montar([aliquota(), rascunho]);
    await m.svc.publish(ATOR, 'grau');
    expect(m.chamadas).toEqual(['findById@tx', 'findPublished@tx', 'markPublished@tx', 'findPublished@tx', 'findPublished']);
  });

  it('requerida que nunca valeu ⇒ 400, como antes', async () => {
    const m = montar([rascunho]);
    await expect(m.svc.publish(ATOR, 'grau')).rejects.toBeInstanceOf(ValidationError);
    m.semEfeito();
  });

  it('requerida revogada depois da proposta ⇒ 409 CONFLICT', async () => {
    const m = montar([aliquota({ status: 'REVOKED', revokedAt: new Date('2026-06-02T00:00:00Z') }), rascunho]);
    await expect(m.svc.publish(ATOR, 'grau')).rejects.toMatchObject({ statusCode: 409, errorCode: 'CONFLICT' });
    m.semEfeito();
  });
});
