import assert from 'node:assert/strict';
import fs, { linkSync, mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { mock, test } from 'node:test';
import { arquivoDaTrava, arquivoDoEstado, comTrava, lerEstado } from '../engine/armazem.ts';
import { lerTrilha } from '../engine/auditoria.ts';
import { assinado, assinarRelease } from '../engine/assinatura.ts';
import { type Contexto, lerLimites, type Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { avaliar } from '../engine/maquina.ts';
import { acertarTrilha, gravarComTrilha, linhaDaTrilha } from '../engine/registro.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { hashDoManifestoDeRelease } from '../schemas/manifesto-release.ts';
import { canonico, hashDoManifesto } from '../schemas/manifesto.ts';
import { ambienteFalso, SPEC, tarefa } from './ambiente-falso.ts';
import { escrever } from './pastas.ts';

const NO = 'DEMO';
const IRMA = 'L-20261203-000000-aaaa';
const TAG = 'release-20261203-1500';
const OUTRA_TAG = 'release-20261101-0000';
const AGORA = '2026-12-03T15:00:00.000Z';
const spec_hash = 'd'.repeat(64);
const limites = lerLimites();

const manifestoDe = (id: string) => ({
  versao: 1, task_id: id, spec_id: SPEC, spec_hash, pr: 7, merge_sha: 'c'.repeat(40), arquivos: [], gerado_em: AGORA,
});
const assinaturaDe = (hash: string) => ({ quem: 'dono', quando: AGORA, sha256_manifesto: hash, frase: 'assino' });

/** O release montado e assinado; `muda` entra depois da assinatura. */
function releaseDe(ids: readonly string[], muda: Record<string, unknown> = {}, antes: Record<string, unknown> = {}) {
  const corpo = {
    versao: 1, release: TAG, gerado_em: AGORA,
    tarefas: ids.map((id) => ({ task_id: id, sha256_manifesto: hashDoManifesto(manifestoDe(id)) })), ...antes,
  };
  return { ...corpo, assinatura: assinaturaDe(hashDoManifestoDeRelease(corpo)), ...muda };
}

/** Estado e trilha de verdade em pasta temporária; o release e os manifestos, em `evidence/`. */
function cenario(ids: readonly string[] = [NO, IRMA]) {
  const amb = ambienteFalso();
  const estado = (id = NO) => lerEstado(amb.raiz, id);
  const semear = (id: string, muda: Partial<EstadoTarefa> = {}) => {
    const t = tarefa({ task_id: id, tipo: id === NO ? 'no' : 'lacuna', estado: 'HUMAN_SIGNOFF', pr: 7, spec_hash, ...muda });
    gravarComTrilha(amb.raiz, t, linhaDaTrilha({ amb, tarefa: t, evento: 'pacote_pronto', opcoes: {} }, 'transicao', t.estado));
  };
  const manifesto = (id: string, muda: object = {}) =>
    escrever(amb.repo, `evidence/${id}/manifest.json`, JSON.stringify({ ...manifestoDe(id), ...muda }));
  const publicar = (release: object) => escrever(amb.repo, `evidence/${TAG}/release.json`, JSON.stringify(release));
  for (const id of ids) {
    semear(id);
    manifesto(id);
  }
  publicar(releaseDe(ids));
  const assinar = (id = NO, opcoes: Opcoes = {}) => assinarRelease(amb, id, { release: TAG, ...opcoes }, limites);
  /** Sem `--release`, na ordem em que a `transicao` (B-3b) vai chamar. */
  const assinarSo = (opcoes: Opcoes = {}): void => {
    const ctx: Contexto = { amb, tarefa: acertarTrilha(amb.raiz, NO) as EstadoTarefa, evento: 'assinado', opcoes };
    const { fatos, marca } = assinado(ctx);
    const v = avaliar(ctx.tarefa, 'assinado', { ...fatos, limites });
    if (!v.ok) throw new ErroDoMotor(v.saida, v.motivo);
    gravarComTrilha(amb.raiz, { ...ctx.tarefa, estado: v.para }, linhaDaTrilha(ctx, 'transicao', v.para, marca));
  };
  const gravado = () => ['estado', 'audit'].map((p) =>
    readdirSync(join(amb.raiz, p)).sort().map((n) => [n, readFileSync(join(amb.raiz, p, n), 'utf8')]));
  /** Recusa com este código e este motivo, e o disco fica igual (estado, trilha, travas). */
  const recusa = async (codigo: number, motivo: RegExp, fazer: () => unknown, nome = String(motivo)) => {
    const antes = gravado();
    await assert.rejects(async () => fazer(), (e) => {
      assert.ok(e instanceof ErroDoMotor, `${nome}: ${String(e)}`);
      assert.equal(e.codigo, codigo, `${nome}: ${e.message}`);
      assert.match(e.message, motivo, nome);
      return true;
    });
    assert.deepEqual(gravado(), antes, nome);
  };
  const assinadas = () => lerTrilha(amb.raiz).filter((l) => l.evento === 'assinado');
  return { amb, estado, semear, manifesto, publicar, assinar, assinarSo, gravado, recusa, assinadas };
}

const discoCheio = () => Object.assign(new Error('ENOSPC: disco cheio'), { code: 'ENOSPC' });
/** O `rename` do estado desta tarefa falha na `vez`-ésima vez: 1 = gravar a transição, 2 = tirar a linha já escrita. */
function renameFalha(id: string, vez = 1): void {
  const original = fs.renameSync;
  let chamadas = 0;
  mock.method(fs, 'renameSync', (de: string, para: string) => {
    if (para.endsWith(`${id}.json`) && ++chamadas === vez) throw discoCheio();
    original(de, para);
  });
  syncBuiltinESMExports();
}
function trilhaFalha(id: string): void {
  const original = fs.appendFileSync;
  mock.method(fs, 'appendFileSync', (arquivo: string, texto: Buffer) => {
    if (texto.includes(`"${id}"`)) throw discoCheio();
    original(arquivo, texto);
  });
  syncBuiltinESMExports();
}
const livrar = (): void => { mock.restoreAll(); syncBuiltinESMExports(); };

test('o release leva todas as tarefas a DONE, com uma linha de trilha cada; repetir não grava nada', async () => {
  const c = cenario();
  assert.equal(await c.assinar(), `release ${TAG}: ${NO}, ${IRMA} -> DONE`);
  for (const id of [NO, IRMA]) assert.deepEqual([c.estado(id)?.estado, c.estado(id)?.release], ['DONE', TAG]);
  const comando = canonico({ release: TAG, sha256_assinado: hashDoManifestoDeRelease(releaseDe([NO, IRMA])) });
  assert.deepEqual(c.assinadas().map((l) => [l.task_id, l.de, l.para, l.ator, l.comando]), [
    [NO, 'HUMAN_SIGNOFF', 'DONE', 'dono', comando], [IRMA, 'HUMAN_SIGNOFF', 'DONE', 'dono', comando],
  ]);

  const antes = c.gravado();
  for (const id of [NO, IRMA]) assert.match(await c.assinar(id), /^repetido: .*nenhuma transição nova$/);
  assert.deepEqual(c.gravado(), antes);
});

test('a trilha de cada tarefa do release guarda quem chamou e a frase', async () => {
  const c = cenario();
  await c.assinar(NO, { frase: 'assino', sessao: 's1', manifesto: `evidence/${TAG}/release.json` });
  const sha256_assinado = hashDoManifestoDeRelease(releaseDe([NO, IRMA]));
  for (const l of c.assinadas()) assert.equal(l.comando, canonico({ frase: 'assino', sessao: 's1', release: TAG, sha256_assinado }));
  const longa = cenario();
  await longa.recusa(3, /longo demais para a trilha/, () => longa.assinar(NO, { frase: 'x'.repeat(500) }));
});

test('gravar release e assinatura no manifesto da tarefa não muda o hash listado no release', async () => {
  const c = cenario([NO]);
  c.manifesto(NO, { release: TAG, assinatura: assinaturaDe(hashDoManifesto(manifestoDe(NO))) });
  await c.assinar();
  assert.equal(c.estado()?.estado, 'DONE');
});

test('uma tarefa que não confere, a última da lista, recusa o release inteiro', async () => {
  type Cenario = ReturnType<typeof cenario>;
  const casos: Record<string, [(c: Cenario) => unknown, RegExp]> = {
    'fora de HUMAN_SIGNOFF': [(c) => c.semear(IRMA, { estado: 'EVIDENCE_READY' }), /aaaa: evento assinado não vale em EVIDENCE_READY/],
    cancelada: [(c) => c.semear(IRMA, { estado: 'CANCELLED', release: TAG }), /não vale em CANCELLED/],
    'DONE por outro release': [(c) => c.semear(IRMA, { estado: 'DONE', release: OUTRA_TAG }), /não vale em DONE/],
    'DONE sem release': [(c) => c.semear(IRMA, { estado: 'DONE' }), /não vale em DONE/],
    'tarefa inexistente': [(c) => c.publicar(releaseDe([NO, IRMA, 'OUTRA'])), /OUTRA: a tarefa não existe/],
    'sem manifesto da tarefa': [(c) => c.publicar(releaseDe([NO, 'OUTRA'])) && c.semear('OUTRA'), /OUTRA: manifesto não encontrado/],
    'manifesto da tarefa mudado': [(c) => c.manifesto(IRMA, { merge_sha: 'e'.repeat(40) }), /mudou depois de o release ser montado/],
    'campo estranho no manifesto da tarefa': [(c) => c.manifesto(IRMA, { extra: 1 }), /mudou depois de o release ser montado/],
    'manifesto da tarefa de outro release': [(c) => c.manifesto(IRMA, { release: OUTRA_TAG }), /o manifesto é do release-20261101-0000/],
    'manifesto de outra tarefa': [(c) => c.manifesto(IRMA, { task_id: NO }), /o manifesto é da tarefa DEMO/],
    'sem assinatura': [(c) => c.publicar(releaseDe([NO, IRMA], { assinatura: undefined })), /sem assinatura/],
    'lista trocada depois da assinatura': [(c) => c.publicar({ ...releaseDe([NO, IRMA]), assinatura: releaseDe([NO]).assinatura }), /é de outro conteúdo/],
    'campo estranho depois da assinatura': [(c) => c.publicar(releaseDe([NO, IRMA], { nota: 'x' })), /é de outro conteúdo/],
    'arquivo de outro release': [(c) => c.publicar(releaseDe([NO, IRMA], {}, { release: OUTRA_TAG })), /é do release release-20261101-0000/],
  };
  for (const [nome, [estragar, motivo]] of Object.entries(casos)) {
    const c = cenario();
    estragar(c);
    await c.recusa(3, motivo, () => c.assinar(), nome);
  }
});

test('release ausente, tarefa fora da lista, tag ou id inválido e arquivo fora do contrato', async () => {
  const c = cenario();
  for (const tag of ['../fora', 'release-2026-1', `${TAG}/..`, '', undefined]) {
    await c.recusa(2, /--release pede release-AAAAMMDD-HHMM/, () => c.assinar(NO, { release: tag }));
  }
  await c.recusa(3, /manifesto de release não encontrado/, () => c.assinar(NO, { release: OUTRA_TAG }));
  c.publicar(releaseDe([IRMA]));
  await c.recusa(3, /DEMO não está no release/, () => c.assinar());
  c.publicar(releaseDe([NO, '../fora']));
  await c.recusa(2, /task_id inválido/, () => c.assinar());
  c.publicar(releaseDe([NO, IRMA], { versao: 2 }));
  await c.recusa(1, /versao 2 .* maior que a deste motor/, () => c.assinar());
  c.publicar(releaseDe([NO, IRMA], { assinatura: { ...assinaturaDe('f'.repeat(64)), quem: 'maestro' } }));
  await c.recusa(1, /fora do contrato: assinatura\.quem/, () => c.assinar());
});

test('tarefa do release travada por outra execução: saída 1, nada gravado', async () => {
  const c = cenario();
  await comTrava(c.amb.raiz, [IRMA], () => c.recusa(1, /está travada por outra execução/, () => c.assinar()));
  assert.equal(fs.existsSync(arquivoDaTrava(c.amb.raiz, NO)), false);
});

test('parou no meio, em qualquer ponto: repetir termina as que faltam, com uma linha por tarefa', async () => {
  const ids = ['NO-A', 'NO-B', 'NO-C'];
  for (const [nome, quebrar, gravadas] of [
    ['estado de B', () => renameFalha('NO-B'), 1],
    ['trilha de B', () => trilhaFalha('NO-B'), 2],
    ['limpeza de B', () => renameFalha('NO-B', 2), 2],
    ['trilha de C', () => trilhaFalha('NO-C'), 3],
  ] as const) {
    const c = cenario(ids);
    quebrar();
    await assert.rejects(c.assinar('NO-A'), (e) => e instanceof ErroDoMotor && e.codigo === 1, nome).finally(livrar);
    assert.deepEqual(ids.map((id) => c.estado(id)?.estado), ids.map((_, i) => (i < gravadas ? 'DONE' : 'HUMAN_SIGNOFF')), nome);
    const primeira = readFileSync(arquivoDoEstado(c.amb.raiz, 'NO-A'), 'utf8');

    const faltam = ids.slice(gravadas).join(', ');
    assert.match(await c.assinar('NO-A'), faltam ? new RegExp(`: ${faltam} -> DONE$`) : /^repetido: .*nenhuma transição nova$/, nome);
    assert.deepEqual(ids.map((id) => [c.estado(id)?.estado, c.estado(id)?.linha_pendente]), ids.map(() => ['DONE', undefined]), nome);
    assert.equal(readFileSync(arquivoDoEstado(c.amb.raiz, 'NO-A'), 'utf8'), primeira, nome);
    assert.deepEqual(c.assinadas().map((l) => l.task_id), ids, nome);
    const fim = c.gravado();
    assert.match(await c.assinar('NO-C'), /^repetido/);
    assert.deepEqual(c.gravado(), fim, nome);
  }
});

test('incidente que não chegou a ser gravado não deixa a tarefa assinar fora do release', async () => {
  const c = cenario([NO]);
  c.manifesto(NO, { assinatura: assinaturaDe(hashDoManifesto(manifestoDe(NO))) });
  const hotfix = () => c.semear(NO, { estado: 'FAST_TRACK_HOTFIX' });
  renameFalha(NO);
  try { assert.throws(hotfix, ErroDoMotor); } finally { livrar(); }
  await c.recusa(3, /o sign-off é do release/, () => c.assinarSo());

  // o que chegou ao estado aconteceu: mesmo sem a linha na trilha, a tarefa continua sendo hotfix
  trilhaFalha(NO);
  try { assert.throws(hotfix, ErroDoMotor); } finally { livrar(); }
  c.semear(NO);
  c.assinarSo();
  assert.equal(c.estado()?.estado, 'DONE');
});

test('release remontado com a mesma tag depois de parar no meio não mistura dois conteúdos', async () => {
  const c = cenario();
  renameFalha(IRMA);
  await assert.rejects(c.assinar()).finally(livrar);
  c.publicar(releaseDe([NO, IRMA], {}, { gerado_em: '2026-12-03T16:00:00.000Z' }));
  await c.recusa(3, /DEMO: já foi assinada por outro conteúdo deste release/, () => c.assinar(IRMA));
  c.publicar(releaseDe([NO, IRMA]));
  await c.assinar(IRMA);
  assert.equal(c.estado(IRMA)?.estado, 'DONE');
});

test('sem a linha da assinatura na trilha (180 dias), vale a tag do estado', async () => {
  const c = cenario();
  c.semear(NO, { estado: 'DONE', release: TAG });
  assert.equal(await c.assinar(), `release ${TAG}: ${IRMA} -> DONE`);
});

test('sem --release só o fast-track assina, e pela assinatura do próprio manifesto', async () => {
  const c = cenario();
  const hash = hashDoManifesto(manifestoDe(NO));
  c.manifesto(NO, { assinatura: assinaturaDe(hash) });
  c.semear(IRMA, { estado: 'FAST_TRACK_HOTFIX' }); // o fast-track de outra tarefa não serve
  await c.recusa(3, /o sign-off é do release/, () => c.assinarSo());

  c.semear(NO, { estado: 'FAST_TRACK_HOTFIX' });
  await c.recusa(3, /não vale em FAST_TRACK_HOTFIX/, () => c.assinarSo());
  c.semear(NO);
  const casos: [object, RegExp][] = [
    [{}, /sem assinatura/],
    [{ assinatura: assinaturaDe('f'.repeat(64)) }, /é de outro conteúdo/],
    [{ assinatura: assinaturaDe(hash), merge_sha: 'e'.repeat(40) }, /é de outro conteúdo/],
    [{ assinatura: assinaturaDe(hash), pr: 8 }, /o manifesto cita o PR 8/],
    [{ assinatura: assinaturaDe(hash), task_id: IRMA }, /o manifesto é da tarefa L-/],
  ];
  for (const [muda, motivo] of casos) {
    c.manifesto(NO, muda);
    await c.recusa(3, motivo, () => c.assinarSo());
  }
  c.manifesto(NO, { assinatura: assinaturaDe(hash) });
  c.assinarSo();
  assert.deepEqual([c.estado()?.estado, c.estado()?.release], ['DONE', undefined]);
  assert.equal(c.assinadas().at(-1)?.comando, canonico({ sha256_assinado: hash }));
});

test('hotfix liberado do disjuntor volta ao ciclo normal: não assina sozinho, assina no release (81b9)', async () => {
  const c = cenario([NO]);
  c.manifesto(NO, { assinatura: assinaturaDe(hashDoManifesto(manifestoDe(NO))) });
  for (const estado of ['FAST_TRACK_HOTFIX', 'CIRCUIT_BREAKER_TRIPPED', 'PLAN_APPROVED', 'HUMAN_SIGNOFF'] as const) c.semear(NO, { estado });
  await c.recusa(3, /o sign-off é do release/, () => c.assinarSo());
  await c.assinar();
  assert.deepEqual([c.estado()?.estado, c.estado()?.release], ['DONE', TAG]);
});

test('--manifesto: relativo à worktree, sem .., absoluto nem link, na tarefa e no release', async () => {
  const c = cenario([NO]);
  c.semear(NO, { estado: 'FAST_TRACK_HOTFIX' });
  c.semear(NO);
  const daTarefa = JSON.stringify({ ...manifestoDe(NO), assinatura: assinaturaDe(hashDoManifesto(manifestoDe(NO))) });
  const fora = dirname(c.amb.repo);
  const modos: [string, string, (manifesto: string) => unknown][] = [
    ['release', JSON.stringify(releaseDe([NO])), (manifesto) => c.assinar(NO, { manifesto })],
    ['tarefa', daTarefa, (manifesto) => c.assinarSo({ manifesto })],
  ];
  for (const [modo, texto, assinar] of modos) {
    const bom = escrever(c.amb.repo, `${modo}/m.json`, texto);
    escrever(fora, `${modo}/m.json`, texto);
    const pedidos = [
      bom, `../${modo}/m.json`, `x/../${modo}/m.json`, `${modo}\\..\\${modo}\\m.json`, `/${modo}/m.json`, `${modo}//m.json`,
      `${modo}/m.json:x`, `C:${modo}/m.json`, `${modo}/m.json.`, `${modo}/.. /${modo}/m.json`, '', '.', '..',
    ];
    for (const pedido of pedidos) await c.recusa(3, /só é lido por caminho relativo/, () => assinar(pedido), `${modo} ${pedido}`);

    symlinkSync(join(fora, modo), join(c.amb.repo, `pasta-${modo}`), 'junction');
    await c.recusa(3, /é um link;/, () => assinar(`pasta-${modo}/m.json`));
    linkSync(join(fora, modo, 'm.json'), join(c.amb.repo, `fisico-${modo}.json`));
    await c.recusa(3, /é um link físico/, () => assinar(`fisico-${modo}.json`));
    mkdirSync(join(c.amb.repo, `dir-${modo}.json`));
    await c.recusa(3, /não é um arquivo/, () => assinar(`dir-${modo}.json`));
    await c.recusa(3, /não encontrado/, () => assinar('nao/ha.json'));
  }
  symlinkSync(join(fora, 'tarefa'), join(c.amb.repo, 'evidence', 'OUTRA'), 'junction'); // o lugar de sempre também é conferido
  c.semear('OUTRA');
  escrever(c.amb.repo, 'release.json', JSON.stringify(releaseDe([NO, 'OUTRA'])));
  await c.recusa(3, /OUTRA é um link;/, () => c.assinar(NO, { manifesto: 'release.json' }));

  await c.assinar(NO, { manifesto: './release/m.json' });
  assert.equal(c.estado()?.estado, 'DONE');
  c.semear(NO);
  c.assinarSo({ manifesto: 'tarefa/m.json' });
  assert.equal(c.estado()?.estado, 'DONE');
});
