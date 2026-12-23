#!/usr/bin/env node
// Dependências de worktree por depósito compartilhado (dono, chat, 2026-11-04: "criar isso como politica do projeto").
// Medido em 03–04/11: 27 `npm ci` em 24 h, um por worktree nova, e 101 worktrees com node_modules próprio. Aqui cada
// versão do lockfile da raiz instala UMA vez em `<depósito>/ws-<sha1>`, e a worktree ganha junções para lá.
// Desde o PR-3 do MONOREPO-WORKSPACES (dono, chat, 2026-11-04: "Executa o PR-3") o repo é um workspace npm: um
// `package-lock.json` só, na raiz. O `node_modules` da raiz tem o server e o que os dois apps compartilham; o
// `my-app/node_modules` tem o que o my-app resolve em versão diferente (o mesmo vale para `harness/node_modules`).
// Essas pastas viram junção.
// O cliente Prisma não é compartilhado: sai em `server/generated/prisma` da própria worktree (`prisma generate`).
// No fim, se faltam `server/.env` e `my-app/.env.local`, gera os dois sintéticos (harness/env/gerar-sintetico.mjs).
// O hash de cada um fica no git-dir da worktree: o `--remover` só trata como descartável o que continua igual.
//
// Uso (na raiz da worktree):  node scripts/worktree-deps.mjs
// Argumentos `server`/`my-app` de antes são aceitos e ignorados: o workspace instala inteiro.
// Depósito: $LUMINARIS_DEPS_STORE ou ~/.luminaris-deps. Apagar o depósito é seguro: a próxima chamada reinstala.
// Para remover uma worktree: `node scripts/worktree-deps.mjs --remover <pasta>`, a partir de outra pasta do repositório.
// Ele tira as junções sem seguir o destino, roda `git worktree remove` sem --force e não apaga arquivo seu. Nunca
// `rm -rf`, que pode seguir a junção para o depósito.
// Não rode `npm ci` na worktree com as junções no lugar: ele apaga o `node_modules`, que é o do depósito.
import { createHash } from 'node:crypto';
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.cwd();
const store = process.env.LUMINARIS_DEPS_STORE || path.join(os.homedir(), '.luminaris-deps');
// O que o `npm ci` do depósito precisa: o lockfile, os manifestos do workspace e o schema (o postinstall do server roda
// `prisma generate`).
const ARQUIVOS = ['package.json', 'package-lock.json', 'server/package.json', 'my-app/package.json', 'harness/package.json', 'server/prisma/schema.prisma'];
// Sem --legacy-peer-deps: com o lockfile da raiz o "Missing: openapi-types" do #949 não aparece (BRIEF §0.5, passo 1).
const NPM_CI = 'npm ci --no-audit --no-fund';
// Junções da worktree para o depósito. `server/node_modules` fica vazio (o server inteiro está na raiz), mas existe para
// que um `node_modules` ausente continue significando "worktree sem dependências".
const PASTAS = ['node_modules', 'my-app/node_modules', 'server/node_modules', 'harness/node_modules'];
const SINTETICOS = ['server/.env', 'my-app/.env.local'];
// Fica no git-dir da própria worktree: não é versionado e some junto com ela.
const REGISTRO = 'luminaris-env-sintetico.json';
const sha256 = (arquivo) => createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex');
const arquivoComum = (arquivo) => fs.lstatSync(arquivo, { throwIfNoEntry: false })?.isFile() === true;
const gitDir = (pasta) =>
  execFileSync('git', ['-C', pasta, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// Sintético intocado: há registro legível e o arquivo tem o mesmo hash. Na dúvida (sem registro, registro ilegível,
// link), não é descartável.
function sinteticoIntacto(wt, rel) {
  try {
    const registro = path.join(gitDir(wt), REGISTRO);
    const arquivo = path.join(wt, rel);
    if (!arquivoComum(registro) || !arquivoComum(arquivo)) return false;
    return JSON.parse(fs.readFileSync(registro, 'utf8'))[rel] === sha256(arquivo);
  } catch {
    return false;
  }
}

// Saída de worktree (L-20261203-053422-fdb0). `git worktree remove` não apaga as junções e deixa a pasta para trás; aqui
// os links saem primeiro (só o link, o destino não é seguido), o git remove sem --force e, do que sobrar, só pasta vazia.
// Como o git apaga sem aviso o que é ignorado, ignorado fora desta lista (um .env, um banco local) também para tudo.
const DESCARTAVEL = /^server\/generated\/|^docs\/plano\/_(ANCORAS|INDEX)\.md$|(^|\/)(dist|\.next|coverage)\/$|\.tsbuildinfo$|(^|\/)next-env\.d\.ts$/;

function apagarVazias(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) apagarVazias(path.join(dir, e.name));
  if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
}

function remover(alvo) {
  if (!alvo) throw new Error('uso: node scripts/worktree-deps.mjs --remover <pasta da worktree>');
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const real = (p) => (fs.existsSync(p) ? fs.realpathSync.native(p) : path.resolve(p));
  const wt = real(alvo);
  // a 1ª entrada da lista é o checkout principal
  const linkadas = git('worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree '))
    .slice(1).map((l) => real(l.slice('worktree '.length)));
  if (!linkadas.includes(wt)) throw new Error(`${wt} não é uma worktree ligada deste repositório`);

  const juncoes = PASTAS.map((p) => ({ rel: p, link: path.join(wt, p) }))
    .filter(({ link }) => fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink())
    .map((j) => ({ ...j, destino: fs.readlinkSync(j.link) }));
  const sobra = git('-C', wt, 'status', '--porcelain', '-z', '--ignored', '--untracked-files=normal').split('\0')
    .filter(Boolean)
    .filter((l) => {
      const [marca, nome] = [l.slice(0, 2), l.slice(3)];
      if (marca !== '??' && marca !== '!!') return true;
      if (juncoes.some((j) => nome.replace(/\/$/, '') === j.rel || nome.startsWith(`${j.rel}/`))) return false;
      if (marca === '!!' && SINTETICOS.includes(nome) && sinteticoIntacto(wt, nome)) return false;
      return !(marca === '!!' && DESCARTAVEL.test(nome));
    });
  if (sobra.length) throw new Error(`nada foi removido; há arquivo não salvo ou inesperado em ${wt}:\n${sobra.join('\n')}`);

  for (const { link } of juncoes) fs.unlinkSync(link);
  try {
    git('worktree', 'remove', wt);
  } catch (e) {
    for (const { link, destino } of juncoes) {
      if (fs.existsSync(path.dirname(link)) && !fs.existsSync(link)) fs.symlinkSync(destino, link, 'junction');
    }
    throw new Error(`o git recusou a remoção de ${wt}: ${String(e.stderr || e.message).trim()}`);
  }
  if (fs.existsSync(wt)) apagarVazias(wt);
  if (fs.existsSync(wt)) throw new Error(`worktree desregistrada, mas sobrou conteúdo em ${wt}: confira à mão`);
  console.log(`removida: ${wt}`);
}

if (process.argv[2] === '--remover') {
  try {
    remover(process.argv[3]);
    process.exit(0);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

// A chave junta o lockfile, os manifestos e o comando: o `allowScripts` (npm 11) mora no package.json da raiz, e a flag
// muda o que entra no node_modules.
const chave = (cmd, ...fs_) =>
  createHash('sha1').update([cmd, ...fs_.map((f) => fs.readFileSync(f))].join('\0')).digest('hex').slice(0, 12);
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

function isJunctionTo(link, target) {
  try {
    return fs.lstatSync(link).isSymbolicLink() && path.resolve(fs.realpathSync(link)) === path.resolve(target);
  } catch {
    return false;
  }
}

// Duas sessões pedindo o mesmo lockfile ao mesmo tempo: a segunda espera a primeira (mkdir é atômico).
function withLock(dir, fn) {
  const lock = `${dir}.lock`;
  const deadline = Date.now() + 15 * 60_000;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (Date.now() > deadline) throw new Error(`trava antiga em ${lock}: apague-a se nenhuma instalação estiver rodando`);
      execSync(process.platform === 'win32' ? 'ping -n 6 127.0.0.1 >nul' : 'sleep 5');
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

// `.env` sintético (D4 de D-2026-12-02-LINHA-DETERMINISTICA; BRIEF HARNESS fase D, item 9): só quando faltam os dois
// destinos e o gerador existe. O `lstat` pergunta se existem, sem ler (link quebrado conta como existente). Nada aqui
// muda o exit code das dependências: o que der errado vira uma linha de aviso.
function ambienteSintetico() {
  const gerador = 'harness/env/gerar-sintetico.mjs';
  const aviso = (motivo) => console.log(`AVISO: .env sintético não gerado: ${String(motivo).trim().split(/\r?\n/)[0]}`);
  try {
    const existe = (rel) => fs.lstatSync(path.join(root, rel), { throwIfNoEntry: false }) !== undefined;
    const faltam = SINTETICOS.filter((d) => !existe(d));
    if (faltam.length === 0) return;
    if (faltam.length < SINTETICOS.length) return aviso(`falta só ${faltam[0]}, e o gerador só roda quando faltam os dois`);
    if (!existe(gerador)) return;
    const r = spawnSync(process.execPath, [path.join(root, gerador), '--raiz', root], { encoding: 'utf8' });
    if (r.status !== 0) return aviso(`o gerador saiu com ${r.status}: ${r.stdout || r.stderr || r.error?.message}`);
    process.stdout.write(r.stdout);
    registrarSinteticos();
  } catch (e) {
    aviso(e.message);
  }
}

// Só chamado logo depois de o gerador criar os dois: arquivo que já existia nunca ganha registro.
function registrarSinteticos() {
  try {
    const hashes = Object.fromEntries(SINTETICOS.map((rel) => [rel, sha256(path.join(root, rel))]));
    const destino = path.join(gitDir(root), REGISTRO);
    fs.rmSync(destino, { force: true });
    fs.writeFileSync(destino, JSON.stringify(hashes), { flag: 'wx' });
  } catch {
    console.log('AVISO: sem registro dos .env sintéticos; o --remover vai pedir para apagá-los à mão.');
  }
}

if (!fs.existsSync(path.join(root, 'package-lock.json'))) throw new Error('package-lock.json não existe: rode na raiz da worktree');
const entry = path.join(store, `ws-${chave(NPM_CI, ...ARQUIVOS.slice(0, -1).map((f) => path.join(root, f)))}`);

if (PASTAS.every((p) => isJunctionTo(path.join(root, p), path.join(entry, p)))) {
  console.log(`workspace: já aponta para ${entry}`);
} else {
  withLock(entry, () => {
    if (fs.existsSync(path.join(entry, '.ok'))) return;
    fs.rmSync(entry, { recursive: true, force: true });
    for (const f of ARQUIVOS) {
      fs.mkdirSync(path.dirname(path.join(entry, f)), { recursive: true });
      fs.copyFileSync(path.join(root, f), path.join(entry, f));
    }
    console.log(`workspace: instalando lockfile novo no depósito ${entry}`);
    // Os scripts de instalação rodam só para os pacotes do `allowScripts` da raiz.
    run(NPM_CI, entry);
    for (const p of PASTAS) fs.mkdirSync(path.join(entry, p), { recursive: true });
    fs.writeFileSync(path.join(entry, '.ok'), new Date().toISOString());
  });
  for (const p of PASTAS) {
    const nm = path.join(root, p);
    if (isJunctionTo(nm, path.join(entry, p))) continue;
    // Junção para outra entrada (lockfile ou comando mudou): troca só o link, o depósito antigo fica.
    if (fs.lstatSync(nm, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(nm);
    if (fs.existsSync(nm)) {
      // node_modules real de antes (npm ci local): não apaga sozinho, só avisa.
      console.log(`${p}: já é uma pasta própria; para usar o depósito, apague-a e rode de novo`);
      continue;
    }
    fs.symlinkSync(path.join(entry, p), nm, 'junction');
    console.log(`${p} → ${path.join(entry, p)}`);
  }
}
run('npx prisma generate', path.join(root, 'server'));
ambienteSintetico();
