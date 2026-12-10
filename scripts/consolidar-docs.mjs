#!/usr/bin/env node
// Consolida N PRs abertos de uma vez (nó GOV-FILA-DOCS): simula a junção de todos sobre a base,
// resolve sozinho os conflitos mecânicos e escreve os arquivos limpos + um relatório numa pasta.
// Uso: node scripts/consolidar-docs.mjs --prs 1539,1540 [--base origin/main] [--out <tmpdir>/consolidado] [--files a,b]
//      node scripts/consolidar-docs.mjs --refs ramoA,ramoB ...   (refs locais; teste/offline)
// Não mexe em ramo, índice nem worktree: só lê o git (e busca pull/N/head em refs/consolidar/N) e escreve em --out.
// Regras de resolução (FILA-DE-PR-DOCS.md, regras 6 e 7):
//   uniao   — os dois lados só acrescentaram linhas no mesmo ponto → mantém as duas; só some o trecho em que o fim
//             de um lado é igual ao começo do outro (nunca se filtra linha solta: perderia linha em branco e cerca)
//   versao  — os dois lados mudaram `VERSAO = N` → max(ours, theirs) + 1
//   pendente — qualquer outro caso: fica com marcadores <<<<<<< e vai para o relatório (decisão humana)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RE_VERSAO = /^(\s*(?:export\s+)?(?:const|let|var)\s+VERSAO\s*=\s*)(\d+)(.*)$/;

const RE_CERCA = /^\s*(```|~~~)/;

// Quantas linhas do começo de `theirs` já são o fim de `ours`. Número ímpar de cercas no trecho não vale:
// seria a cerca que fecha um lado confundida com a que abre o outro.
function sobreposicao(ours, theirs) {
  for (let k = Math.min(ours.length, theirs.length); k > 0; k--) {
    const trecho = theirs.slice(0, k);
    if (trecho.every((l, i) => l === ours[ours.length - k + i])
      && trecho.filter((l) => RE_CERCA.test(l)).length % 2 === 0) return k;
  }
  return 0;
}

// texto com marcadores diff3 (git merge-file --diff3) → { texto, auto: [{tipo}], pendentes }
export function resolverConflitos(texto) {
  const linhas = texto.split('\n');
  const out = [];
  const auto = [];
  let pendentes = 0;
  for (let i = 0; i < linhas.length; i++) {
    if (!linhas[i].startsWith('<<<<<<< ')) {
      out.push(linhas[i]);
      continue;
    }
    const ours = [], base = [], theirs = [];
    let alvo = ours;
    let j = i + 1;
    for (; j < linhas.length; j++) {
      const l = linhas[j];
      if (l.startsWith('||||||| ')) alvo = base;
      else if (l === '=======' || l === '=======\r') alvo = theirs;
      else if (l.startsWith('>>>>>>> ')) break;
      else alvo.push(l);
    }
    const bloco = linhas.slice(i, j + 1);
    i = j;
    const vo = ours.length === 1 && ours[0].match(RE_VERSAO);
    const vt = theirs.length === 1 && theirs[0].match(RE_VERSAO);
    if (vo && vt) {
      out.push(`${vo[1]}${Math.max(Number(vo[2]), Number(vt[2])) + 1}${vo[3]}`);
      auto.push({ tipo: 'versao' });
    } else if (base.length === 0) {
      out.push(...ours, ...theirs.slice(sobreposicao(ours, theirs)));
      auto.push({ tipo: 'uniao' });
    } else {
      out.push(...bloco);
      pendentes++;
    }
  }
  return { texto: out.join('\n'), auto, pendentes };
}

function versaoDe(texto) {
  for (const l of (texto ?? '').split('\n')) {
    const m = l.match(RE_VERSAO);
    if (m) return Number(m[2]);
  }
  return null;
}

// Os dois lados subiram VERSAO a partir da mesma base: mesmo que o valor seja igual (o git junta limpo),
// são duas mudanças → max + 1. Muta `res`.
export function ajustarVersao(res, ours, anc, theirs) {
  const [vo, va, vt] = [versaoDe(ours), versaoDe(anc), versaoDe(theirs)];
  if (vo === null || va === null || vt === null || vo === va || vt === va) return;
  const alvo = Math.max(vo, vt) + 1;
  if (versaoDe(res.texto) === alvo) return; // resolverConflitos já fez
  let feito = false;
  res.texto = res.texto.split('\n').map((l) => {
    const m = !feito && l.match(RE_VERSAO);
    if (!m) return l;
    feito = true;
    return `${m[1]}${alvo}${m[3]}`;
  }).join('\n');
  if (feito) res.auto.push({ tipo: 'versao' });
}

function git(args, opts = {}) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
}
// Texto do arquivo na ref; null só quando o arquivo não existe lá. Qualquer outra falha do git lança erro, para não
// virar "apagado". Binário ou fora de UTF-8 volta com '\0' na frente: compara por igualdade, mas nunca é gravado.
export function conteudo(cwd, ref, arquivo) {
  const opts = { cwd, maxBuffer: 256 * 1024 * 1024 };
  const r = spawnSync('git', ['cat-file', 'blob', `${ref}:${arquivo}`], opts);
  if (r.status !== 0) {
    const t = spawnSync('git', ['ls-tree', '-z', '--full-tree', ref, '--', arquivo], opts);
    if (t.status !== 0 || t.stdout.length) throw new Error(`git cat-file falhou em ${ref}:${arquivo}: ${r.stderr ?? r.error}`);
    return null;
  }
  try {
    const texto = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(r.stdout);
    if (!texto.includes('\0')) return texto;
  } catch { /* fora de UTF-8 */ }
  return `\0${r.stdout.toString('latin1')}`;
}

// Junta cada ref, em ordem, sobre o acumulado. Devolve { arquivos: Map(path → texto|null), relatorio: [...] }
export function consolidar({ cwd, base, refs, files }) {
  const acumulado = new Map(); // path → texto atual (null = apagado)
  const travados = new Map(); // path → PR que deixou pendente
  const relatorio = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-'));
  try {
    for (const { nome, ref } of refs) {
      const mb = git(['merge-base', base, ref], { cwd }).trim();
      const mudados = git(['diff', '--name-only', '--no-renames', '-z', mb, ref], { cwd }).split('\0').filter(Boolean)
        .filter((f) => !files || files.includes(f));
      for (const arquivo of mudados) {
        const ours = acumulado.has(arquivo) ? acumulado.get(arquivo) : conteudo(cwd, base, arquivo);
        const anc = conteudo(cwd, mb, arquivo);
        const theirs = conteudo(cwd, ref, arquivo);
        const linha = { pr: nome, arquivo, uniao: 0, versao: 0, pendentes: 0, nota: '' };
        if (travados.has(arquivo)) {
          // não junta por cima de marcadores: aninha conflito e conta em dobro
          linha.nota = `não juntado: pendente anterior em ${travados.get(arquivo)}`;
          relatorio.push(linha);
          continue;
        }
        if (theirs !== null && [ours, anc, theirs].some((t) => t?.includes('\0'))) {
          linha.pendentes = 1; linha.nota = 'binário ou fora de UTF-8'; travados.set(arquivo, nome);
          relatorio.push(linha);
          continue;
        }
        if (theirs === null || ours === null) {
          // apagado de um lado: só é limpo se o outro lado não mudou
          if (ours === anc) {
            acumulado.set(arquivo, theirs);
            if (theirs === null) linha.nota = 'apagado';
          }
          else if (theirs !== anc) { linha.pendentes = 1; linha.nota = 'apagado de um lado e mudado no outro'; travados.set(arquivo, nome); }
          relatorio.push(linha);
          continue;
        }
        const [fo, fb, ft] = ['ours', 'base', 'theirs'].map((n) => path.join(tmp, n));
        fs.writeFileSync(fo, ours); fs.writeFileSync(fb, anc ?? ''); fs.writeFileSync(ft, theirs);
        const r = spawnSync('git', ['merge-file', '-p', '--diff3', '-L', 'acumulado', '-L', 'base', '-L', nome, fo, fb, ft],
          { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
        if (r.status < 0 || r.status > 127 || r.error) throw new Error(`git merge-file falhou em ${arquivo}: ${r.stderr}`);
        const res = r.status === 0 ? { texto: r.stdout, auto: [], pendentes: 0 } : resolverConflitos(r.stdout);
        ajustarVersao(res, ours, anc, theirs);
        linha.uniao = res.auto.filter((a) => a.tipo === 'uniao').length;
        linha.versao = res.auto.filter((a) => a.tipo === 'versao').length;
        linha.pendentes = res.pendentes;
        acumulado.set(arquivo, res.texto);
        if (res.pendentes) travados.set(arquivo, nome);
        relatorio.push(linha);
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { arquivos: acumulado, relatorio };
}

export function formatarRelatorio({ base, refs, relatorio }) {
  const pend = relatorio.reduce((s, l) => s + l.pendentes, 0);
  const auto = relatorio.reduce((s, l) => s + l.uniao + l.versao, 0);
  const cab = [
    `# Consolidação de ${refs.map((r) => r.nome).join(', ')} sobre ${base}`,
    '',
    `Conflitos resolvidos sozinhos: ${auto} · pendentes (decisão humana): ${pend}`,
    pend ? 'Estado: PENDENTE — procure `<<<<<<<` nos arquivos listados abaixo.' : 'Estado: LIMPO',
    '',
    '| PR | Arquivo | União | VERSAO | Pendentes | Nota |',
    '|---|---|---|---|---|---|',
  ];
  const corpo = relatorio
    .filter((l) => l.uniao || l.versao || l.pendentes || l.nota)
    .map((l) => `| ${l.pr} | \`${l.arquivo}\` | ${l.uniao} | ${l.versao} | ${l.pendentes} | ${l.nota} |`);
  return [...cab, ...(corpo.length ? corpo : ['| — | sem conflito | 0 | 0 | 0 | |'])].join('\n') + '\n';
}

function arg(argv, nome, padrao) {
  const i = argv.indexOf(nome);
  return i >= 0 ? argv[i + 1] : padrao;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const argv = process.argv.slice(2);
  const cwd = process.cwd();
  const base = arg(argv, '--base', 'origin/main');
  const out = path.resolve(arg(argv, '--out', path.join(os.tmpdir(), 'consolidado')));
  const files = arg(argv, '--files') ? arg(argv, '--files').split(',') : null;
  let refs;
  if (arg(argv, '--prs')) {
    const nums = arg(argv, '--prs').split(',').map(Number).sort((a, b) => a - b);
    git(['fetch', '-q', 'origin', ...nums.map((n) => `+pull/${n}/head:refs/consolidar/${n}`)], { cwd });
    refs = nums.map((n) => ({ nome: `#${n}`, ref: `refs/consolidar/${n}` }));
  } else if (arg(argv, '--refs')) {
    refs = arg(argv, '--refs').split(',').map((r) => ({ nome: r, ref: r }));
  } else {
    console.error('uso: --prs 1,2 | --refs a,b [--base origin/main] [--out dir] [--files a,b]');
    process.exit(2);
  }
  const { arquivos, relatorio } = consolidar({ cwd, base, refs, files });
  fs.mkdirSync(out, { recursive: true });
  for (const [arquivo, texto] of arquivos) {
    const destino = path.join(out, arquivo);
    if (texto === null) { fs.rmSync(destino, { force: true }); continue; }
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, texto);
  }
  const rel = formatarRelatorio({ base, refs, relatorio });
  fs.writeFileSync(path.join(out, 'RELATORIO.md'), rel);
  console.log(rel);
  process.exit(relatorio.some((l) => l.pendentes) ? 1 : 0);
}
