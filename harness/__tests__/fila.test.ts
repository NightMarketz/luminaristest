import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs, { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { mock, test } from 'node:test';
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

const CABECA = '# Fila do dono · 2026-12-16\n\n';
const PERGUNTA = CORPO.slice(CORPO.indexOf('- Travou'));
const aviso = (hora: string) => `- **Atualização 16/12 ${hora} (harness)**: vale sobre a pergunta acima.\n`;
const vale = '- Fila: `fila-produto-fiscal` (vale sobre a de cima)\n';
/** Anota num arquivo que já tem `antes` e devolve como ele ficou. */
function anotar(antes: string, muda: Partial<ItemDaFila> = {}): string {
  const turno = pastaNova();
  escrever(turno, NOME, antes);
  return readFileSync(anotarNaFila(turno, { ...item, ...muda }, as(10)), 'utf8');
}

test('arquivo novo no formato da skill; a mesma pergunta não repete; outra entra como atualização no mesmo item', () => {
  const turno = join(pastaNova(), 'turno');
  const arquivo = anotarNaFila(turno, item, as(9));
  const aberto = `${CABECA}${titulo('09:05')}${CORPO}`;
  anotarNaFila(turno, item, as(10));
  assert.equal(readFileSync(arquivo, 'utf8'), `${aberto}\n`);
  for (const vez of [10, 11]) anotarNaFila(turno, { ...item, opcoes: ['seguir'] }, as(vez));
  const outra = `${aberto}${aviso('10:05')}${PERGUNTA.replace('- Opção 2: parar\n', '')}`;
  assert.equal(readFileSync(arquivo, 'utf8'), `${outra}\n`);
  anotarNaFila(turno, item, as(12)); // voltou à primeira pergunta: a que vale é a mais recente
  assert.equal(readFileSync(arquivo, 'utf8'), `${outra}${aviso('12:05')}${PERGUNTA}\n`);
  assert.deepEqual(readdirSync(turno), [NOME]);
});

test('alvo que é prefixo de outro, nas duas ordens: dois itens, e cada um só recebe a sua atualização', () => {
  for (const alvos of [['HARNESS', 'HARNESS · B-3'], ['HARNESS · B-3', 'HARNESS']]) {
    const turno = pastaNova();
    for (const alvo of alvos) anotarNaFila(turno, { ...item, alvo }, as(9));
    const arquivo = anotarNaFila(turno, { ...item, alvo: 'HARNESS', travou: 'mudou' }, as(10));
    const secoes = readFileSync(arquivo, 'utf8').split(/^(?=## )/m).slice(1);
    assert.deepEqual(secoes.map((s) => /^## fork · (.*) · aberto por /.exec(s)?.[1]), alvos);
    assert.deepEqual(secoes.map((s) => s.includes('- Travou: mudou')), alvos.map((a) => a === 'HARNESS'));
  }
});

test('item de outra rotina com o mesmo alvo: fica inteiro, e a fila de produto-fiscal não vira processo', () => {
  const deOutra = `${CABECA}## fork · HARNESS · aberto por Maestro em 08:00 · grau inferido\n\n`
    + '- Fila: `fila-produto-fiscal`\n- Travou: dúvida de lei\n- Opção 1: a\n- Destrava: parecer do contador\n';
  assert.equal(anotar(deOutra), `${deOutra}${aviso('10:05')}${PERGUNTA}`);
});

test('a fila só sobe: processo que virou produto-fiscal é avisado uma vez, mesmo com a pergunta igual', () => {
  const aberto = `${CABECA}${titulo('09:05')}${CORPO}`;
  const subiu = anotar(aberto, { fila: 'fila-produto-fiscal' });
  assert.equal(subiu, `${aberto}${aviso('10:05')}${vale}${PERGUNTA}`);
  assert.equal(anotar(subiu, { fila: 'fila-produto-fiscal' }), subiu);
  assert.equal(anotar(subiu), subiu);
  const cita = aberto.replace('duas leituras', 'é fila-produto-fiscal?'); // citar a fila no texto não é estar nela
  assert.equal(anotar(cita, { travou: 'é fila-produto-fiscal?', fila: 'fila-produto-fiscal' }).includes(vale), true);
});

test('a resposta do dono fica onde ele a escreveu: no título, na linha da opção ou em linha própria', () => {
  const aberto = `${CABECA}${titulo('09:05')}${CORPO}`;
  for (const [trecho, resposta] of [
    ['grau verificado', 'grau verificado <- DONO: a 2'],
    ['- Opção 2: parar', '- Opção 2: parar  <- DONO: essa'],
    ['dono escolhe\n', 'dono escolhe\n\n  - Dono: prefiro a 2\n\n  e só amanhã\n'],
  ] as const) {
    const respondido = aberto.replace(trecho, resposta);
    assert.equal(anotar(respondido, { travou: 'mudou' }), `${respondido}${aviso('10:05')}${PERGUNTA.replace('duas leituras', 'mudou')}`);
  }
});

test('pergunta já respondida pelo dono na própria linha não é reaberta; texto a mais sem a marca dele é outra pergunta', () => {
  const aberto = `${CABECA}${titulo('09:05')}${CORPO}`;
  for (const nl of ['\n', '\r\n']) {
    for (const marca of ['  <- DONO: essa', ' ← dono: essa', ' **Dono**: essa', ' **DONO:** essa']) {
      for (const linha of ['- Travou: duas leituras', '- Opção 2: parar', '- Destrava: dono escolhe']) {
        const respondido = aberto.replace(linha, `${linha}${marca}`).replaceAll('\n', nl);
        assert.equal(anotar(respondido), respondido, `${linha}${marca}`);
      }
    }
  }
  for (const mais of [' tudo', ' o dono: não', ' dono: hoje', '<- DONO: colado', ' -> depois']) {
    const outro = aberto.replace('- Opção 2: parar', `- Opção 2: parar${mais}`);
    assert.equal(anotar(outro), `${outro}${aviso('10:05')}${PERGUNTA}`, mais);
  }
  const semDestrava = anotar(CABECA, { destrava: '' });
  assert.equal(anotar(semDestrava, { destrava: '' }), semDestrava);
  const respondido = aberto.replace('2: parar', '2: parar <- DONO: essa');
  assert.equal(anotar(respondido, { opcoes: ['seguir'] }).includes(aviso('10:05')), true); // a pergunta mudou
  assert.equal(anotar(respondido, { fila: 'fila-produto-fiscal' }), `${respondido}${aviso('10:05')}${vale}${PERGUNTA}`);
});

test('fora do trecho novo o arquivo sai byte a byte igual: CRLF, marca de início, espaços e fim sem quebra', () => {
  const resolvido = '## RESOLVIDO 2026-12-16 · fork · HARNESS\r\n\r\n- Dono: "sim"\r\n\r\n\r\n';
  const antes = `\uFEFF# Fila do dono · 2026-12-16\r\n\r\nnota  \nsolta\r\n\r\n${resolvido}`;
  const meu = `${titulo('08:00')}${CORPO}`.replaceAll('\n', '\r\n');
  const depois = '  \r\n\r\n\r\n## fork · HARNESS-2 · aberto por outro em 08:00 · grau inferido\r\n\r\n- Travou: z';
  const novo = `${aviso('10:05')}${PERGUNTA.replace('duas leituras', 'mudou')}`.replaceAll('\n', '\r\n');
  // a atualização entra logo depois da última linha escrita do item
  assert.equal(anotar(`${antes}${meu}${depois}`, { travou: 'mudou' }), `${antes}${meu}${novo}${depois}`);
  for (const [fim, separa] of [['z  ', '\r\n\r\n'], ['z \r\n', '\r\n'], ['z\r\n\r\n\r\n', '']] as const) {
    const aberto = `${titulo('10:05')}${CORPO}\n`.replace('HARNESS', 'NO ## X').replaceAll('\n', '\r\n');
    assert.equal(anotar(`${antes}${fim}`, { alvo: 'NO\n## X' }), `${antes}${fim}${separa}${aberto}`);
  }
});

test('arquivo vazio ganha o cabeçalho; sem nada novo, o arquivo nem é regravado', () => {
  const aberto = `${CABECA}${titulo('10:05')}${CORPO}\n`;
  assert.equal(anotar(''), aberto);
  mock.method(fs, 'renameSync', () => assert.fail('regravou'));
  syncBuiltinESMExports();
  try {
    assert.equal(anotar(aberto), aberto);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test('arquivo que não é UTF-8 é recusado e fica como estava', () => {
  const turno = pastaNova();
  const bytes = Buffer.from('# Fila do dono\n\n- Dono: n\xe3o\n', 'latin1');
  writeFileSync(join(turno, NOME), bytes);
  assert.throws(() => anotarNaFila(turno, item, as(9)), (e) => e instanceof ErroDoMotor && e.codigo === 1);
  assert.deepEqual(readFileSync(join(turno, NOME)), bytes);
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

test('fez o trabalho e não soltou a vez: avisa quem chamou, em vez de seguir como se estivesse livre', () => {
  const arquivo = join(pastaNova(), NOME);
  const original = fs.rmSync;
  mock.method(fs, 'rmSync', (caminho: string, opcoes: object) => {
    if (caminho.endsWith('.lock')) throw Object.assign(new Error('EPERM: preso'), { code: 'EPERM' });
    original(caminho, opcoes);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => naVez(arquivo, () => 1), (e) => e instanceof ErroDoMotor && /não soltei a trava/.test(e.message));
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
});
