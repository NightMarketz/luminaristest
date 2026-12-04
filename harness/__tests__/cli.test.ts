import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { arquivoDaTrava, arquivoDoEstado } from '../engine/armazem.ts';
import { acrescentar } from '../engine/auditoria.ts';
import { lerSpec } from '../engine/no.ts';
import { canonico } from '../schemas/manifesto.ts';
import { escrever, mundo, NO, nota, pastaNova, SPEC } from './apoio.ts';

type Mundo = ReturnType<typeof mundo>;
const DESPACHO = ['transicao', NO, 'despacho', '--rotina', 'maestro', '--sessao', 's1'];

const fila = (m: Mundo): string =>
  existsSync(m.amb.turno) ? readdirSync(m.amb.turno).map((a) => readFileSync(join(m.amb.turno, a), 'utf8')).join('') : '';

async function ateBuilding(m: Mundo): Promise<void> {
  for (const argv of [
    ['abrir', NO, '--spec', SPEC, '--autorizacao', 'executa'],
    ['transicao', NO, 'spec_entregue'],
    ['transicao', NO, 'plano_aprovado'],
    DESPACHO,
  ]) {
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 0, `${argv.join(' ')}: ${r.erro}`);
  }
}

test('saída 0: abre, trava o BRIEF, aprova o plano, despacha; estado e listar leem', async () => {
  const m = mundo();
  await ateBuilding(m);
  assert.equal(m.estado()?.estado, 'BUILDING');
  assert.equal(m.estado()?.attempt, 1);
  assert.equal(m.estado()?.spec_hash, lerSpec(m.repo, SPEC)?.hash);
  const lido = await m.rodar('estado', NO);
  assert.equal(JSON.parse(lido.saida).estado, 'BUILDING');
  assert.equal((await m.rodar('listar', '--estado', 'BUILDING')).saida, `${NO} BUILDING tentativa=1 pr=-`);
  assert.equal((await m.rodar('listar', '--estado', 'DONE')).saida, '');
  assert.deepEqual(m.trilha().map((l) => [l.tipo, l.de, l.para]), [
    ['acao', undefined, 'INTAKE'], ['transicao', 'INTAKE', 'SPEC_LOCKED'],
    ['transicao', 'SPEC_LOCKED', 'PLAN_APPROVED'], ['transicao', 'PLAN_APPROVED', 'BUILDING'],
  ]);
});

test('saída 1: estado ilegível, gh fora do ar e tarefa travada por outra execução', async () => {
  const m = mundo();
  m.semear({ estado: 'MERGE_QUEUE', pr: 7 });
  m.gh.falha = true;
  const semGh = await m.rodar('transicao', NO, 'merge_observado');
  assert.equal(semGh.codigo, 1);
  assert.match(semGh.erro, /^RECUSA gh pr view 7 saiu com 1: gh fora do ar$/);
  writeFileSync(arquivoDaTrava(m.amb.raiz, NO), JSON.stringify({ pid: process.pid, desde: Date.now() }));
  const travada = await m.rodar('transicao', NO, 'merge_observado');
  assert.equal(travada.codigo, 1);
  assert.match(travada.erro, /travada por outra execução/);
  assert.equal(m.estado()?.estado, 'MERGE_QUEUE');
  writeFileSync(arquivoDoEstado(m.amb.raiz, NO), '{');
  assert.equal((await m.rodar('estado', NO)).codigo, 1);
  assert.equal(m.trilha().length, 0);
});

test('saída 2: uso errado imprime uma linha só, com o uso', async () => {
  const m = mundo();
  m.semear({});
  const casos = [
    [], ['voar'], ['estado'], ['estado', 'NADA'], ['abrir', NO, '--spec', SPEC], ['abrir', 'x/../y', '--spec', SPEC, '--autorizacao', 'a'],
    ['transicao', NO], ['transicao', NO, 'voar'], ['transicao', 'NADA', 'spec_entregue'],
    ['transicao', NO, 'spec_entregue', '--frase', 'ignorada'], ['transicao', NO, 'despacho', '--rotina', 'maestro'],
    ['transicao', NO, 'dono_cancela', '--frase', '  ', '--sessao', 's'], ['transicao', NO, 'ci_verde', '--pr', 'sete'],
    ['transicao', NO, 'spec_entregue', '--pr'], ['listar', '--estado', 'VOANDO'], ['validar', 'x', '--schema', 'nada'],
  ];
  for (const argv of casos) {
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 2, `${argv.join(' ')}: ${r.erro}`);
    assert.match(r.erro, /^RECUSA .+ — uso: tsx harness\/cli\.ts .+$/, argv.join(' '));
    assert.ok(!r.erro.includes('\n'));
  }
  assert.equal(m.trilha().length, 0);
});

test('saída 3: guarda recusa e nada é gravado', async () => {
  const m = mundo();
  m.semear({});
  const recusa = async (esperado: RegExp, ...argv: string[]) => {
    const antes = m.estado();
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 3, `${argv.join(' ')}: ${r.erro}`);
    assert.match(r.erro, esperado);
    assert.match(r.erro, /^RECUSA /);
    assert.deepEqual(m.estado(), antes);
  };
  await recusa(/evento despacho não vale em INTAKE/, ...DESPACHO);
  await recusa(/já existe com outro BRIEF/, 'abrir', NO, '--spec', 'docs/outro.md', '--autorizacao', 'a');
  await recusa(/sanitizador/, 'transicao', NO, 'incidente_critico');
  m.semear({ spec_id: 'docs/nao-ha.md' });
  await recusa(/BRIEF não encontrado/, 'transicao', NO, 'spec_entregue');
  m.semear({ estado: 'SPEC_LOCKED', spec_hash: '0'.repeat(64) });
  await recusa(/spec_hash diferente/, 'transicao', NO, 'plano_aprovado');
  await recusa(/mudou depois de travado/, 'transicao', NO, 'spec_entregue');
  escrever(m.repo, SPEC, '# BRIEF\n\n## Forks — RATIFICAÇÃO PENDENTE\n');
  m.semear({ estado: 'SPEC_LOCKED', spec_hash: lerSpec(m.repo, SPEC)?.hash });
  await recusa(/ratificação pendente/, 'transicao', NO, 'plano_aprovado');
  escrever(m.repo, SPEC, '# BRIEF\n\n## Forks — ~~RATIFICAÇÃO PENDENTE~~ ratificados\n');
  escrever(m.repo, `docs/plano/nos/${NO}.md`, nota(NO, []));
  m.semear({ estado: 'SPEC_LOCKED', spec_hash: lerSpec(m.repo, SPEC)?.hash });
  await recusa(/sem write_set/, 'transicao', NO, 'plano_aprovado');
  assert.equal(m.trilha().length, 0);
});

test('saída 4: teto de tentativas e teto de sessões no dia', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', attempt: 3, pr: 7 });
  const r = await m.rodar('transicao', NO, 'ci_vermelho');
  assert.equal(r.codigo, 4);
  assert.match(r.erro, /^RECUSA tentativa 4 passa do teto de 3$/);
  assert.equal(m.estado()?.estado, 'STATIC_GATES');
  assert.equal(m.trilha().length, 0);

  m.semear({ estado: 'PLAN_APPROVED' });
  for (let i = 0; i < 8; i++) {
    acrescentar(m.amb.raiz, {
      versao: 1, ts: m.relogio.agora.toISOString(), ator: 'motor', tipo: 'transicao', task_id: 'OUTRO', evento: 'despacho',
      comando: canonico({ rotina: 'maestro', sessao: `s${i}` }),
    });
  }
  const cheio = await m.rodar(...DESPACHO);
  assert.equal(cheio.codigo, 4);
  assert.match(cheio.erro, /teto de 8 sessões no dia/);
  assert.equal((await m.rodar('transicao', NO, 'despacho', '--rotina', 'linha', '--sessao', 's1')).codigo, 0);
});

test('idempotência: o mesmo evento no mesmo destino sai 0 sem linha nova na trilha', async () => {
  const m = mundo();
  const repetir = async (...argv: string[]) => {
    const antes = { estado: m.estado(), linhas: m.trilha().length };
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 0, `${argv.join(' ')}: ${r.erro}`);
    assert.match(r.saida, /^repetido:/);
    assert.deepEqual({ estado: m.estado(), linhas: m.trilha().length }, antes);
  };
  await m.rodar('abrir', NO, '--spec', SPEC, '--autorizacao', 'executa');
  await repetir('abrir', NO, '--spec', SPEC, '--autorizacao', 'executa');
  await m.rodar('transicao', NO, 'spec_entregue');
  await repetir('transicao', NO, 'spec_entregue');
  await m.rodar('transicao', NO, 'plano_aprovado');
  await repetir('transicao', NO, 'plano_aprovado');
  await m.rodar(...DESPACHO);
  await repetir(...DESPACHO);

  const outra = await m.rodar('transicao', NO, 'despacho', '--rotina', 'maestro', '--sessao', 's2');
  assert.equal(outra.codigo, 0, outra.erro);
  assert.equal(m.estado()?.attempt, 1);
  assert.deepEqual(m.trilha().at(-1)?.tipo, 'acao');
  await repetir('transicao', NO, 'despacho', '--rotina', 'maestro', '--sessao', 's2');
});

test('ci, revisão obrigatória, merge observado e PR fechado: o motor mede pelo gh e só lê', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', pr: 7, attempt: 1 });
  m.gh.checks = ['pass', 'pending'];
  assert.match((await m.rodar('transicao', NO, 'ci_verde')).erro, /CI do PR não está verde/);
  m.gh.checks = ['pass'];
  assert.match((await m.rodar('transicao', NO, 'ci_verde', '--pr', '8')).erro, /é do PR 7/);
  m.classe.revisor = true;
  assert.equal((await m.rodar('transicao', NO, 'ci_verde')).codigo, 0);
  assert.equal(m.estado()?.estado, 'RED_TEAM');
  assert.equal(m.estado()?.head_sha, m.gh.head);

  m.classe.revisor = false;
  m.semear({ estado: 'STATIC_GATES', pr: 7, attempt: 1 });
  await m.rodar('transicao', NO, 'ci_verde');
  assert.equal(m.estado()?.estado, 'MERGE_QUEUE');
  assert.match((await m.rodar('transicao', NO, 'merge_observado')).erro, /não está MERGED/);
  m.gh.state = 'MERGED';
  assert.equal((await m.rodar('transicao', NO, 'merge_observado')).codigo, 0);
  assert.equal(m.estado()?.estado, 'E2E_LOCAL');

  m.semear({ estado: 'MERGE_QUEUE', pr: 7 });
  m.gh.state = 'CLOSED';
  assert.equal((await m.rodar('transicao', NO, 'pr_fechado', '--motivo', 'o dono fechou')).codigo, 0);
  assert.equal(m.estado()?.estado, 'CIRCUIT_BREAKER_TRIPPED');
  assert.ok(m.gh.chamadas.every((a) => a[0] === 'pr' && ['view', 'checks', 'diff'].includes(a[1] ?? '')));
});

test('parar a tarefa deixa um item na fila do dono, sem duplicar; liberar e cancelar citam o dono', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', attempt: 3, pr: 7 });
  assert.equal((await m.rodar('transicao', NO, 'limite', '--motivo', 'teto de tentativas')).codigo, 0);
  assert.equal(m.estado()?.estado, 'CIRCUIT_BREAKER_TRIPPED');
  assert.match(fila(m), /^## outro · DEMO · aberto por harness em \d\d:\d\d · grau verificado$/m);
  assert.match(fila(m), /teto de tentativas/);

  assert.equal((await m.rodar('transicao', NO, 'dono_libera', '--frase', 'pode seguir', '--sessao', 'cfg')).codigo, 0);
  assert.deepEqual([m.estado()?.estado, m.estado()?.attempt], ['PLAN_APPROVED', 0]);
  const linha = m.trilha().at(-1);
  assert.equal(linha?.ator, 'dono');
  assert.equal(linha?.comando, canonico({ frase: 'pode seguir', sessao: 'cfg' }));

  m.semear({ estado: 'STATIC_GATES', attempt: 3, pr: 7 });
  await m.rodar('transicao', NO, 'limite', '--motivo', 'de novo');
  assert.equal(fila(m).match(/^## outro · DEMO · /gm)?.length, 1);
  assert.match(fila(m), /de novo/);

  const longa = await m.rodar('transicao', NO, 'dono_cancela', '--frase', 'x'.repeat(600), '--sessao', 'cfg');
  assert.equal(longa.codigo, 3);
  assert.equal((await m.rodar('transicao', NO, 'dono_cancela', '--frase', 'cancela', '--sessao', 'cfg')).codigo, 0);
  assert.equal(m.estado()?.estado, 'CANCELLED');
});

test('pacote_pronto exige o manifesto desta tarefa e põe a assinatura na fila do dono', async () => {
  const m = mundo();
  const spec_hash = lerSpec(m.repo, SPEC)?.hash as string;
  m.semear({ estado: 'EVIDENCE_READY', pr: 7, spec_hash });
  assert.match((await m.rodar('transicao', NO, 'pacote_pronto')).erro, /manifesto não encontrado/);
  const manifesto = {
    versao: 1, task_id: NO, spec_id: SPEC, spec_hash, pr: 7, merge_sha: 'c'.repeat(40), arquivos: [],
    gerado_em: '2026-12-03T15:00:00.000Z',
  };
  escrever(m.repo, `evidence/${NO}/manifest.json`, JSON.stringify({ ...manifesto, pr: 8 }));
  assert.match((await m.rodar('transicao', NO, 'pacote_pronto')).erro, /cita o PR 8/);
  escrever(m.repo, `evidence/${NO}/manifest.json`, JSON.stringify(manifesto));
  const r = await m.rodar('transicao', NO, 'pacote_pronto');
  assert.equal(r.codigo, 0, r.erro);
  assert.equal(m.estado()?.estado, 'HUMAN_SIGNOFF');
  assert.match(fila(m), /^## gate-humano · DEMO · /m);
});

test('validar: 0 no contrato, 3 fora dele', async () => {
  const m = mundo();
  escrever(m.repo, 'limites.json', readFileSync(new URL('../limits.json', import.meta.url), 'utf8'));
  assert.equal((await m.rodar('validar', 'limites.json', '--schema', 'limites')).codigo, 0);
  escrever(m.repo, 'ruim.json', '{"versao":1}');
  const r = await m.rodar('validar', 'ruim.json', '--schema', 'limites');
  assert.equal(r.codigo, 3);
  assert.match(r.erro, /fora do esquema limites/);
  escrever(m.repo, 'torto.json', '{');
  assert.equal((await m.rodar('validar', 'torto.json', '--schema', 'limites')).codigo, 3);
  // arquivo que não há e arquivo que não se lê (uma pasta no lugar dele): a tabela do BRIEF §4.2 só prevê 0 ou 3
  escrever(m.repo, 'pasta.json/dentro', '');
  for (const arquivo of ['nao-ha.json', 'pasta.json']) {
    const falho = await m.rodar('validar', arquivo, '--schema', 'limites');
    assert.equal(falho.codigo, 3, `${arquivo}: ${falho.erro}`);
    assert.match(falho.erro, /^RECUSA não li /);
  }
});

test('o processo de verdade sai com o código e a linha de recusa', () => {
  const harness = fileURLToPath(new URL('..', import.meta.url));
  const rodar = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', join(harness, 'cli.ts'), ...args], {
    cwd: harness, encoding: 'utf8', env: { ...process.env, LUMINARIS_HARNESS_DIR: pastaNova() },
  });
  const nada = rodar('estado', NO);
  assert.equal(nada.status, 2, nada.stderr);
  assert.match(nada.stderr, /^RECUSA tarefa DEMO não existe — uso: [^\n]+\n$/);
  const lista = rodar('listar');
  assert.deepEqual([lista.status, lista.stdout, lista.stderr], [0, '', '']);
});
