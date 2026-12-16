#!/usr/bin/env node
// Hook SessionStart (.claude/settings.json): worktree sem node_modules ganha as dependências pelo depósito
// (scripts/worktree-deps.mjs, regra R1 de D-2026-11-04-RECURSOS-LOCAIS) antes da 1ª tarefa. Dono, chat, 2026-11-04:
// "Me da um prompt para implementar todas as 7 sugestões".
//
// O stdout de um hook SessionStart entra no contexto da sessão: com tudo pronto, não imprime nada; quando instala,
// imprime uma linha só, e a saída do npm vai para um log em os.tmpdir(). Falha não bloqueia a sessão (exit 0 com aviso).
// Pasta própria (não junção) num dos `node_modules` imprime um AVISO a cada sessão: o worktree-deps a preserva e
// avisa só no log, e ela vence a junção na resolução do Node (o server leria pacotes do layout de antes).
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let root;
try {
  root = execSync('git rev-parse --show-toplevel', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch {
  process.exit(0); // fora de um checkout git: nada a fazer
}

// Workspace npm (PR-3 do MONOREPO-WORKSPACES): o worktree-deps liga as pastas de uma vez, a partir do lockfile da raiz.
// `harness/node_modules` entra quando a branch tem o harness (fase C, L-20261216-030357-b2df): é a mesma lista do
// worktree-deps, que a liga junto.
const existe = (rel) => fs.lstatSync(path.join(root, rel), { throwIfNoEntry: false }) !== undefined;
const PASTAS = ['node_modules', 'my-app/node_modules', 'server/node_modules',
  ...(existe('harness/package.json') ? ['harness/node_modules'] : [])];
function avisaPastaPropria() {
  const proprias = PASTAS.filter((p) => fs.lstatSync(path.join(root, p), { throwIfNoEntry: false })?.isSymbolicLink() === false);
  if (proprias.length) {
    console.log(
      `AVISO: pasta própria (não junção do depósito) em ${proprias.join(', ')}: ela vence o depósito na resolução do Node. ` +
        'Apague-a e rode node scripts/worktree-deps.mjs na raiz.',
    );
  }
}
const faltando = PASTAS.filter((p) => !fs.existsSync(path.join(root, p)));
if (!faltando.length) {
  avisaPastaPropria();
  process.exit(0);
}

const log = path.join(os.tmpdir(), `luminaris-worktree-deps-${path.basename(root)}.log`);
const fd = fs.openSync(log, 'w');
const t0 = Date.now();
const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'worktree-deps.mjs')], {
  cwd: root,
  stdio: ['ignore', fd, fd],
});
fs.closeSync(fd);
const s = Math.round((Date.now() - t0) / 1000);
console.log(
  r.status === 0
    ? `Dependências da worktree (${faltando.join(', ')}) ligadas ao depósito em ${s} s pelo scripts/worktree-deps.mjs (log: ${log}).`
    : `AVISO: scripts/worktree-deps.mjs falhou (exit ${r.status}) para ${faltando.join(', ')}; veja ${log} e rode-o na raiz da worktree.`,
);
avisaPastaPropria();
