import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ambienteReal } from '../engine/ambiente.ts';
import { gitComum } from '../engine/armazem.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { anotarNaFila, type ItemDaFila } from '../engine/fila.ts';
import { escrever, pastaNova } from './pastas.ts';

const harness = fileURLToPath(new URL('..', import.meta.url));
const item = (alvo: string, travou: string): ItemDaFila => ({ tipo: 'fork', alvo, travou, opcoes: ['a', 'b'], destrava: 'sim' });

test('fila do dono: um item por decisão; repetido atualiza e o resto do arquivo fica', () => {
  const turno = pastaNova();
  const manual = '# Fila\r\n\r\n## outro · X · aberto à mão\r\n\r\n- Travou: y\r\n';
  escrever(turno, 'dono-2026-12-03.md', manual);
  const agora = new Date(2026, 11, 3, 9, 5);
  anotarNaFila(turno, item('NO-A', 'velho'), agora);
  anotarNaFila(turno, item('NO-B', 'b\n  c'), agora);
  const arquivo = anotarNaFila(turno, item('NO-A', 'novo'), agora);
  assert.equal(arquivo, join(turno, 'dono-2026-12-03.md'));
  const secao = (alvo: string, travou: string) => `## fork · ${alvo} · aberto por harness em 09:05 · grau verificado\n\n`
    + `- Travou: ${travou}\n- Opção 1: a\n- Opção 2: b\n- Destrava: sim\n\n`;
  assert.equal(readFileSync(arquivo, 'utf8'), `${manual.replace(/\r\n/g, '\n')}\n${secao('NO-A', 'novo')}${secao('NO-B', 'b c')}`);
});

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
