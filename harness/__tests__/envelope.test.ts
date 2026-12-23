import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { montarEnvelope, SEM_ORCAMENTO } from '../engine/envelope.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { lerSpec } from '../engine/no.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { ambienteFalso, BASE, ok, SPEC, tarefa } from './ambiente-falso.ts';
import { escrever } from './pastas.ts';

const SEGREDO = (JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')) as { segredo: string[] }).segredo;
const PAPEL = '.claude/agents/implementador.md';
const ID = 'L-20261203-000000-0001';

function preparado() {
  const amb = ambienteFalso({ git: () => ok(`${BASE}\n`), caixa: () => ok('{"no":"DEMO"}') });
  escrever(amb.repo, 'docs/plano/nos/DEMO.md', '---\nid: "DEMO"\nwrite_set: ["harness/**", "docs/a.md"]\n---\n# DEMO\n');
  escrever(amb.repo, SPEC, '# BRIEF\n');
  escrever(amb.repo, PAPEL, '---\nname: implementador\nmodel: sonnet\n---\nmodel: outro\n');
  const montar = (muda: Partial<EstadoTarefa> = {}) =>
    montarEnvelope(amb, tarefa({ spec_hash: lerSpec(amb.repo, SPEC)?.hash, ...muda }));
  const recusa = (codigo: number, texto: RegExp, muda: Partial<EstadoTarefa> = {}) => assert.rejects(montar(muda), (e) =>
    e instanceof ErroDoMotor && e.codigo === codigo && texto.test(e.message), String(texto));
  return { amb, montar, recusa };
}

test('o envelope sai do estado, do nó e do papel; nada é digitado', async () => {
  const m = preparado();
  assert.deepEqual(await m.montar(), {
    versao: 1, task_id: 'DEMO', no_id: 'DEMO', spec_id: SPEC, spec_hash: lerSpec(m.amb.repo, SPEC)?.hash, role: 'implementador',
    model: 'sonnet', attempt: 1, max_attempts: 3, base_sha: BASE, allowed_paths: ['harness/**', 'docs/a.md'],
    forbidden_paths: SEGREDO, token_budget: SEM_ORCAMENTO, regras_jit: [PAPEL], autorizacao: 'executa', contexto: [{ caminho: SPEC }],
    lacuna_id: undefined,
  });
  const daLacuna = await m.montar({ task_id: ID, tipo: 'lacuna' });
  assert.deepEqual([daLacuna.task_id, daLacuna.lacuna_id, daLacuna.no_id], [ID, ID, 'DEMO']);
});

test('a tentativa é a próxima antes do despacho e a atual em construção, até o teto', async () => {
  const m = preparado();
  assert.equal((await m.montar({ attempt: 2 })).attempt, 3);
  assert.equal((await m.montar({ estado: 'FAST_TRACK_HOTFIX' })).attempt, 1);
  assert.equal((await m.montar({ estado: 'BUILDING', attempt: 3 })).attempt, 3);
  await m.recusa(3, /teto de 3 tentativas/, { attempt: 3 });
  await m.recusa(3, /não é despachável em SPEC_LOCKED/, { estado: 'SPEC_LOCKED' });
});

test('o BRIEF estreita os caminhos e não alarga; trocado depois de travado, ou ausente, é recusa', async () => {
  const m = preparado();
  const brief = (writeSet: string) => escrever(m.amb.repo, SPEC, `---\nwrite_set: ${writeSet}\n---\n# BRIEF\n`);
  brief('["harness/engine/**"]');
  assert.deepEqual((await m.montar()).allowed_paths, ['harness/engine/**']);
  brief('["server/src/app.ts"]');
  await m.recusa(3, /fora do write_set do nó/);
  await m.recusa(3, /mudou desde que foi travado/, { spec_hash: '0'.repeat(64) });
  await m.recusa(3, /BRIEF não encontrado/, { spec_id: 'docs/nao-ha.md' });
});

test('tarefa sem nó com write_set é recusa', async () => {
  const m = preparado();
  await m.recusa(3, /sem nó com write_set/, { task_id: 'SEM-NO' });
  m.amb.caixa = () => ok('{}');
  await m.recusa(3, /sem nó com write_set/, { task_id: ID, tipo: 'lacuna' });
});

test('papel ausente ou sem model no frontmatter e git com falha são erros de infra', async () => {
  const m = preparado();
  rmSync(join(m.amb.repo, PAPEL));
  await m.recusa(1, /não li \.claude\/agents\/implementador\.md/);
  for (const frente of ['name: x', 'model:\ntools:']) {
    escrever(m.amb.repo, PAPEL, `---\n${frente}\n---\nmodel: outro\n`);
    await m.recusa(1, /não declara model/);
  }
  const semGit = ambienteFalso({ ...m.amb, git: () => ({ status: 128, stdout: '', stderr: 'fatal: x\n' }) });
  escrever(m.amb.repo, PAPEL, '---\r\nmodel: sonnet\r\n---\r\n');
  await assert.rejects(montarEnvelope(semGit, tarefa()), /git rev-parse HEAD saiu com 128: fatal: x/);
});
