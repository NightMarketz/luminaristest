#!/usr/bin/env node
// Trava de worktrees órfãs (BRIEF HARNESS, fase E-3 item 8; I1, condição (b) do B2). SÓ LEITURA: não remove nem altera
// nada; imprime o que fazer. Listar paradas, sem reprovar, continua sendo do worktrees-paradas.mjs.
//   node scripts/worktrees-orfas.mjs [--gate] [--md <arquivo>] [--alvo origin/main] [--prs <json>]
//        [--orfa-horas 48] [--suja-horas 72] [--recente-horas 24] [--max-total 40] [--max-seguras 5]
// --gate: sai 1 se houver órfã (commits sem PR) parada há mais de --orfa-horas, suja há mais de --suja-horas, podável,
// mais de --max-seguras removíveis ou mais de --max-total worktrees. Sai 2 se não deu para medir (git ou gh).
// Os caminhos vêm do `git worktree list`: o script roda de qualquer worktree do repositório.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.lastIndexOf(`--${n}`) + 1] : d); // a última vence
const num = (n, d) => {
  const v = Number(opt(n, d));
  if (!Number.isFinite(v) || v < 0) throw new Error(`--${n} exige um número`);
  return v;
};
const GERADOS = /^governance\/coverage-auto\.md$/;

const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
const tenta = (cwd, ...a) => {
  try { return git(cwd, ...a).trim(); } catch { return null; }
};

function listar(cwd) {
  return git(cwd, 'worktree', 'list', '--porcelain').split(/\r?\n\r?\n/).filter(Boolean).map((bloco) => {
    const w = {};
    for (const l of bloco.split(/\r?\n/)) {
      const [k, ...v] = l.split(' ');
      w[k] = v.join(' ') || true;
    }
    return w;
  });
}

export function classificar(w, { alvo, integracoes, prs, recenteH, agora }) {
  const caminho = w.worktree;
  const branch = typeof w.branch === 'string' ? w.branch.replace('refs/heads/', '') : null;
  const r = { caminho, branch, head: String(w.HEAD).slice(0, 9) };
  if (w.prunable || !existsSync(caminho)) return { ...r, cat: 'prunavel' };
  const linhas = git(caminho, 'status', '--porcelain').split('\n').filter(Boolean);
  r.sujo = linhas.filter((l) => !GERADOS.test(l.slice(3).trim())).length;
  const ahead = Number(git(caminho, 'rev-list', '--count', `${alvo}..HEAD`));
  const indice = join(git(caminho, 'rev-parse', '--absolute-git-dir').trim(), 'index');
  const tIndice = existsSync(indice) ? statSync(indice).mtimeMs : 0;
  const tCommit = Number(git(caminho, 'log', '-1', '--format=%ct')) * 1000;
  r.ociosoH = Math.round((agora - Math.max(tIndice, tCommit)) / 36e5);
  const meus = prs.filter((p) => (branch && p.headRefName === branch) || p.headRefOid === w.HEAD);
  r.prAberto = meus.filter((p) => p.state === 'OPEN').map((p) => p.number);
  // squash não deixa ancestral: o conteúdo tocado igual ao do destino conta como integrado
  const igualEm = (ref) => {
    if (tenta(caminho, 'merge-base', '--is-ancestor', 'HEAD', ref) !== null) return true;
    const tocados = (tenta(caminho, 'diff', '--name-only', `${ref}...HEAD`) ?? '').split('\n').filter(Boolean);
    return tocados.length > 0 && tocados.length <= 300
      && tocados.every((f) => tenta(caminho, 'rev-parse', '--verify', '-q', `HEAD:${f}`) === tenta(caminho, 'rev-parse', '--verify', '-q', `${ref}:${f}`));
  };
  const integrada = ahead === 0 || meus.some((p) => p.state === 'MERGED' && p.headRefOid === w.HEAD) || [alvo, ...integracoes].some(igualEm);
  if (r.prAberto.length) r.cat = 'pr-aberto';
  else if (linhas.length && r.sujo) r.cat = 'suja';
  else if (!integrada) r.cat = 'orfa-commits';
  else r.cat = r.ociosoH >= recenteH ? 'segura-remover' : 'recente-limpa';
  return r;
}

export function julgar(lista, total, { orfaH, sujaH, maxTotal, maxSeguras }) {
  const de = (c) => lista.filter((r) => r.cat === c);
  const orfas = de('orfa-commits').filter((r) => r.ociosoH >= orfaH).length;
  const sujas = de('suja').filter((r) => r.ociosoH >= sujaH).length;
  return [
    orfas && `${orfas} órfã(s) com commits sem PR paradas há mais de ${orfaH}h`,
    sujas && `${sujas} suja(s) paradas há mais de ${sujaH}h`,
    de('segura-remover').length > maxSeguras && `${de('segura-remover').length} worktrees removíveis acumuladas (limite ${maxSeguras})`,
    de('prunavel').length && `${de('prunavel').length} worktree(s) podável(is)`,
    total > maxTotal && `${total} worktrees no total (limite ${maxTotal})`,
  ].filter(Boolean);
}

const COMO = {
  prunavel: () => 'git worktree prune',
  'segura-remover': (r) => `git worktree remove "${r.caminho}"`,
  'orfa-commits': (r) => `publicar: git -C "${r.caminho}" push -u origin HEAD:${r.branch ?? `recupera/${r.head}`} && gh pr create — ou descartar`,
  suja: (r) => `git -C "${r.caminho}" status (commitar ou descartar)`,
  'pr-aberto': (r) => `acompanhar o PR #${r.prAberto[0]}`,
  'recente-limpa': () => 'aguardar',
};

export function markdown(lista, total, falhas) {
  const linhas = ['# Worktrees: como resolver', '', `Total: ${total} (com a principal).`, '', falhas.length ? `**Gate: FALHA** — ${falhas.join('; ')}` : '**Gate: ok**', ''];
  for (const cat of Object.keys(COMO)) {
    const g = lista.filter((r) => r.cat === cat);
    if (g.length) linhas.push(`## ${cat} (${g.length})`, '', ...g.map((r) => `- \`${r.branch ?? r.head}\`: ${COMO[cat](r)}`), '');
  }
  return linhas.join('\n');
}

function main() {
  const cwd = process.cwd();
  const [principal, ...outras] = listar(cwd);
  const prs = opt('prs')
    ? JSON.parse(readFileSync(opt('prs'), 'utf8'))
    : JSON.parse(execFileSync('gh', ['pr', 'list', '--state', 'all', '--limit', '1500', '--json', 'number,state,headRefName,headRefOid'], { cwd: principal.worktree, encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 26 }));
  const alvo = opt('alvo', 'origin/main');
  git(cwd, 'rev-parse', '--verify', `${alvo}^{commit}`);
  const integracoes = git(cwd, 'for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/integration/').split('\n').filter(Boolean);
  const recenteH = num('recente-horas', 24);
  const lista = outras.map((w) => classificar(w, { alvo, integracoes, prs, recenteH, agora: Date.now() }));
  const total = lista.length + 1;
  const falhas = julgar(lista, total, { orfaH: num('orfa-horas', 48), sujaH: num('suja-horas', 72), maxTotal: num('max-total', 40), maxSeguras: num('max-seguras', 5) });
  if (opt('md')) writeFileSync(opt('md'), markdown(lista, total, falhas));
  const contagem = Object.keys(COMO).map((c) => `${c} ${lista.filter((r) => r.cat === c).length}`).join(', ');
  console.log(`worktrees: ${total} (${contagem})`);
  for (const f of falhas) console.log(`FAIL ${f}`);
  return args.includes('--gate') && falhas.length ? 1 : 0;
}

if (process.argv[1]?.endsWith('worktrees-orfas.mjs')) {
  try {
    process.exitCode = main();
  } catch (e) {
    console.error(`worktrees-orfas: não deu para medir: ${e.message}`);
    process.exitCode = 2;
  }
}
