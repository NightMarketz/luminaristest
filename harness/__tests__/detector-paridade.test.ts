import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gravarEstado, listarEstados } from '../engine/armazem.ts';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { escrever, pastaNova } from './pastas.ts';

const DETECTOR = fileURLToPath(new URL('../detect/estado.mjs', import.meta.url));

function rodar(raiz: string, ...args: string[]) {
  const r = spawnSync(process.execPath, [DETECTOR, ...args], {
    encoding: 'utf8', env: { ...process.env, LUMINARIS_HARNESS_DIR: raiz },
  });
  return { codigo: r.status, saida: r.stdout.trim(), erro: r.stderr.trim() };
}

const tarefa = (muda: Partial<EstadoTarefa> = {}): EstadoTarefa => ({
  versao: 1, task_id: 'DEMO', tipo: 'no', estado: 'INTAKE', spec_id: 'docs/demo-brief.md', autorizacao: 'executa',
  attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-03T15:00:00.000Z', ...muda,
});

test('o formato lido pelo detector é o do schema que o motor grava', async () => {
  const detector = (await import(new URL('../detect/estado.mjs', import.meta.url).href)) as {
    VERSAO_LIDA: number;
    CAMPOS_DO_ESTADO: string[];
  };
  assert.deepEqual([...detector.CAMPOS_DO_ESTADO].sort(), Object.keys(EstadoTarefa.shape).sort());
  assert.equal(EstadoTarefa.shape.versao.safeParse(detector.VERSAO_LIDA).success, true);
});

test('o detector só importa módulos node:', () => {
  const origens = [...readFileSync(DETECTOR, 'utf8').matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1] as string);
  assert.ok(origens.length > 0);
  assert.deepEqual(origens.filter((o) => !o.startsWith('node:')), []);
});

test('lê o estado gravado pelo armazem.ts: MUDOU, depois SEM_MUDANCA, e de novo quando a tarefa anda', () => {
  const raiz = pastaNova();
  assert.deepEqual(rodar(raiz), { codigo: 0, saida: 'SEM_MUDANCA', erro: '' });

  gravarEstado(raiz, tarefa());
  assert.deepEqual(rodar(raiz), { codigo: 0, saida: 'MUDOU 1: DEMO=INTAKE', erro: '' });
  assert.equal(rodar(raiz).saida, 'SEM_MUDANCA');

  gravarEstado(raiz, tarefa({ estado: 'SPEC_LOCKED', atualizado_em: '2026-12-03T16:00:00.000Z' }));
  assert.equal(rodar(raiz).saida, 'MUDOU 1: DEMO=SPEC_LOCKED');
  assert.equal(rodar(raiz).saida, 'SEM_MUDANCA');
});

test('cada leitor tem a sua marca, e o detector não toca no estado', () => {
  const raiz = pastaNova();
  gravarEstado(raiz, tarefa());
  const antes = readFileSync(join(raiz, 'estado', 'DEMO.json'), 'utf8');
  assert.match(rodar(raiz).saida, /^MUDOU /);
  assert.match(rodar(raiz, '--leitor', 'openbot').saida, /^MUDOU /);
  assert.equal(rodar(raiz, '--leitor', 'openbot').saida, 'SEM_MUDANCA');
  assert.equal(readFileSync(join(raiz, 'estado', 'DEMO.json'), 'utf8'), antes);
  assert.equal(listarEstados(raiz).length, 1);
});

test('o motivo é curto: uma linha, com no máximo 5 tarefas citadas', () => {
  const raiz = pastaNova();
  for (const n of [1, 2, 3, 4, 5, 6, 7]) gravarEstado(raiz, tarefa({ task_id: `NO-${n}` }));
  assert.equal(rodar(raiz).saida, 'MUDOU 7: NO-1=INTAKE NO-2=INTAKE NO-3=INTAKE NO-4=INTAKE NO-5=INTAKE …');
});

test('erro de leitura sai 1 e não é SEM_MUDANCA', () => {
  for (const conteudo of ['{ quebrado', JSON.stringify({ ...tarefa(), versao: 2 }), '{"versao":1}']) {
    const raiz = pastaNova();
    escrever(raiz, 'estado/DEMO.json', conteudo);
    const r = rodar(raiz);
    assert.equal(r.codigo, 1, conteudo);
    assert.equal(r.saida, '', conteudo);
    assert.match(r.erro, /^ERRO /, conteudo);
  }
});

test('opção desconhecida não vira SEM_MUDANCA', () => {
  const r = rodar(pastaNova(), '--leitor', '../fora');
  assert.equal(r.codigo, 1);
  assert.equal(r.saida, '');
});
