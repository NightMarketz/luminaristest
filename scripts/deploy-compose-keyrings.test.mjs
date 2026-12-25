// Todo keyring do secretBox que o código lê tem de ser repassado pelo compose de deploy: o contêiner só enxerga
// o que o `environment` lista, e sem o par a função responde 503 na instância.
// Rodar: node --test scripts/deploy-compose-keyrings.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'server', 'src');
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');

function keyringPrefixes() {
  const found = new Set();
  for (const file of readdirSync(SRC, { recursive: true })) {
    const name = String(file);
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
    for (const m of readFileSync(join(SRC, name), 'utf8').matchAll(/:\s*KeyringSpec\s*=\s*\{[^}]*?prefix:\s*['"]([A-Z0-9_]+)['"]/g)) {
      found.add(m[1]);
    }
  }
  return [...found].sort();
}

const variables = () => keyringPrefixes().flatMap((p) => [`${p}_KEYS`, `${p}_KEY_ACTIVE`]);

test('a varredura acha os keyrings conhecidos (regex que deixa de casar não passa em silêncio)', () => {
  const found = keyringPrefixes();
  for (const known of ['DFE_CERT', 'DFE_PSC', 'DP_AUDIT', 'LLM_CREDENTIAL', 'PAYMENT_CREDENTIAL']) {
    assert.ok(found.includes(known), `prefixo ${known} não encontrado; achados: ${found.join(', ')}`);
  }
});

test('o compose de deploy repassa, como opcional, as duas variáveis de cada keyring', () => {
  const compose = read('deploy', 'base', 'docker-compose.base.yml');
  const missing = variables().filter((v) => !new RegExp(`^\\s+${v}: \\$\\{${v}:-\\}\\s*$`, 'm').test(compose));
  assert.deepEqual(missing, [], `faltam em deploy/base/docker-compose.base.yml: ${missing.join(', ')}`);
});

test('server/.env.example documenta as variáveis de cada keyring', () => {
  const example = read('server', '.env.example');
  const missing = variables().filter((v) => !new RegExp(`^#? ?${v}=`, 'm').test(example));
  assert.deepEqual(missing, [], `faltam em server/.env.example: ${missing.join(', ')}`);
});
