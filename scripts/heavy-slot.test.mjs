// node --test scripts/heavy-slot.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { acquire, holders, HELD_ENV } = createRequire(import.meta.url)('./heavy-slot.cjs');

const novoDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'heavy-slot-test-'));
// Piso de memória desligado: os testes de vaga não podem depender da memória da máquina.
const envCom = (dir, slots) => ({
  LUMINARIS_HEAVY_SLOTS: String(slots), LUMINARIS_HEAVY_SLOTS_DIR: dir, LUMINARIS_HEAVY_MIN_FREE_GB: '0',
});

test('com memória virtual abaixo do piso espera, avisa, e entra quando a memória volta', async () => {
  const env = { ...envCom(novoDir(), 2), LUMINARIS_HEAVY_MIN_FREE_GB: '6' };
  let livre = 2;
  const avisos = [];
  let entrou = false;
  const p = acquire({ pollMs: 20, noticeMs: 0, env, label: 'tsc', log: (m) => avisos.push(m), livreGb: () => livre })
    .then((r) => { entrou = true; return r; });
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(entrou, false, 'não entra com 2 GB livres e piso de 6');
  assert.equal(holders({ slots: 2, dir: env.LUMINARIS_HEAVY_SLOTS_DIR }).length, 0, 'não segura vaga enquanto espera memória');
  assert.ok(avisos.some((m) => m.includes('2.0 GB') && m.includes('piso 6')), 'diz quanto está livre e o piso');
  livre = 10;
  const release = await p;
  assert.equal(entrou, true);
  release();
});

test('piso 0 desliga a checagem de memória', async () => {
  const env = envCom(novoDir(), 1);
  const release = await acquire({ ...quieto, env, livreGb: () => { throw new Error('não devia medir'); } });
  release();
});
const quieto = { pollMs: 20, log: () => {} };

test('pega vaga e grava PID e rótulo na trava', async () => {
  const env = envCom(novoDir(), 2);
  const release = await acquire({ ...quieto, env, label: 'jest integração' });
  const hs = holders({ slots: 2, dir: env.LUMINARIS_HEAVY_SLOTS_DIR });
  assert.equal(hs.length, 1);
  assert.equal(hs[0].pid, process.pid);
  assert.equal(hs[0].label, 'jest integração');
  release();
  assert.equal(holders({ slots: 2, dir: env.LUMINARIS_HEAVY_SLOTS_DIR }).length, 0);
});

test('sem vaga espera, avisa quem ocupa, e entra quando a vaga é liberada', async () => {
  const dir = novoDir();
  const envA = envCom(dir, 1);
  const envB = envCom(dir, 1);
  const releaseA = await acquire({ ...quieto, env: envA, label: 'next build' });
  const avisos = [];
  let entrou = false;
  const pB = acquire({ pollMs: 20, noticeMs: 0, env: envB, label: 'jest', log: (m) => avisos.push(m) }).then((r) => {
    entrou = true;
    return r;
  });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(entrou, false, 'B não pode entrar com a única vaga ocupada');
  assert.ok(avisos.some((m) => m.includes('ocupadas')), 'avisa que está esperando');
  assert.ok(avisos.some((m) => m.includes('next build') && m.includes(`PID ${process.pid}`)), 'mostra quem ocupa');
  releaseA();
  const releaseB = await pB;
  assert.equal(entrou, true);
  releaseB();
});

test('trava de processo morto é órfã: a vaga é tomada sem esperar', async () => {
  const dir = novoDir();
  const morto = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  const pidMorto = Number(morto.stdout);
  fs.writeFileSync(path.join(dir, 'slot-0.lock'), JSON.stringify({ pid: pidMorto, label: 'velho', cwd: 'x', since: Date.now() }));
  const release = await acquire({ ...quieto, env: envCom(dir, 1), label: 'novo', timeoutMs: 2000 });
  assert.equal(holders({ slots: 1, dir })[0].label, 'novo');
  release();
});

test('trava de processo vivo mas com mais de 6 h é órfã (PID reaproveitado)', async () => {
  const dir = novoDir();
  const velha = { pid: process.pid, label: 'velho', cwd: 'x', since: Date.now() - 7 * 60 * 60_000 };
  fs.writeFileSync(path.join(dir, 'slot-0.lock'), JSON.stringify(velha));
  const release = await acquire({ ...quieto, env: envCom(dir, 1), label: 'novo' });
  assert.equal(holders({ slots: 1, dir })[0].label, 'novo');
  release();
});

test('aafb: vaga solta no meio da leitura não é órfã: não apaga a trava de quem chegou depois', async (t) => {
  const dir = novoDir();
  const trava = path.join(dir, 'slot-0.lock');
  const dono = (label) => fs.writeFileSync(trava, JSON.stringify({ pid: process.pid, label, cwd: 'x', since: Date.now() }));
  dono('quem solta');
  const { readFileSync, rmSync } = fs;
  let soltou = false;
  t.mock.method(fs, 'readFileSync', (arquivo, ...resto) => {
    if (arquivo === trava && !soltou) { soltou = true; rmSync(trava); } // o dono solta entre a criação recusada e a leitura
    return readFileSync(arquivo, ...resto);
  });
  let apagou = false;
  t.mock.method(fs, 'rmSync', (arquivo, ...resto) => {
    if (arquivo === trava) { dono('quem chegou'); apagou = true; } // outro toma a vaga logo antes do apagar
    return rmSync(arquivo, ...resto);
  });
  const release = await acquire({ ...quieto, env: envCom(dir, 1), label: 'eu' });
  t.mock.restoreAll();
  assert.equal(soltou, true);
  assert.equal(apagou, false, 'apagou a trava de outro processo');
  assert.equal(holders({ slots: 1, dir })[0].label, 'eu', 'a vaga solta é tomada na tentativa seguinte');
  release();
});

test('release não apaga a trava de outro processo', async () => {
  const dir = novoDir();
  const release = await acquire({ ...quieto, env: envCom(dir, 1), label: 'meu' });
  const outra = { pid: process.ppid, label: 'outro', cwd: 'x', since: Date.now() };
  fs.writeFileSync(path.join(dir, 'slot-0.lock'), JSON.stringify(outra));
  release();
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'slot-0.lock'), 'utf8')).label, 'outro');
});

test('CI ignora, e quem já está dentro de uma vaga não pede outra', async () => {
  const dir = novoDir();
  await acquire({ ...quieto, env: { ...envCom(dir, 1), CI: 'true' } });
  await acquire({ ...quieto, env: { ...envCom(dir, 1), [HELD_ENV]: '123' } });
  assert.equal(fs.readdirSync(dir).length, 0, 'nenhuma trava criada');
});

test('CLI run: segura a vaga durante o comando e devolve o exit code dele', () => {
  const dir = novoDir();
  const script = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'heavy-slot.cjs');
  const r = spawnSync(
    process.execPath,
    // Argumentos crus, com `>`, `=` e aspas, como a pessoa digitaria: o run tem de citá-los para o shell.
    [script, 'run', '--label', 'prova', '--', process.execPath, '-e', `const n = require("fs").readdirSync(process.argv[1]).length; process.exit(n >= 1 ? 7 : 3)`, dir],
    { encoding: 'utf8', env: { ...process.env, ...envCom(dir, 1), CI: '' } },
  );
  assert.equal(r.status, 7, `a trava existia durante o comando (stderr: ${r.stderr})`);
  assert.equal(fs.readdirSync(dir).length, 0, 'liberada ao terminar');
});

// C-9 (BRIEF HARNESS): o padrão de vagas vem de harness/limits.json. Cópia do script numa árvore temporária, com o
// limits.json de cada caso ao lado (ou nenhum).
function arvore(limites) {
  const raiz = novoDir();
  fs.mkdirSync(path.join(raiz, 'scripts'));
  const script = path.join(raiz, 'scripts', 'heavy-slot.cjs');
  fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'heavy-slot.cjs'), script);
  if (limites !== null) {
    fs.mkdirSync(path.join(raiz, 'harness'));
    fs.writeFileSync(path.join(raiz, 'harness', 'limits.json'), limites);
  }
  const env = { ...process.env, CI: '', LUMINARIS_HEAVY_SLOTS_DIR: novoDir(), LUMINARIS_HEAVY_MIN_FREE_GB: '0' };
  delete env.LUMINARIS_HEAVY_SLOTS;
  delete env[HELD_ENV];
  return (args, extra = {}) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...env, ...extra } });
}

test('C-9: limits.json alterado muda o padrão de vagas, e LUMINARIS_HEAVY_SLOTS continua vencendo', () => {
  const rodar = arvore('{"versao":1,"vagas_pesadas":5}');
  assert.match(rodar(['status']).stdout, /^0\/5 vagas/);
  assert.match(rodar(['status'], { LUMINARIS_HEAVY_SLOTS: '3' }).stdout, /^0\/3 vagas/);
});

test('C-9: limits.json ausente ou inválido falha fechado com 1, sem rodar o comando', () => {
  for (const limites of [null, '{"versao":1}', '{"versao":2,"vagas_pesadas":2}', '{"versao":1,"vagas_pesadas":0}', 'não é json']) {
    const rodar = arvore(limites);
    for (const args of [['status'], ['run', '--', process.execPath, '-e', 'console.log("rodou")']]) {
      const r = rodar(args);
      assert.equal(r.status, 1, `${limites} ${args[0]}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /limits\.json/);
      assert.doesNotMatch(r.stdout, /rodou|vagas ocupadas/);
    }
  }
});

// L-20261204-224440-293a: argumento que o cmd.exe releria num .cmd é recusado antes de pegar vaga.
const { argumentoQueOCmdRele, linhaWin } = createRequire(import.meta.url)('./heavy-slot.cjs');

test('293a: no Windows, aspa dupla, %, ! e quebra de linha para alvo que não é .exe são recusados', () => {
  const bin = novoDir();
  for (const f of ['npx.cmd', 'next.bat', 'ferramenta.exe']) fs.writeFileSync(path.join(bin, f), '');
  const win = { platform: 'win32', env: { Path: bin, PATHEXT: '.COM;.EXE;.BAT;.CMD' }, cwd: novoDir() };
  const ruins = ['a" & echo MARCA & "b', '%PATH%', '!X!', 'a\nb', 'a\r\nb'];
  for (const alvo of ['npx', 'npx.cmd', 'next', 'NPX', path.join(bin, 'npx.cmd'), 'desconhecido']) {
    for (const a of ruins) {
      assert.match(argumentoQueOCmdRele([alvo, '--version', a], win) ?? '', /relê a linha/, `${alvo} ${JSON.stringify(a)}`);
    }
    for (const a of ['tsc', '--noEmit', 'a & b', 'x>y', 'a b', "it's"]) assert.equal(argumentoQueOCmdRele([alvo, a], win), null, `${alvo} ${a}`);
  }
  // .exe e .com recebem uma leitura só, que a linha cita
  // `ferramenta` e `FERRAMENTA` acham `ferramenta.exe` pelo PATHEXT `.EXE`: a busca ignora a caixa, como o Windows,
  // também quando o teste roda num sistema de arquivos que diferencia caixa (o CI em Linux)
  for (const alvo of ['ferramenta', 'FERRAMENTA', 'node.exe', 'C:\\Program Files\\nodejs\\node.exe', 'x.COM']) {
    for (const a of ruins) assert.equal(argumentoQueOCmdRele([alvo, a], win), null, `${alvo} ${JSON.stringify(a)}`);
  }
  // fora do Windows não há cmd.exe: nenhum alvo recusa nenhum argumento
  for (const platform of ['linux', 'darwin']) {
    for (const alvo of ['npx', 'npx.cmd', 'next', 'desconhecido', 'ferramenta']) {
      for (const a of ruins) assert.equal(argumentoQueOCmdRele([alvo, a], { ...win, platform }), null, `${platform} ${alvo} ${JSON.stringify(a)}`);
    }
  }
  // a linha de uma leitura: cada argumento citado e com ^ nos metacaracteres
  assert.equal(linhaWin(['npx', 'a & b', 'x"y']), 'npx ^"a^ ^&^ b^" ^"x\\^"y^"');
});

test('293a: CLI run com o argumento recusado sai 1 sem rodar o comando nem pegar vaga', { skip: process.platform !== 'win32' }, () => {
  const dir = novoDir();
  const bin = novoDir();
  const marca = path.join(novoDir(), 'rodou.txt');
  fs.writeFileSync(path.join(bin, 'falso.cmd'), `@echo rodou> "${marca}"\r\n`);
  const chave = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'heavy-slot.cjs');
  const r = spawnSync(process.execPath, [script, 'run', '--', 'falso', 'a" & echo MARCA & "b'], {
    encoding: 'utf8', env: { ...process.env, ...envCom(dir, 1), CI: '', [chave]: `${bin};${process.env[chave]}` },
  });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /relê a linha/);
  assert.equal(fs.existsSync(marca), false);
  assert.doesNotMatch(r.stdout, /MARCA/);
  assert.equal(fs.readdirSync(dir).length, 0);
});

// L-20261217-000208-ac73: no Windows, criar ou apagar a trava enquanto outro a lê dá EPERM por instantes.
const eperm = () => Object.assign(new Error('operation not permitted'), { code: 'EPERM' });

test('ac73: EPERM uma vez ao criar e ao apagar a trava não derruba o pegar nem o soltar', async (t) => {
  const dir = novoDir();
  const trava = path.join(dir, 'slot-0.lock');
  for (const metodo of ['writeFileSync', 'rmSync']) {
    const original = fs[metodo];
    let falhou = false;
    t.mock.method(fs, metodo, (arquivo, ...resto) => {
      if (arquivo === trava && !falhou) { falhou = true; throw eperm(); }
      return original.call(fs, arquivo, ...resto);
    });
  }
  const release = await acquire({ ...quieto, env: envCom(dir, 1), label: 'eu', timeoutMs: 2000 });
  release();
  t.mock.restoreAll();
  assert.equal(fs.existsSync(trava), false);
});

test('ac73: trava que não dá para ler não é órfã, mesmo antiga', async (t) => {
  const dir = novoDir();
  const trava = path.join(dir, 'slot-0.lock');
  fs.writeFileSync(trava, JSON.stringify({ pid: process.pid, label: 'dono', cwd: 'x', since: Date.now() }));
  fs.utimesSync(trava, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  const ler = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (arquivo, ...resto) => {
    if (arquivo === trava) throw eperm();
    return ler.call(fs, arquivo, ...resto);
  });
  await assert.rejects(acquire({ ...quieto, env: envCom(dir, 1), timeoutMs: 100 }), /sem vaga/);
  t.mock.restoreAll();
  assert.equal(JSON.parse(fs.readFileSync(trava, 'utf8')).label, 'dono');
});

// L-20261217-005804-74ff: dois processos reais largados juntos sobre a trava de um PID morto.
test('74ff: vaga órfã disputada por dois processos fica com um só', async () => {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'heavy-slot.cjs');
  const morto = Number(spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout);
  // cada um avisa que carregou, espera a largada girando (para saírem no mesmo instante) e segura o que pegou
  // até o pai fechar a entrada: o vencedor não morre antes de o outro responder, seja qual for a carga da máquina
  const codigo = `
    const fs = require('node:fs');
    const { acquire } = require(${JSON.stringify(script)});
    fs.writeFileSync(process.env.LARGADA + '.' + process.pid, '');
    while (!fs.existsSync(process.env.LARGADA)) {}
    acquire({ pollMs: 20, timeoutMs: 500, log: () => {} }).then(
      () => { process.stdout.write('pegou'); process.stdin.resume(); },
      () => process.stdout.write('esperou'));`;
  for (let rodada = 0; rodada < 40; rodada++) {
    const dir = novoDir();
    const largada = path.join(novoDir(), 'ja');
    fs.writeFileSync(path.join(dir, 'slot-0.lock'), JSON.stringify({ pid: morto, label: 'velho', cwd: 'x', since: Date.now() }));
    const env = { ...process.env, ...envCom(dir, 1), CI: '', [HELD_ENV]: '', LARGADA: largada };
    const filhos = [0, 1].map(() => {
      const filho = spawn(process.execPath, ['-e', codigo], { env });
      let saida = '';
      const respondeu = new Promise((r) => {
        filho.stdout.on('data', (d) => { saida += d; r(); });
        filho.on('close', () => r());
      });
      return { filho, respondeu, fim: new Promise((r) => filho.on('close', () => r(saida))) };
    });
    while (fs.readdirSync(path.dirname(largada)).length < 2) await new Promise((r) => setTimeout(r, 5));
    fs.writeFileSync(largada, '');
    await Promise.all(filhos.map((f) => f.respondeu));
    for (const { filho } of filhos) filho.stdin.end();
    assert.deepEqual((await Promise.all(filhos.map((f) => f.fim))).sort(), ['esperou', 'pegou'], `rodada ${rodada}`);
  }
});

// L-20261217-005805-eb34: a ordem de busca do alvoWin.
test('eb34: a pasta atual vale antes do PATH, e nome com extensão não ganha outra', () => {
  const cwd = novoDir();
  const bin = novoDir();
  fs.writeFileSync(path.join(cwd, 'ferramenta.cmd'), '');
  for (const f of ['ferramenta.exe', 'outra.exe.cmd']) fs.writeFileSync(path.join(bin, f), '');
  const win = { platform: 'win32', env: { Path: bin, PATHEXT: '.COM;.EXE;.BAT;.CMD' }, cwd };
  assert.match(argumentoQueOCmdRele(['ferramenta', '%X%'], win) ?? '', /ferramenta\.cmd não é \.exe/);
  assert.equal(argumentoQueOCmdRele(['outra.exe', '%X%'], win), null);
});
