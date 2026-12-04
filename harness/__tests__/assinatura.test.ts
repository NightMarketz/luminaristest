import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acrescentar } from '../engine/auditoria.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { hashDoManifestoDeRelease } from '../schemas/manifesto-release.ts';
import { canonico, hashDoManifesto } from '../schemas/manifesto.ts';
import { escrever, mundo, NO, SPEC } from './apoio.ts';

const IRMA = 'L-20261203-000000-aaaa';
const TAG = 'release-20261203-1500';
const spec_hash = 'd'.repeat(64);
const AGORA = '2026-12-03T15:00:00.000Z';

const manifestoDe = (id: string) => ({
  versao: 1, task_id: id, spec_id: SPEC, spec_hash, pr: 7, merge_sha: 'c'.repeat(40), arquivos: [], gerado_em: AGORA,
});
const assinaturaDe = (hash: string) => ({ quem: 'dono', quando: AGORA, sha256_manifesto: hash, frase: 'assino' });

function releaseDe(ids: readonly string[], muda: Record<string, unknown> = {}) {
  const corpo = {
    versao: 1, release: TAG, gerado_em: AGORA,
    tarefas: ids.map((id) => ({ task_id: id, sha256_manifesto: hashDoManifesto(manifestoDe(id)) })),
  };
  return { ...corpo, assinatura: assinaturaDe(hashDoManifestoDeRelease(corpo)), ...muda };
}

function pacote(ids: readonly string[] = [NO, IRMA]) {
  const m = mundo();
  const semear = (id: string, muda: Partial<EstadoTarefa> = {}) => m.semear({
    task_id: id, tipo: id === NO ? 'no' : 'lacuna', estado: 'HUMAN_SIGNOFF', pr: 7, spec_hash, ...muda,
  });
  for (const id of ids) {
    semear(id);
    escrever(m.repo, `evidence/${id}/manifest.json`, JSON.stringify(manifestoDe(id)));
  }
  const publicar = (release: object) => escrever(m.repo, `evidence/${TAG}/release.json`, JSON.stringify(release));
  publicar(releaseDe(ids));
  const assinar = (id = NO, ...mais: string[]) => m.rodar('transicao', id, 'assinado', '--release', TAG, ...mais);
  return { ...m, semear, publicar, assinar };
}

test('assinado --release move todas as tarefas do pacote para DONE, uma linha de trilha cada', async () => {
  const m = pacote();
  const r = await m.assinar();
  assert.equal(r.codigo, 0, r.erro);
  for (const id of [NO, IRMA]) assert.deepEqual([m.estado(id)?.estado, m.estado(id)?.release], ['DONE', TAG]);
  const linhas = m.trilha();
  assert.deepEqual(linhas.map((l) => [l.task_id, l.evento, l.de, l.para, l.ator]), [
    [NO, 'assinado', 'HUMAN_SIGNOFF', 'DONE', 'dono'],
    [IRMA, 'assinado', 'HUMAN_SIGNOFF', 'DONE', 'dono'],
  ]);
  const assinado = hashDoManifestoDeRelease(releaseDe([NO, IRMA]));
  assert.ok(linhas.every((l) => l.comando === canonico({ release: TAG, sha256_assinado: assinado })), linhas[0]?.comando);
  assert.deepEqual(m.caixa.chamadas, [], '§5: assinado não chama a caixa');

  const de_novo = await m.assinar(IRMA);
  assert.equal(de_novo.codigo, 0, de_novo.erro);
  assert.match(de_novo.saida, /^repetido/);
  assert.equal(m.trilha().length, 2);
});

test('gravar release e assinatura no manifesto da tarefa não muda o hash listado no release', async () => {
  const m = pacote([NO]);
  const base = manifestoDe(NO);
  escrever(m.repo, `evidence/${NO}/manifest.json`,
    JSON.stringify({ ...base, release: TAG, assinatura: assinaturaDe(hashDoManifesto(base)) }));
  const r = await m.assinar();
  assert.equal(r.codigo, 0, r.erro);
});

test('uma tarefa que não confere recusa o pacote inteiro', async () => {
  const casos: [string, (m: ReturnType<typeof pacote>) => void, RegExp][] = [
    ['fora de HUMAN_SIGNOFF', (m) => m.semear(IRMA, { estado: 'EVIDENCE_READY' }), /assinado não vale em EVIDENCE_READY/],
    ['DONE por outro release', (m) => m.semear(IRMA, { estado: 'DONE', release: 'release-20261101-0000' }), /não vale em DONE/],
    ['manifesto mudado', (m) => void escrever(m.repo, `evidence/${IRMA}/manifest.json`,
      JSON.stringify({ ...manifestoDe(IRMA), merge_sha: 'e'.repeat(40) })), /mudou depois de o release ser montado/],
    ['manifesto de outro release', (m) => void escrever(m.repo, `evidence/${IRMA}/manifest.json`,
      JSON.stringify({ ...manifestoDe(IRMA), release: 'release-20261101-0000' })), /o manifesto é do release-20261101-0000/],
    ['sem assinatura', (m) => void m.publicar(releaseDe([NO, IRMA], { assinatura: undefined })), /sem assinatura/],
    ['lista trocada depois da assinatura', (m) => void m.publicar({
      ...releaseDe([NO, IRMA]), assinatura: releaseDe([NO]).assinatura,
    }), /é de outro conteúdo/],
    ['arquivo de outro release', (m) => void m.publicar(releaseDe([NO, IRMA], { release: 'release-20261101-0000' })), /é do release/],
  ];
  for (const [nome, estragar, motivo] of casos) {
    const m = pacote();
    estragar(m);
    const r = await m.assinar();
    assert.equal(r.codigo, 3, `${nome}: ${r.erro}`);
    assert.match(r.erro, motivo, nome);
    assert.equal(m.estado(NO)?.estado, 'HUMAN_SIGNOFF', nome);
    assert.equal(m.trilha().length, 0, nome);
  }
});

test('tarefa fora da lista recusa, e tag fora do formato é uso errado', async () => {
  const m = pacote();
  m.publicar(releaseDe([IRMA]));
  assert.match((await m.assinar()).erro, /DEMO não está no release/);
  assert.equal((await m.rodar('transicao', NO, 'assinado', '--release', '../fora')).codigo, 2);
  assert.equal(m.trilha().length, 0);
});

test('gravação que parou no meio: repetir na tarefa já assinada termina as que faltam', async () => {
  const m = pacote();
  m.semear(NO, { estado: 'DONE', release: TAG });
  const r = await m.assinar();
  assert.equal(r.codigo, 0, r.erro);
  assert.equal(m.estado(IRMA)?.estado, 'DONE');
  assert.deepEqual(m.trilha().map((l) => l.task_id), [IRMA]);
});

test('--manifesto com --release aponta o manifesto do release', async () => {
  const m = pacote([NO]);
  m.publicar(releaseDe([NO], { assinatura: undefined }));
  escrever(m.repo, 'outro/pacote.json', JSON.stringify(releaseDe([NO])));
  const r = await m.assinar(NO, '--manifesto', 'outro/pacote.json');
  assert.equal(r.codigo, 0, r.erro);
});

test('sem --release só o fast-track assina, e pela assinatura do próprio manifesto', async () => {
  const m = pacote([NO]);
  const semTag = () => m.rodar('transicao', NO, 'assinado');
  const base = manifestoDe(NO);
  const publicarTarefa = (extra: object) => escrever(m.repo, `evidence/${NO}/manifest.json`, JSON.stringify({ ...base, ...extra }));
  publicarTarefa({ assinatura: assinaturaDe(hashDoManifesto(base)) });
  assert.match((await semTag()).erro, /o sign-off é do release/);

  acrescentar(m.amb.raiz, { versao: 1, ts: AGORA, ator: 'motor', tipo: 'transicao', task_id: NO, de: 'INTAKE',
    para: 'FAST_TRACK_HOTFIX', evento: 'incidente_critico' });
  publicarTarefa({});
  assert.match((await semTag()).erro, /sem assinatura/);
  publicarTarefa({ assinatura: assinaturaDe('f'.repeat(64)) });
  assert.match((await semTag()).erro, /é de outro conteúdo/);
  publicarTarefa({ assinatura: assinaturaDe(hashDoManifesto(base)) });
  const r = await semTag();
  assert.equal(r.codigo, 0, r.erro);
  assert.equal(m.estado()?.estado, 'DONE');
  assert.equal(m.trilha().at(-1)?.comando, canonico({ sha256_assinado: hashDoManifesto(base) }));
});
