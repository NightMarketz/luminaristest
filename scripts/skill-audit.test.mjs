// Guarda da lacuna L-20261121-041104-92ab: gate `review` do tipo `<skill>/<ID>` só vale se o ID
// existe no governance.md da skill citada. O auditor não exporta funções e deriva os caminhos do
// próprio __dirname, então o teste roda uma CÓPIA de .claude/skills num diretório temporário.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// gate `static` que aponta para fora de .claude/skills: a cópia precisa levá-lo, senão o controle reprova
const FORA_DAS_SKILLS = ['server/src/features/accounting/__tests__/atomicUntil.boundary.test.ts'];

function governanceCheck(t, sabotar) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-audit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const skills = path.join(root, '.claude', 'skills');
  fs.cpSync(path.join(REPO, '.claude', 'skills'), skills, { recursive: true });
  for (const rel of FORA_DAS_SKILLS) fs.cpSync(path.join(REPO, rel), path.join(root, rel));
  sabotar?.(skills);
  const r = spawnSync(process.execPath, [path.join(skills, 'skill-audit', 'skill-audit.mjs'), 'governance-check'], { encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

test('controle: a cópia intacta das skills passa no governance-check', (t) => {
  const { status, out } = governanceCheck(t);
  assert.equal(status, 0, out);
});

test('gate review com ID que não existe na skill citada é GATE_TARGET_NOT_FOUND', (t) => {
  const { status, out } = governanceCheck(t, (skills) => {
    const gov = path.join(skills, 'dynamic-table-preset-generator', 'governance.md');
    const antes = fs.readFileSync(gov, 'utf8');
    const depois = antes.replace('luminaris-reviewer/REV-005', 'luminaris-reviewer/REV-999');
    assert.notEqual(depois, antes, 'fixture: o gate a sabotar sumiu do governance.md');
    fs.writeFileSync(gov, depois);
  });
  assert.notEqual(status, 0, `REV-999 não existe em luminaris-reviewer/governance.md e passou:\n${out}`);
  assert.match(out, /GATE_TARGET_NOT_FOUND/);
  assert.match(out, /REV-999/);
});
