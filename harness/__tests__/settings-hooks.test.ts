import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

// O bloco que o dono cola em `.claude/settings.json` depois do merge. Cada comando roda aqui como o Claude Code o roda:
// `bash -c` com `CLAUDE_PROJECT_DIR` e o evento no stdin, a partir de uma subpasta (o cwd da sessão anda com `cd`).
interface Comando { type: string; command: string; timeout: number }
interface Grupo { matcher?: string; hooks: Comando[] }
const bloco = JSON.parse(readFileSync(new URL('../hooks/settings-hooks.json', import.meta.url), 'utf8')) as {
  hooks: Record<string, Grupo[]>;
  permissions: { deny: string[] };
};
const raiz = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const sub = join(raiz, 'harness', '__tests__');
const vazio = mkdtempSync(join(tmpdir(), 'settings-hooks-'));
after(() => rmSync(vazio, { recursive: true, force: true }));

const um = (evento: string) => {
  const grupos = bloco.hooks[evento] ?? [];
  assert.equal(grupos.length, 1, evento);
  const [comando] = grupos[0]?.hooks ?? [];
  assert.ok(comando, evento);
  return { matcher: grupos[0]?.matcher, comando };
};

const rodar = (comando: string, evento: object, projeto = raiz, env: Record<string, string> = {}) =>
  spawnSync('bash', ['-c', comando], {
    cwd: sub, input: JSON.stringify(evento), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: projeto, ...env },
  });

test('forma: os 5 eventos, comandos ancorados em CLAUDE_PROJECT_DIR, timeout explícito e deny de harness/hooks', () => {
  assert.deepEqual(Object.keys(bloco.hooks).sort(), ['PostToolUse', 'PreToolUse', 'SessionStart', 'Stop', 'SubagentStop']);
  for (const [evento, grupos] of Object.entries(bloco.hooks)) {
    for (const { hooks } of grupos) {
      for (const h of hooks) {
        assert.equal(h.type, 'command', evento);
        assert.match(h.command, /^f="\$\{CLAUDE_PROJECT_DIR\}\/[\w/.-]+\.mjs"; /, evento);
        assert.ok(Number.isInteger(h.timeout) && h.timeout > 0, evento);
      }
    }
  }
  assert.equal(um('PreToolUse').matcher, 'Edit|Write|MultiEdit|NotebookEdit|Read|Grep|Bash|PowerShell|Monitor');
  assert.equal(um('PostToolUse').matcher, 'Edit|Write|MultiEdit');
  assert.deepEqual(bloco.permissions.deny, ['Edit(harness/hooks/**)', 'Write(harness/hooks/**)', 'NotebookEdit(harness/hooks/**)']);
});

test('PreToolUse: bloqueia (2) a partir de subpasta; erro do hook também bloqueia; sem o arquivo segue', () => {
  const { comando } = um('PreToolUse');
  const r = rodar(comando.command, { hook_event_name: 'PreToolUse', cwd: sub, tool_name: 'Bash', tool_input: { command: 'git push --force' } });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /BLOQUEADO pelo harness/);
  const ok = rodar(comando.command, { hook_event_name: 'PreToolUse', cwd: sub, tool_name: 'Bash', tool_input: { command: 'git status' } });
  assert.equal(ok.status, 0, ok.stderr);
  // stdin que não é JSON: o hook sai 2 por conta própria; o `|| exit 2` garante 2 em qualquer outro código
  assert.equal(spawnSync('bash', ['-c', comando.command], { cwd: sub, input: 'x', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: raiz } }).status, 2);
  // projeto sem o harness (outra branch): o comando não falha
  assert.equal(rodar(comando.command, { tool_name: 'Bash', tool_input: { command: 'git push --force' } }, vazio).status, 0);
});

test('PostToolUse (arch-hook), SessionStart e Stop/SubagentStop rodam a partir de subpasta e saem 0', () => {
  const post = rodar(um('PostToolUse').comando.command, {
    hook_event_name: 'PostToolUse', cwd: sub, tool_name: 'Edit', tool_input: { file_path: join(raiz, 'harness', 'paths.json') },
  });
  assert.equal(post.status, 0, post.stderr);
  // SessionStart com cwd fora de um checkout: o script é achado pelo CLAUDE_PROJECT_DIR e sai 0 sem instalar nada
  // (no checkout do CI faltariam pastas e ele chamaria o worktree-deps)
  const inicio = spawnSync('bash', ['-c', um('SessionStart').comando.command], {
    cwd: vazio, input: '{"hook_event_name":"SessionStart","source":"startup"}', encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: raiz },
  });
  assert.equal(inicio.status, 0, inicio.stderr);
  assert.equal(inicio.stdout, '');
  for (const evento of ['Stop', 'SubagentStop']) {
    // base fixada numa ref que não existe: o hook acha o repositório pelo CLAUDE_PROJECT_DIR, avisa e segue
    const r = rodar(um(evento).comando.command, { hook_event_name: evento, cwd: sub, stop_hook_active: false }, raiz,
      { LUMINARIS_STOP_BASE: 'refs/nao/existe' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout + r.stderr, /gates locais não rodados/);
  }
  for (const evento of ['PostToolUse', 'SessionStart', 'Stop']) {
    assert.equal(rodar(um(evento).comando.command, {}, vazio).status, 0, evento);
  }
});
