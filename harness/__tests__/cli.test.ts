// BRIEF HARNESS §4.2, Fase B item 5: um teste por código de saída e o de idempotência, pela linha de comando.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { arquivoDaTrava, arquivoDoEstado, gravarEstado } from '../engine/armazem.ts';
import { linhaDaTrilha } from '../engine/registro.ts';
import { SPEC } from './ambiente-falso.ts';
import { mundo, NO } from './apoio.ts';
import { escrever, pastaNova } from './pastas.ts';

type Mundo = ReturnType<typeof mundo>;
const ABRIR = ['abrir', NO, '--spec', SPEC, '--autorizacao', 'executa'];
const DESPACHO = ['transicao', NO, 'despacho', '--rotina', 'maestro', '--sessao', 's1'];
const ATE_BUILDING = [ABRIR, ['transicao', NO, 'spec_entregue'], ['transicao', NO, 'plano_aprovado'], DESPACHO];
const harness = fileURLToPath(new URL('..', import.meta.url));

async function passa(m: Mundo, ...argv: string[]): Promise<string> {
  const r = await m.rodar(...argv);
  assert.deepEqual([r.codigo, r.erro], [0, ''], argv.join(' '));
  return r.saida;
}

/** Recusa com o código e o motivo certos, uma linha só no stderr, nada no stdout e nada gravado. */
async function recusa(m: Mundo, codigo: number, motivo: RegExp, ...argv: string[]): Promise<void> {
  const antes = m.gravado();
  const r = await m.rodar(...argv);
  assert.deepEqual([r.codigo, r.saida], [codigo, ''], `${argv.join(' ')}: ${r.erro}`);
  assert.match(r.erro, motivo, argv.join(' '));
  assert.match(r.erro, codigo === 2 ? /^RECUSA .+ — uso: tsx harness\/cli\.ts .+$/ : /^RECUSA .+$/, argv.join(' '));
  assert.deepEqual(m.gravado(), antes, argv.join(' '));
}

test('saída 0: abre, trava o BRIEF, aprova o plano e despacha; estado, listar e envelope só leem', async () => {
  const m = mundo();
  for (const argv of ATE_BUILDING) await passa(m, ...argv);
  const antes = m.gravado();
  const lido = JSON.parse(await passa(m, 'estado', NO));
  assert.deepEqual([lido.estado, lido.attempt, lido.spec_id, lido.autorizacao], ['BUILDING', 1, SPEC, 'executa']);
  assert.equal(await passa(m, 'listar'), `${NO} BUILDING tentativa=1 pr=-`);
  assert.equal(await passa(m, 'listar', '--estado', 'BUILDING'), `${NO} BUILDING tentativa=1 pr=-`);
  assert.equal(await passa(m, 'listar', '--estado', 'DONE'), '');
  escrever(m.amb.repo, '.claude/agents/implementador.md', '---\nmodel: opus\n---\n');
  const envelope = JSON.parse(await passa(m, 'envelope', NO));
  assert.deepEqual([envelope.task_id, envelope.attempt, envelope.autorizacao], [NO, 1, 'executa']);
  assert.deepEqual(m.gravado(), antes);
  assert.deepEqual(m.trilha().map((l) => [l.tipo, l.de, l.para]), [
    ['acao', undefined, 'INTAKE'], ['transicao', 'INTAKE', 'SPEC_LOCKED'],
    ['transicao', 'SPEC_LOCKED', 'PLAN_APPROVED'], ['transicao', 'PLAN_APPROVED', 'BUILDING'],
  ]);
});

test('saída 1: gh fora do ar, tarefa travada por outra execução, estado ilegível e erro que não é do motor', async () => {
  const m = mundo();
  m.semear({ estado: 'MERGE_QUEUE', pr: 7 });
  m.gh.falha = true;
  await recusa(m, 1, /^RECUSA gh pr view 7 saiu com 1: gh fora do ar$/, 'transicao', NO, 'merge_observado');
  writeFileSync(arquivoDaTrava(m.amb.raiz, NO), JSON.stringify({ pid: process.pid, desde: Date.now() }));
  await recusa(m, 1, /travada por outra execução/, 'transicao', NO, 'merge_observado');
  await recusa(m, 1, /travada por outra execução/, ...ABRIR);

  m.amb.agora = () => { throw new Error('relógio\n  parado'); };
  await recusa(m, 1, /^RECUSA infra: relógio parado$/, 'abrir', 'OUTRA', '--spec', SPEC, '--autorizacao', 'a');

  writeFileSync(arquivoDoEstado(m.amb.raiz, NO), '{');
  for (const argv of [['estado', NO], ['listar']]) {
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 1);
    assert.match(r.erro, /^RECUSA JSON ilegível em /);
  }
});

test('saída 2: uso errado diz o uso, numa linha só', async () => {
  const m = mundo();
  m.semear();
  const casos: [RegExp, ...string[]][] = [
    [/comando desconhecido \(nenhum\)/], [/comando desconhecido voar/, 'voar'], [/comando desconhecido constructor/, 'constructor'],
    [/esperava 1 argumento\(s\), vieram 0/, 'estado'], [/tarefa NADA não existe/, 'estado', 'NADA'],
    [/tarefa NADA não existe/, 'envelope', 'NADA'], [/opção desconhecida --gravar/, 'envelope', NO, '--gravar'],
    [/falta --autorizacao/, 'abrir', NO, '--spec', SPEC], [/falta --autorizacao/, 'abrir', NO, '--spec', SPEC, '--autorizacao', ' '],
    [/falta --spec/, 'abrir', NO, '--autorizacao', 'a'], [/task_id inválido/, 'abrir', 'x/../y', '--spec', SPEC, '--autorizacao', 'a'],
    [/opção repetida --spec/, 'abrir', NO, '--spec', SPEC, '--spec', SPEC],
    [/esperava 2 argumento\(s\), vieram 1/, 'transicao', NO], [/tarefa NADA não existe/, 'transicao', 'NADA', 'spec_entregue'],
    [/evento desconhecido voar \(os aceitos: spec_entregue, .+dono_cancela\)/, 'transicao', NO, 'voar'],
    [/não lê --frase/, 'transicao', NO, 'spec_entregue', '--frase', 'ignorada'],
    [/exige --sessao/, 'transicao', NO, 'despacho', '--rotina', 'maestro'], [/falta o valor de --pr/, 'transicao', NO, 'ci_verde', '--pr'],
    [/--pr pede um número/, 'transicao', NO, 'ci_verde', '--pr', 'sete'], [/estado desconhecido VOANDO/, 'listar', '--estado', 'VOANDO'],
    [/falta --schema/, 'validar', 'x'], [/esquema desconhecido nada/, 'validar', 'x', '--schema', 'nada'],
    [/esquema desconhecido constructor/, 'validar', 'x', '--schema', 'constructor'],
  ];
  for (const [motivo, ...argv] of casos) await recusa(m, 2, motivo, ...argv);
});

test('saída 3: a guarda recusa e nada é gravado', async () => {
  const m = mundo();
  const abrir = (spec: string) => ['abrir', NO, '--spec', spec, '--autorizacao', 'a'];
  for (const fora of ['../fora.md', 'C:\\fora.md', '/fora.md']) await recusa(m, 3, /o BRIEF só é lido por caminho relativo/, ...abrir(fora));
  await recusa(m, 3, /caminho do BRIEF longo demais/, ...abrir(`docs/${'x'.repeat(500)}.md`));
  m.semear();
  await recusa(m, 3, /já existe com outro BRIEF \(docs\/demo-brief\.md\)/, ...abrir('docs/outro.md'));
  await recusa(m, 3, /evento despacho não vale em INTAKE/, ...DESPACHO);
  await recusa(m, 3, /não é despachável em INTAKE/, 'envelope', NO);
});

test('saída 4: teto de tentativas e teto de sessões no dia', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', attempt: 3, pr: 7 });
  await recusa(m, 4, /^RECUSA tentativa 4 passa do teto de 3$/, 'transicao', NO, 'ci_vermelho');
  m.semear({ estado: 'PLAN_APPROVED', attempt: 0 });
  m.caixa.sessoesHoje = 8;
  await recusa(m, 4, /teto de 8 sessões/, ...DESPACHO);
});

test('idempotência: repetir cada passo sai 0, diz "repetido" e não grava nada', async () => {
  const m = mundo();
  for (const argv of ATE_BUILDING) {
    await passa(m, ...argv);
    const antes = m.gravado();
    assert.match(await passa(m, ...argv), /^repetido: DEMO já está em /);
    assert.deepEqual(m.gravado(), antes);
  }
  // o mesmo BRIEF, escrito como o Windows ou o autocompletar escrevem
  for (const spec of [SPEC.replaceAll('/', '\\'), `./${SPEC}`]) {
    assert.match(await passa(m, 'abrir', NO, '--spec', spec, '--autorizacao', 'executa'), /^repetido/);
  }
});

test('abertura interrompida antes da trilha: repetir põe a linha na trilha, uma vez', async () => {
  const m = mundo();
  m.semear();
  const { amb } = m;
  const tarefa = { ...m.estado(), task_id: 'OUTRA' };
  const linha_pendente = linhaDaTrilha({ amb, tarefa, evento: 'spec_entregue', opcoes: {} }, 'acao', 'INTAKE');
  gravarEstado(amb.raiz, { ...tarefa, linha_pendente });
  for (let vez = 0; vez < 2; vez++) {
    assert.match(await passa(m, 'abrir', 'OUTRA', '--spec', SPEC, '--autorizacao', 'executa'), /^repetido/);
    assert.equal(m.trilha().filter((l) => l.task_id === 'OUTRA').length, 1);
    assert.equal(m.estado('OUTRA').linha_pendente, undefined);
  }
});

test('abrir guarda a autorização sem dado pessoal; tarefa de lacuna nasce como lacuna', async () => {
  const m = mundo();
  await passa(m, 'abrir', 'L-20261203-120000-abcd', '--spec', SPEC, '--autorizacao', 'ok de dono@empresa.com.br');
  const aberta = m.estado('L-20261203-120000-abcd');
  assert.equal(aberta.tipo, 'lacuna');
  assert.doesNotMatch(aberta.autorizacao, /dono@empresa/);
});

test('validar: 0 no contrato, inclusive com BOM; 3 fora dele, sem ler ou sem ser JSON', async () => {
  const m = mundo();
  const limites = readFileSync(join(harness, 'limits.json'), 'utf8');
  for (const bom of ['', '\uFEFF']) {
    escrever(m.amb.repo, 'limites.json', bom + limites);
    assert.equal(await passa(m, 'validar', 'limites.json', '--schema', 'limites'), 'ok: limites');
  }
  escrever(m.amb.repo, 'ruim.json', '{"versao":1}');
  escrever(m.amb.repo, 'torto.json', '{');
  escrever(m.amb.repo, 'pasta.json/dentro', '');
  for (const [arquivo, motivo] of [
    ['ruim.json', /fora do esquema limites: posse_h: /], ['torto.json', /torto\.json não é JSON/],
    ['nao-ha.json', /^RECUSA não li /], ['pasta.json', /^RECUSA não li /],
  ] as const) await recusa(m, 3, motivo, 'validar', arquivo, '--schema', 'limites');
});

test('o processo de verdade sai com o código, e a recusa vai ao stderr', () => {
  const raiz = pastaNova();
  const rodar = (cwd: string, ...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), join(harness, 'cli.ts'), ...args], {
      cwd, encoding: 'utf8', env: { ...process.env, LUMINARIS_HARNESS_DIR: raiz },
    });
    return [r.status, r.stdout, r.stderr] as const;
  };
  const [codigo, saida, erro] = rodar(harness, 'estado', NO);
  assert.deepEqual([codigo, saida], [2, '']);
  assert.match(erro, /^RECUSA tarefa DEMO não existe — uso: tsx harness\/cli\.ts estado <task_id>\n$/);
  assert.deepEqual(rodar(harness, ...ABRIR), [0, `${NO}: aberta em INTAKE\n`, '']);
  assert.deepEqual(rodar(harness, 'listar'), [0, `${NO} INTAKE tentativa=0 pr=-\n`, '']);
  const foraDoGit = rodar(raiz, 'listar');
  assert.equal(foraDoGit[0], 1);
  assert.match(foraDoGit[2], /^RECUSA fora de um repositório git: .+\n$/);
});
