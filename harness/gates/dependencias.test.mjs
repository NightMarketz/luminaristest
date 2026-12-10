// node --import tsx --test "gates/*.test.mjs"  (de dentro de harness/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MANIFESTOS, advisories, diretasDe, julgarLicencas, julgarSca, licencaAceita } from './dependencias.mjs';

const ler = (c) => JSON.parse(readFileSync(new URL(`../../${c}`, import.meta.url), 'utf8'));
const regras = ler('harness/gates/dependencias.json');
const auditoria = {
  vulnerabilities: {
    pai: { via: ['filho'] },
    filho: { via: [{ name: 'filho', severity: 'high', url: 'https://github.com/advisories/GHSA-aaaa' }, { name: 'filho', severity: 'moderate', url: 'x/GHSA-bbbb' }] },
  },
};

test('SCA: só high/critical contam; fora da allowlist ou com prazo vencido reprova', () => {
  const achados = advisories(auditoria);
  assert.deepEqual(achados, [{ id: 'GHSA-aaaa', pacote: 'filho', severidade: 'high' }]);
  const item = { id: 'GHSA-aaaa', pacote: 'filho', prazo: '2027-01-10' };
  assert.equal(julgarSca(achados, [], '2027-01-01').falhas.length, 1);
  assert.deepEqual(julgarSca(achados, [item], '2027-01-10').falhas, []);
  assert.equal(julgarSca(achados, [item], '2027-01-11').falhas.length, 1);
  assert.equal(julgarSca(achados, [{ ...item, prazo: undefined }], '2027-01-01').falhas.length, 1);
  assert.deepEqual(julgarSca([], [item], '2027-01-01').sobras, ['filho GHSA-aaaa']);
});

test('licenças: OR basta um lado, AND exige os dois, exceção não sobrevive a troca de licença', () => {
  const aceitas = ['MIT', 'Zlib'];
  assert.ok(licencaAceita('(MIT OR GPL-3.0-or-later)', aceitas));
  assert.ok(licencaAceita('(MIT AND Zlib)', aceitas));
  assert.ok(!licencaAceita('MIT AND GPL-3.0-only', aceitas));
  const lock = { packages: { 'node_modules/a': { version: '1', license: 'GPL-3.0-only' }, 'node_modules/b-x': { version: '1', license: 'LGPL' }, 'node_modules/c': { version: '1' }, server: {} } };
  const cfg = { licencas: aceitas, excecoes: [{ pacote: 'b-', licenca: 'LGPL' }] };
  assert.deepEqual(julgarLicencas(lock, cfg), ['a@1: licença GPL-3.0-only', 'c@1: licença (sem)']);
});

test('o repositório de hoje passa nas licenças e nas dependências diretas', () => {
  assert.deepEqual(julgarLicencas(ler('package-lock.json'), regras), []);
  assert.deepEqual(diretasDe(MANIFESTOS.map(ler)).filter((d) => !regras.diretas.includes(d)), []);
});
