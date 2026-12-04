import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SEM_ORCAMENTO } from '../engine/envelope.ts';
import { lerSpec } from '../engine/no.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Paths } from '../schemas/paths.ts';
import { BASE, escrever, mundo, NO, SPEC } from './apoio.ts';

const PATHS = Paths.parse(JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')));

function preparado() {
  const m = mundo();
  escrever(m.repo, '.claude/agents/implementador.md', '---\nname: implementador\nmodel: sonnet\n---\ntexto\n');
  const travar = (muda = {}) => m.semear({ estado: 'PLAN_APPROVED', spec_hash: lerSpec(m.repo, SPEC)?.hash, ...muda });
  const brief = (writeSet: string) => escrever(m.repo, SPEC, `---\nwrite_set: ${writeSet}\n---\n# BRIEF\n`);
  return { ...m, travar, brief };
}

test('o envelope sai do estado, do nó e do papel; nada é digitado', async () => {
  const m = preparado();
  m.travar();
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(InputEnvelope.parse(JSON.parse(r.saida)), {
    versao: 1, task_id: NO, no_id: NO, spec_id: SPEC, spec_hash: lerSpec(m.repo, SPEC)?.hash, role: 'implementador',
    model: 'sonnet', attempt: 1, max_attempts: 3, base_sha: BASE,
    allowed_paths: ['harness/**', '.claude/prompts/maestro.md', 'app/**'], forbidden_paths: PATHS.segredo,
    token_budget: SEM_ORCAMENTO,
    regras_jit: ['.claude/agents/implementador.md'], autorizacao: 'executa', contexto: [{ caminho: SPEC }],
  });
  assert.ok(PATHS.segredo.includes('**/.env'));
  m.travar({ estado: 'BUILDING', attempt: 2 });
  assert.equal(JSON.parse((await m.rodar('envelope', NO)).saida).attempt, 2);
  assert.equal(m.trilha().length, 0);
});

test('o BRIEF estreita o write_set do nó e nunca alarga', async () => {
  const m = preparado();
  m.brief('["harness/engine/**", "harness/cli.ts", ".claude/prompts/maestro.md"]');
  m.travar();
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(JSON.parse(r.saida).allowed_paths, ['harness/engine/**', 'harness/cli.ts', '.claude/prompts/maestro.md']);
  for (const fora of ['["server/src/app.ts"]', '["**"]', '["harness/../server/x.ts"]', '[".claude/prompts/**"]']) {
    m.brief(fora);
    m.travar();
    const recusa = await m.rodar('envelope', NO);
    assert.equal(recusa.codigo, 3, fora);
    assert.match(recusa.erro, /fora do write_set do nó/);
    m.travar({ estado: 'SPEC_LOCKED' });
    assert.equal((await m.rodar('transicao', NO, 'plano_aprovado')).codigo, 3, fora);
  }
  m.brief('harness');
  m.travar();
  assert.match((await m.rodar('envelope', NO)).erro, /write_set ilegível/);
});

test('envelope recusa com 3 a tarefa que não é despachável', async () => {
  const m = preparado();
  const recusa = async (esperado: RegExp) => {
    const r = await m.rodar('envelope', NO);
    assert.equal(r.codigo, 3, r.erro);
    assert.match(r.erro, esperado);
  };
  m.travar({ estado: 'SPEC_LOCKED' });
  await recusa(/não é despachável em SPEC_LOCKED/);
  m.travar({ attempt: 3 });
  await recusa(/teto de 3 tentativas/);
  m.travar({ spec_hash: '0'.repeat(64) });
  await recusa(/mudou desde que foi travado/);
  m.travar({ spec_id: 'docs/nao-ha.md' });
  await recusa(/BRIEF não encontrado/);
  m.semear({ task_id: 'SEM-NO', estado: 'FAST_TRACK_HOTFIX' });
  const semNo = await m.rodar('envelope', 'SEM-NO');
  assert.equal(semNo.codigo, 3);
  assert.match(semNo.erro, /sem nó com write_set/);
  assert.equal((await m.rodar('envelope', 'NADA')).codigo, 2);
});
