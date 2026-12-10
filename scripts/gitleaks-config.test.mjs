// Prova da allowlist do .gitleaks.toml: a exceção vale só para os 5 arquivos de fixture de teste e para o
// bloco de curl de login + Bearer placeholder dos runbooks. Qualquer outro arquivo de teste, outro trecho de
// runbook ou um Bearer real no lugar do placeholder tem de ser achado. Usa o binário `gitleaks` (8.x); sem
// ele os testes são pulados.
// Rodar: node --test scripts/gitleaks-config.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = join(ROOT, '.gitleaks.toml');

const probe = spawnSync('gitleaks', ['version'], { encoding: 'utf8' });
const HAS_GITLEAKS = !probe.error && probe.status === 0;
const SKIP = HAS_GITLEAKS ? false : 'gitleaks não instalado — instale 8.x para rodar esta prova';

// Chave AWS sintética (formato válido; não é o exemplo oficial da AWS, que o gitleaks já ignora).
// Partida em duas: o literal inteiro faria este próprio arquivo ser achado no scan do repo.
const SECRET = 'AKIA' + 'Z7Q3WX5N2PLMK4RT';

/** Escaneia um diretório temporário com a config do repo e devolve os arquivos com achado. */
function scan(files) {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-gitleaks-'));
  const reportDir = mkdtempSync(join(tmpdir(), 'luminaris-gitleaks-report-'));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const abs = join(dir, rel);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, content);
    }
    const report = join(reportDir, 'report.json');
    // cwd = raiz do cenário: as allowlists de path do .gitleaks.toml são relativas à raiz do scan.
    const r = spawnSync(
      'gitleaks',
      ['dir', '--no-banner', '--config', CONFIG, '--report-format', 'json', '--report-path', report, '.'],
      { encoding: 'utf8', cwd: dir },
    );
    const findings = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8') || '[]') : [];
    return { status: r.status, findings: [...new Set(findings.map((f) => f.File))] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(reportDir, { recursive: true, force: true });
  }
}

const FIXTURE_FILES = [
  'server/src/controllers/__tests__/pscCredential.integration.test.ts',
  'server/src/controllers/__tests__/rotasSemIntegracao.lote2.integration.test.ts',
  'server/src/features/teammates/dtos/__tests__/TeammatesDto.test.ts',
  'server/src/jobs/__tests__/grantPlatformAdminCli.test.ts',
  'server/test/helpers/auth.ts',
];

// Bloco real dos runbooks: curl de login (placeholders) + curl com Bearer SEU_TOKEN.
const CURL_LOGIN =
  'curl -s -X POST http://localhost:3001/api/auth/login -H "Content-Type: application/json" -d "{\\"username\\":\\"SEU_USUARIO\\",\\"password\\":\\"SUA_SENHA\\"}"';
const CURL_BEARER = 'curl -s "http://localhost:3001/api/accounting/trial-balance?unitId=SEU_UNIT_ID" -H "Authorization: Bearer SEU_TOKEN"';
const block = (bearerLine) => `${CURL_LOGIN}\n\n\`\`\`bash\n${bearerLine}\n`;

test('gitleaks: segredo em outro arquivo de teste do server é achado', { skip: SKIP }, () => {
  const r = scan({
    'server/src/modules/foo/__tests__/novo.test.ts': `const k = '${SECRET}';\n`,
  });
  assert.equal(r.status, 1, 'gitleaks deve sair com 1 quando acha segredo');
  assert.deepEqual(r.findings, ['server/src/modules/foo/__tests__/novo.test.ts']);
});

test('gitleaks: os 5 arquivos de fixture continuam sem achado', { skip: SKIP }, () => {
  const files = Object.fromEntries(FIXTURE_FILES.map((f) => [f, `const k = '${SECRET}';\n`]));
  const r = scan(files);
  assert.equal(r.status, 0, `achados inesperados: ${r.findings.join(', ')}`);
});

test('gitleaks: segredo em runbook fora do exemplo de curl é achado', { skip: SKIP }, () => {
  const r = scan({
    'docs/accounting/RUNBOOK-NOVO.md': `Use: curl -s http://localhost:3001/x -H "Authorization: Bearer ${SECRET}"\n`,
  });
  assert.equal(r.status, 1);
  assert.deepEqual(r.findings, ['docs/accounting/RUNBOOK-NOVO.md']);
});

test('gitleaks: bloco de curl de login + Bearer placeholder nos runbooks não é achado', { skip: SKIP }, () => {
  const r = scan({
    'docs/accounting/RUNBOOK-B4-RESTORE-REHEARSAL.md': block(CURL_BEARER),
    'docs/accounting/RUNBOOK-H1-PVA.md': block(CURL_BEARER),
  });
  assert.equal(r.status, 0, `achados inesperados: ${r.findings.join(', ')}`);
});

test('gitleaks: o mesmo bloco com Bearer real (no lugar de SEU_TOKEN) é achado', { skip: SKIP }, () => {
  const real = CURL_BEARER.replace('SEU_TOKEN', SECRET);
  const r = scan({ 'docs/accounting/RUNBOOK-H1-PVA.md': block(real) });
  assert.equal(r.status, 1, 'só o placeholder SEU_TOKEN é aceito pela exceção');
  assert.deepEqual(r.findings, ['docs/accounting/RUNBOOK-H1-PVA.md']);
});
