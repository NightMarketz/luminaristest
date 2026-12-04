import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executor } from '../engine/processo.ts';
import { CABECA, escrever, mundo, NO, pastaNova } from './apoio.ts';

/**
 * Achado A3 da revisão do PR #1515: `dono_libera` larga o PR da tarefa só quando ele está fechado sem merge. PR aberto
 * (entrada pelo `limite`) fica: a próxima tentativa é correção sobre ele.
 */
const envelope = (m: ReturnType<typeof mundo>, id: string, nome: string, attempt: number, campos: Record<string, unknown>) =>
  escrever(m.pasta, `${nome}/.harness/saida/${attempt}.json`, JSON.stringify({
    versao: 1, task_id: id, attempt, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x', arquivos_tocados: [],
    gates_locais: [], lacunas_registradas: [], resumo: nome, ...campos,
  }));

function passos(m: ReturnType<typeof mundo>, id: string) {
  const ok = async (evento: string, ...resto: string[]) => {
    const r = await m.rodar('transicao', id, evento, ...resto);
    assert.equal(r.codigo, 0, `${evento}: ${r.erro}`);
    return r;
  };
  const despacha = (sessao: string) => ok('despacho', '--rotina', 'maestro', '--sessao', sessao);
  const libera = () => ok('dono_libera', '--frase', 'refaz', '--sessao', 'dono');
  return { ok, despacha, libera };
}

test('depois de pr_fechado e dono_libera, a tarefa larga o PR fechado e aceita o novo', async () => {
  const m = mundo();
  const p = passos(m, NO);
  assert.equal((await m.rodar('abrir', NO, '--spec', 'docs/demo-brief.md', '--autorizacao', 'executa')).codigo, 0);
  await p.ok('spec_entregue');
  await p.ok('plano_aprovado');
  await p.despacha('s1');
  await p.ok('saida_lida', '--saida', envelope(m, NO, 'b1', 1, { pr: 7 }));
  await p.ok('ci_verde'); // revisor=false -> MERGE_QUEUE
  m.gh.state = 'CLOSED';
  await p.ok('pr_fechado', '--motivo', 'fechado sem merge');
  await p.libera();
  assert.equal(m.estado()?.estado, 'PLAN_APPROVED');
  assert.equal(m.estado()?.pr, undefined);
  assert.equal(m.estado()?.head_sha, undefined);
  await p.despacha('s2');
  m.gh.state = 'OPEN';
  await p.ok('saida_lida', '--saida', envelope(m, NO, 'b2', m.estado()?.attempt as number, { pr: 8 }));
  assert.equal(m.estado()?.pr, 8);
});

test('dono_libera com o PR ainda aberto o mantém na tarefa', async () => {
  const m = mundo();
  const p = passos(m, NO);
  m.semear({ estado: 'BUILDING', attempt: 1, rodada_revisao: 3, pr: 7, head_sha: CABECA });
  await p.ok('limite', '--motivo', 'três rodadas');
  await p.libera();
  assert.equal(m.estado()?.pr, 7);
  assert.equal(m.estado()?.head_sha, CABECA);
});

test('dono_libera sem conseguir ler o PR não grava nada', async () => {
  const m = mundo();
  m.semear({ estado: 'CIRCUIT_BREAKER_TRIPPED', attempt: 1, pr: 7, head_sha: CABECA });
  m.gh.falha = true;
  const r = await m.rodar('transicao', NO, 'dono_libera', '--frase', 'refaz', '--sessao', 'dono');
  assert.equal(r.codigo, 1, r.erro);
  assert.equal(m.estado()?.estado, 'CIRCUIT_BREAKER_TRIPPED');
  assert.equal(m.trilha().length, 0);
});

/**
 * A caixa de verdade em pastas temporárias, no passo 3c do `maestro.md`. O 3c escreve o `set` sem `--destino`, que a
 * caixa recusa: aqui ele vai junto, e nada além disso muda.
 */
function lacunaReal() {
  const pasta = pastaNova();
  const env = {
    ...process.env,
    LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
    LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
    LACUNAS_TOOLS_DIR: join(pasta, 'tools'),
    LUMINARIS_HARNESS_DIR: join(pasta, 'harness'),
  };
  const caixa = executor(process.execPath, [fileURLToPath(new URL('../../scripts/lacunas.mjs', import.meta.url))], pasta, env);
  const feito = (...args: string[]) => {
    const r = caixa(args);
    assert.equal(r.status, 0, `caixa ${args[0]}: ${r.stderr}`);
    return r.stdout;
  };
  const id = /L-\d{8}-\d{6}-[0-9a-f]{4}/.exec(feito('add', '--local', 'a.ts:1', '--classe', 'defeito', '--o-que', 'de mentira', '--evidencia', 'e',
    '--dominio', 'engenharia', '--gravidade', 'G4', '--exposicao', 'E4', '--deteccao', 'ruidoso', '--certeza', 'assumido', '--no', NO))?.[0] as string;
  const m = mundo();
  (m.amb as { caixa: unknown }).caixa = caixa;
  m.semear({ task_id: id, tipo: 'lacuna', estado: 'PLAN_APPROVED' });
  const mostra = () => JSON.parse(feito('show', id)) as { estado: string };
  return { m, id, feito, mostra, ...passos(m, id) };
}

test('caixa real: lacuna com PR fechado volta como `aberta` e é despachada de novo', async () => {
  const l = lacunaReal();
  await l.despacha('s1');
  await l.ok('saida_lida', '--saida', envelope(l.m, l.id, 'b1', 1, { pr: 7 }));
  await l.ok('ci_verde');
  l.m.gh.state = 'CLOSED';
  await l.ok('pr_fechado', '--motivo', 'fechado sem merge');
  await l.libera();
  l.feito('set', l.id, '--estado', 'aberta', '--destino', 'dono liberou');
  await l.despacha('s2');
  assert.equal(l.mostra().estado, 'em-sessao');
});

test('caixa real: lacuna com PR aberto volta como `em-pr` e é despachada em correção', async () => {
  const l = lacunaReal();
  await l.despacha('s1');
  await l.ok('saida_lida', '--saida', envelope(l.m, l.id, 'b1', 1, { pr: 7 }));
  // entra no CIRCUIT_BREAKER_TRIPPED pelo `limite`, com o PR aberto
  await l.ok('limite', '--saida', envelope(l.m, l.id, 'humano', 1, { pr: 7, codigo_declarado: 'NEEDS_HUMAN' }));
  await l.libera();
  assert.equal(l.m.estado(l.id)?.pr, 7);
  l.feito('set', l.id, '--estado', 'em-pr', '--pr', '7', '--destino', 'dono liberou');
  await l.despacha('s2');
  assert.equal(l.mostra().estado, 'em-pr');
});
