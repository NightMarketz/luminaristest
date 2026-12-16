import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { naVez } from '../engine/armazem.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { anotarNaFila, type ItemDaFila } from '../engine/fila.ts';
import { escrever, pastaNova } from './pastas.ts';

const harness = fileURLToPath(new URL('..', import.meta.url));
const fixture = ['--import', 'tsx', join(harness, '__tests__', 'fixtures', 'anotar-fila.ts')];
const NOME = 'dono-2026-12-16.md';
const as = (hora: number) => new Date(2026, 11, 16, hora, 5);
const item: ItemDaFila = {
  tipo: 'fork', alvo: 'HARNESS', fila: 'fila-processo', travou: 'duas\r\nleituras', opcoes: ['seguir', 'parar'], destrava: 'dono escolhe',
};
const CORPO = '- Fila: `fila-processo`\n- Travou: duas leituras\n- Opção 1: seguir\n- Opção 2: parar\n- Destrava: dono escolhe\n';
const titulo = (hora: string) => `## fork · HARNESS · aberto por harness em ${hora} · grau verificado\n\n`;

test('arquivo novo no formato da skill; repetido atualiza, não duplica; nada além do arquivo fica na pasta', () => {
  const turno = join(pastaNova(), 'turno');
  const arquivo = anotarNaFila(turno, item, as(9));
  assert.equal(readFileSync(arquivo, 'utf8'), `# Fila do dono · 2026-12-16\n\n${titulo('09:05')}${CORPO}\n`);
  anotarNaFila(turno, { ...item, opcoes: ['seguir'] }, as(10));
  assert.equal(readFileSync(arquivo, 'utf8'), `# Fila do dono · 2026-12-16\n\n${titulo('10:05')}${CORPO.replace('- Opção 2: parar\n', '')}\n`);
  assert.deepEqual(readdirSync(turno), [NOME]);
});

test('o que é de outro fica: cabeçalho, itens, RESOLVIDO do mesmo alvo e a nota do dono no item atualizado', () => {
  const turno = pastaNova();
  const antes = '# Fila do dono · 2026-12-16\n\nnota solta\n\n## RESOLVIDO 2026-12-16 · fork · HARNESS\n\n- Dono: "sim"\n\n';
  const depois = '## fork · HARNESS-2 · aberto por outro em 08:00 · grau inferido\n\n- Travou: z';
  escrever(turno, NOME, `${antes}${titulo('08:00')}${CORPO}\n- Dono: prefiro a 2\n\n${depois}`.replaceAll('\n', '\r\n'));
  const arquivo = anotarNaFila(turno, item, as(9));
  assert.equal(readFileSync(arquivo, 'utf8'), `${antes}${titulo('09:05')}${CORPO}- Dono: prefiro a 2\n\n${depois}`);
  anotarNaFila(turno, { ...item, alvo: 'NO\n## X' }, as(9));
  assert.match(readFileSync(arquivo, 'utf8'), /- Travou: z\n\n## fork · NO ## X · aberto/);
});

test('processos reais anotando juntos: nenhum item se perde, nem com trava de processo morto', async () => {
  for (let vez = 0; vez < 5; vez++) {
    const turno = pastaNova();
    const largada = join(pastaNova(), 'largada');
    const morto = spawnSync(process.execPath, ['-e', '']).pid;
    if (vez % 2) writeFileSync(join(turno, `${NOME}.lock`), JSON.stringify({ pid: morto, desde: Date.now() }));
    const filhos = ['A', 'B', 'C', 'D'].map((nome) => spawn(process.execPath, [...fixture, turno, nome, '5', largada], { cwd: harness }));
    let erros = '';
    filhos.forEach((f) => f.stderr.on('data', (d) => { erros += String(d); }));
    const fins = filhos.map((f) => new Promise((fim) => f.once('close', fim)));
    await Promise.all(filhos.map((f, i) => Promise.race([new Promise((ok) => f.stdout.once('data', ok)), fins[i]])));
    writeFileSync(largada, '');
    assert.deepEqual(await Promise.all(fins), [0, 0, 0, 0], erros);
    const alvos = [...readFileSync(join(turno, NOME), 'utf8').matchAll(/^## fork · (\S+)/gm)].map((m) => m[1]).sort();
    assert.deepEqual(alvos, ['A', 'B', 'C', 'D'].flatMap((n) => [0, 1, 2, 3, 4].map((i) => `${n}-${i}`)), `rodada ${vez}`);
    assert.deepEqual(readdirSync(turno), [NOME]);
  }
});

test('trava de processo vivo: espera até o limite e recusa sem rodar; o erro do trabalho passa e a trava sai', () => {
  const arquivo = join(pastaNova(), NOME);
  assert.throws(() => naVez(arquivo, () => { throw new Error('caiu'); }), /caiu/);
  assert.equal(naVez(arquivo, () => 1), 1);
  writeFileSync(`${arquivo}.lock`, JSON.stringify({ pid: process.ppid, desde: Date.now() }));
  assert.throws(() => naVez(arquivo, () => assert.fail('entrou junto'), 60), (e) =>
    e instanceof ErroDoMotor && e.codigo === 1 && e.message.includes(`PID ${process.ppid}`));
});
