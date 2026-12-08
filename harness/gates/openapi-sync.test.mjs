import test from 'node:test';
import assert from 'node:assert/strict';
import { deriva, julgar } from './openapi-sync.mjs';

const spec = (paths, schemas = {}) => ({ paths, components: { schemas } });

test('ordem de chave e CRLF não são deriva; operação nova, mudada e removida são', () => {
  const velho = spec({ '/a': { get: { summary: 'x\r\ny', tags: ['t'] } }, '/c': { get: {} } }, { S: { type: 'object' } });
  assert.deepEqual(deriva(spec({ '/c': { get: {} }, '/a': { get: { tags: ['t'], summary: 'x\ny' } } }, { S: { type: 'object' } }), velho), []);
  const d = deriva(spec({ '/a': { get: { summary: 'z', tags: ['t'] } }, '/b': { post: {} } }, { S: { type: 'object' } }), velho);
  assert.deepEqual(d.map((e) => e.replace(/ @\w+$/, '')), ['difere get /a', 'falta post /b', 'sobra get /c']);
});

test('só deriva nova reprova; item em deriva que muda de novo conta; baseline que cresce reprova', () => {
  const velho = spec({});
  const antes = deriva(spec({ '/a': { get: { summary: '1' } } }), velho);
  const depois = deriva(spec({ '/a': { get: { summary: '2' } } }), velho);
  assert.equal(julgar({ atual: antes, baseline: antes }).ok, true);
  assert.equal(julgar({ atual: [], baseline: antes }).ok, true);
  assert.equal(julgar({ atual: depois, baseline: antes }).ok, false);
  assert.equal(julgar({ atual: antes, baseline: antes, baselineDaBase: [] }).ok, false);
});
