import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ambienteReal } from '../engine/ambiente.ts';
import { gitComum } from '../engine/armazem.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { pastaNova } from './pastas.ts';

const harness = fileURLToPath(new URL('..', import.meta.url));

test('ambiente: raiz da worktree, pastas por variável ou no git comum, e os scripts desta árvore', () => {
  const { LUMINARIS_HARNESS_DIR: _h, LUMINARIS_TURNO_DIR: _t, ...limpo } = process.env;
  const padrao = ambienteReal(join(harness, 'engine'), limpo);
  assert.equal(resolve(padrao.repo), resolve(harness, '..'));
  assert.deepEqual([padrao.raiz, padrao.turno], ['harness', 'turno'].map((p) => join(gitComum(harness), p)));
  assert.equal(ambienteReal(harness, { ...limpo, LUMINARIS_HARNESS_DIR: join('/t', 'h') }).turno, join('/t', 'turno'));
  const pasta = pastaNova();
  const trocado = ambienteReal(harness, { ...limpo, LUMINARIS_TURNO_DIR: '/x', LUMINARIS_LACUNAS_DIR: pasta });
  assert.equal(trocado.turno, '/x');
  assert.deepEqual([trocado.caixa(['list']).status, trocado.git(['--version']).status], [0, 0]);
  assert.throws(() => ambienteReal(pasta, limpo), (e) => e instanceof ErroDoMotor && e.codigo === 1);
});
