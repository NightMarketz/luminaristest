// O npm não iça para a raiz a dependência do server que conflita com a de outro pacote: ela fica em
// server/node_modules. A imagem tem de levá-la, senão o código compilado resolve a versão da raiz.
// Lê o lockfile e o Dockerfile; a prova na imagem construída é manual (ver o PR).
// Rodar: node --test scripts/deploy-imagem-modulos.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');

test('imagem do server: server/node_modules entra onde o dist resolve primeiro', () => {
  const lock = JSON.parse(read('package-lock.json')).packages;
  const deps = Object.keys(JSON.parse(read('server', 'package.json')).dependencies);
  const aninhadas = deps.filter((d) => lock[`server/node_modules/${d}`]);

  const runner = read('server', 'Dockerfile').split(/^FROM .* AS runner\s*$/m)[1];
  const copia = /^COPY --from=builder .*\/app\/server\/node_modules \.\/dist\/node_modules\s*$/m;
  assert.ok(
    aninhadas.length === 0 || copia.test(runner),
    `a imagem resolveria outra versão de: ${aninhadas.join(', ')}`,
  );
});
