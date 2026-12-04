import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SEM_ORCAMENTO } from '../engine/envelope.ts';
import { lerSpec, writeSetDoNo } from '../engine/no.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Paths } from '../schemas/paths.ts';
import { BASE, escrever, mundo, NO, SPEC } from './apoio.ts';

const PATHS = Paths.parse(JSON.parse(readFileSync(new URL('../paths.json', import.meta.url), 'utf8')));

interface Hook {
  lerEnvelope(raiz: string): object | null;
  decidir(entrada: { tool_name: string; tool_input: Record<string, unknown> }, ctx: object): string | null;
}
const hook = (await import(new URL('../hooks/pre-tool-use.mjs', import.meta.url).href)) as Hook;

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

test('--gravar escreve o envelope onde o hook lê, e o hook passa a aplicar allowed_paths e o papel', async () => {
  const m = preparado();
  m.travar({ estado: 'BUILDING', attempt: 1 });
  const usar = (tool_name: string, tool_input: Record<string, unknown>) => hook.decidir(
    { tool_name, tool_input },
    { raiz: m.repo, cwd: m.repo, branch: 't3/minha', envelope: hook.lerEnvelope(m.repo), paths: PATHS },
  );
  const escreve = (file_path: string) => usar('Write', { file_path });
  const shell = (command: string) => usar('Bash', { command });

  // Antes: sem arquivo valem só as regras universais, e o 1º passo da sessão passa.
  assert.equal(hook.lerEnvelope(m.repo), null);
  assert.equal(escreve('server/src/a.ts'), null);
  assert.equal(shell(`npx tsx harness/cli.ts envelope ${NO} --gravar`), null);
  assert.equal(shell('ls'), null);

  const impresso = JSON.parse((await m.rodar('envelope', NO)).saida);
  const r = await m.rodar('envelope', NO, '--gravar');
  assert.equal(r.codigo, 0, r.erro);
  assert.match(r.saida, /envelope gravado em .*entrada\.json/);
  const gravado = hook.lerEnvelope(m.repo);
  assert.deepEqual(gravado, impresso);
  InputEnvelope.parse(gravado);

  assert.equal(escreve('app/demo.ts'), null);
  assert.equal(escreve('.harness/saida/1.json'), null);
  assert.match(escreve('server/src/a.ts') ?? '', /fora de allowed_paths do papel implementador/);
  assert.equal(shell('git status'), null);
  assert.match(shell('ls') ?? '', /allowlist de shell do papel implementador/);
  for (const ferramenta of ['Write', 'Edit', 'MultiEdit']) {
    assert.match(usar(ferramenta, { file_path: '.harness/entrada.json' }) ?? '', /a sessão não escreve nele/, ferramenta);
  }
  assert.equal(m.trilha().length, 0);

  // Retomada com tentativa nova: regravar substitui.
  m.travar({ estado: 'BUILDING', attempt: 2 });
  assert.equal((await m.rodar('envelope', NO, '--gravar')).codigo, 0);
  assert.equal(JSON.parse(readFileSync(join(m.repo, '.harness', 'entrada.json'), 'utf8')).attempt, 2);
});

test('--gravar recusado não grava nada, nem toca o que já estava lá', async () => {
  const m = preparado();
  const arquivo = join(m.repo, '.harness', 'entrada.json');
  const recusa = async (codigo: number, esperado: RegExp, ...args: string[]) => {
    const r = await m.rodar('envelope', ...args);
    assert.equal(r.codigo, codigo, `${args.join(' ')}: ${r.erro}`);
    assert.match(r.erro, esperado);
  };
  const recusas = async () => {
    m.travar();
    await recusa(2, /não combina com --spec nem --base/, NO, '--gravar', '--spec', SPEC, '--base', BASE);
    await recusa(2, /não combina com --spec nem --base/, NO, '--gravar', '--spec', SPEC);
    await recusa(2, /não combina com --spec nem --base/, NO, '--base', BASE, '--gravar');
    await recusa(2, /opção repetida --gravar/, NO, '--gravar', '--gravar');
    await recusa(2, /esperava 1 argumento/, NO, '--gravar', 'sim');
    await recusa(2, /tarefa NADA não existe/, 'NADA', '--gravar');
    await recusa(2, /task_id inválido/, '../x', '--gravar');
    m.travar({ estado: 'SPEC_LOCKED' });
    await recusa(3, /não é despachável em SPEC_LOCKED/, NO, '--gravar');
    m.travar({ attempt: 3 });
    await recusa(3, /teto de 3 tentativas/, NO, '--gravar');
    m.travar({ spec_hash: '0'.repeat(64) });
    await recusa(3, /mudou desde que foi travado/, NO, '--gravar');
    m.semear({ task_id: 'SEM-NO', estado: 'FAST_TRACK_HOTFIX' });
    await recusa(3, /sem nó com write_set/, 'SEM-NO', '--gravar');
  };
  await recusas();
  assert.equal(existsSync(join(m.repo, '.harness')), false);
  escrever(m.repo, '.harness/entrada.json', 'anterior');
  await recusas();
  assert.equal(readFileSync(arquivo, 'utf8'), 'anterior');
  assert.deepEqual(readdirSync(join(m.repo, '.harness')), ['entrada.json']);
});

test('nota sem frontmatter não derruba o plano; frontmatter quebrado recusa; nó ausente não libera escopo', async () => {
  const m = preparado();
  m.travar();
  escrever(m.repo, 'docs/plano/README.md', '# sem frontmatter\n');
  escrever(m.repo, 'docs/plano/decisoes/D-1.md', 'texto solto\n---\nid: "DEMO"\nwrite_set: ["**"]\n---\n');
  const r = await m.rodar('envelope', NO);
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual(JSON.parse(r.saida).allowed_paths, ['harness/**', '.claude/prompts/maestro.md', 'app/**']);
  assert.equal(await writeSetDoNo(m.repo, 'README'), undefined);
  for (const quebrado of ['---\nid: "X"\n', '---\nid: X sem aspas\n---\n', '---\nsem dois pontos\n---\n']) {
    escrever(m.repo, 'docs/plano/quebrada.md', quebrado);
    await assert.rejects(writeSetDoNo(m.repo, NO), /não li o plano em docs\/plano: quebrada\.md/, quebrado);
    assert.notEqual((await m.rodar('envelope', NO)).codigo, 0, quebrado);
  }
});

test('o docs/plano real resolve o nó HARNESS, e id inexistente não dá escopo', async () => {
  const real = fileURLToPath(new URL('../..', import.meta.url));
  const writeSet = await writeSetDoNo(real, 'HARNESS');
  assert.ok(writeSet?.some((c) => c.startsWith('harness/')), JSON.stringify(writeSet));
  assert.equal(await writeSetDoNo(real, 'NAO-EXISTE-ESTE-NO'), undefined);
});
