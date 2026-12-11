#!/usr/bin/env node
// Consolida N PRs abertos de uma vez (nó GOV-FILA-DOCS): simula a junção de todos sobre a base,
// resolve sozinho os conflitos mecânicos e escreve os arquivos limpos + um relatório numa pasta.
// Uso: node scripts/consolidar-docs.mjs --prs 1539,1540 [--base origin/main] [--out pasta] [--files a,b]
//      node scripts/consolidar-docs.mjs --refs ramoA,ramoB ...   (refs locais; teste/offline)
// Não mexe em ramo, índice nem worktree: só lê o git (busca pull/N/head em refs/consolidar/N, apagadas na saída) e escreve em --out.
// Regras de resolução (FILA-DE-PR-DOCS.md, regras 6 e 7):
//   uniao   — em .md, os dois lados só acrescentaram itens do mesmo tipo ou seções irmãs → mantém os dois; ver `unir`
//   versao  — os dois lados mudaram só o número de `VERSAO = N` → max(ours, theirs) + 1
//   pendente — qualquer outro caso: vai para o relatório (decisão humana); conflito de texto fica com marcadores <<<<<<<
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RE_VERSAO = /^(\s*(?:export\s+)?(?:const|let|var)\s+VERSAO\s*=\s*)(\d+)([\s\S]*)$/;

const vazia = (l) => l.trim() === '';
// Linha que se repete por natureza e não prova duplicata: vazia, `---`, cerca de código, `|---|`.
const estrutural = (l) => !/[\p{L}\p{N}]/u.test(l) || /^\s*(```|~~~)/.test(l);
// Linha que vale sozinha (coluna 0): item com marcador, item numerado ou linha de tabela.
const tipoAvulsa = (l) => {
  if (estrutural(l)) return null;
  return /^[-*+] /.test(l) ? 'marcador' : /^\d+[.)] /.test(l) ? 'numerado' : l.startsWith('|') ? 'tabela' : null;
};
// `recuado`: aceita também 1 a 3 espaços antes do `#`, que o Markdown ainda lê como título.
const nivelTitulo = (l, recuado = false) => l.match(recuado ? /^ {0,3}(#{1,6})(?:\s|$)/ : /^(#{1,6})(?:\s|$)/)?.[1].length ?? 0;
const semCaixa = (l) => l.replace(/^([-*+]|\d+[.)]) \[[ xX]\] /, '$1 ').trimEnd();
const primeiraCelula = (l) => l.split('|')[1].trim();

// Lê um trecho de Markdown. `aberto`: termina dentro de cerca, comentário ou frontmatter, ou não dá para ter certeza
// (cerca em item, citação ou recuo; `<!--` no meio da linha; `<pre>`). `niveis`: títulos que aparecem fora deles.
function ler(linhas, inicioDoArquivo = false) {
  let cerca = null, comentario = false, duvida = false;
  let cabecalho = inicioDoArquivo && linhas.length > 0 && linhas[0].replace(/^\uFEFF/, '').trimEnd() === '---';
  const niveis = [];
  linhas.forEach((bruta, i) => {
    const l = i === 0 ? bruta.replace(/^\uFEFF/, '') : bruta;
    if (cabecalho) {
      if (/^\s*(`{3}|~{3})/.test(l)) duvida = true;
      if (i > 0 && l.trimEnd() === '---') cabecalho = false;
      return;
    }
    if (cerca) {
      const f = l.match(/^ {0,3}(`{3,}|~{3,})\s*$/)?.[1];
      if (f && f[0] === cerca[0] && f.length >= cerca.length) cerca = null;
      return;
    }
    if (comentario) {
      if (!l.includes('-->')) return;
      comentario = false;
      if (l.lastIndexOf('<!--') > l.lastIndexOf('-->')) duvida = true;
      return;
    }
    const abre = l.match(/^(?:(`{3,})[^`]*|(~{3,}).*)$/);
    if (abre) { cerca = abre[1] ?? abre[2]; return; }
    if (/^(?:\s|>|[-*+]\s|\d+[.)]\s)+(?:`{3}|~{3})/.test(l) || /<(pre|script|style|textarea)\b/i.test(l)) duvida = true;
    if (l.replace(/<!--.*?-->/g, '').includes('<!--')) {
      if (/^<!--/.test(l)) { comentario = true; return; }
      duvida = true;
    }
    if (nivelTitulo(l, true)) niveis.push(nivelTitulo(l, true));
    else if (/^ {0,3}=+\s*$/.test(l)) niveis.push(1);
    else if (/^ {0,3}-+\s*$/.test(l) && i > 0 && !vazia(linhas[i - 1])) niveis.push(2);
  });
  return { aberto: Boolean(cerca || comentario || cabecalho || duvida), niveis };
}

// Dois acréscimos no mesmo ponto → linhas juntas, ou null se a junção pode perder texto ou mudar uma linha de seção.
// `resto` são as linhas depois do conflito. Só junta:
//   a) itens do mesmo tipo na coluna 0, se o que vem depois não pertence ao último item;
//   b) seções inteiras de mesmo nível, sem linha de texto em comum, se o que vem depois não pertence à última seção.
export function unir(ours, theirs, resto = []) {
  if (ours.join('\n') === theirs.join('\n')) return ours;
  const todas = [...ours, ...theirs];
  const proxima = resto.find((l) => !vazia(l));

  const tipo = tipoAvulsa(ours[0] ?? '');
  if (tipo && theirs.length && todas.every((l) => tipoAvulsa(l) === tipo)) {
    if (proxima !== undefined && /^\s/.test(proxima)) return null;
    if (resto.length && !vazia(resto[0]) && !nivelTitulo(resto[0]) && tipoAvulsa(resto[0]) !== tipo) return null;
    // cada linha de `ours` tira no máximo uma igual de `theirs`: repetição dentro de um lado fica
    const sobra = [...ours];
    const novas = theirs.filter((l) => {
      const k = sobra.indexOf(l);
      if (k >= 0) sobra.splice(k, 1);
      return k < 0;
    });
    // mesma 1ª célula, ou mesmo item que só muda na caixa `[x]` ou no espaço final: as versões concorrem
    const chave = tipo === 'tabela' ? primeiraCelula : semCaixa;
    const chaves = new Set(sobra.map(chave));
    if (novas.some((l) => chaves.has(chave(l)))) return null;
    return [...ours, ...novas];
  }

  const nivel = nivelTitulo(ours.find((l) => !vazia(l)) ?? '');
  if (!nivel || nivelTitulo(theirs.find((l) => !vazia(l)) ?? '') !== nivel) return null;
  if ([ours, theirs].some((b) => { const r = ler(b); return r.aberto || r.niveis.some((n) => n < nivel); })) return null;
  const vistos = new Set(ours.filter((l) => !estrutural(l)).map((l) => l.trimEnd()));
  if (theirs.some((l) => vistos.has(l.trimEnd()))) return null;
  if (proxima !== undefined && !(nivelTitulo(proxima) && nivelTitulo(proxima) <= nivel)) return null;
  return todas;
}

// Os dois lados trocaram só o número de VERSAO → linha com max + 1; senão null.
function unirVersao(ours, base, theirs) {
  if (ours.length !== 1 || base.length !== 1 || theirs.length !== 1) return null;
  const [o, b, t] = [ours[0], base[0], theirs[0]].map((l) => l.match(RE_VERSAO));
  if (!o || !b || !t || o[1] !== t[1] || o[3] !== t[3] || o[2] === b[2] || t[2] === b[2]) return null;
  return `${o[1]}${Math.max(Number(o[2]), Number(t[2])) + 1}${o[3]}`;
}

// Marcador maior que qualquer sequência igual no começo de uma linha: assim o conteúdo nunca é lido como marcador.
export function tamanhoMarcador(...textos) {
  const tamanhos = textos.flatMap((t) => (t.match(/^([<|=>])\1*/gm) ?? []).map((m) => m.length));
  return tamanhos.reduce((a, b) => Math.max(a, b + 1), 7);
}

// texto com marcadores diff3 (git merge-file --diff3) → { texto, auto: [{tipo}], pendentes, versaoPendente }
export function resolverConflitos(texto, { tamanho = 7, uniao = true } = {}) {
  const linhas = texto.split('\n');
  const marca = (l, c) => l.startsWith(c.repeat(tamanho)) && /^(\s|$)/.test(l.slice(tamanho));
  const out = [];
  const auto = [];
  let pendentes = 0;
  let versaoPendente = false;
  let incerto = false; // um pendente anterior mexe em cerca ou comentário: não dá para saber se o resto está dentro
  for (let i = 0; i < linhas.length; i++) {
    if (!marca(linhas[i], '<')) {
      out.push(linhas[i]);
      continue;
    }
    const partes = [[], [], []]; // ours, base, theirs
    let parte = 0;
    let valido = true;
    let j = i + 1;
    for (; j < linhas.length && !marca(linhas[j], '>'); j++) {
      const proxima = marca(linhas[j], '|') ? 1 : marca(linhas[j], '=') ? 2 : 0;
      if (proxima) {
        if (proxima !== parte + 1) valido = false;
        parte = proxima;
      } else {
        if (marca(linhas[j], '<')) valido = false;
        partes[parte].push(linhas[j]);
      }
    }
    if (parte !== 2 || j >= linhas.length) valido = false;
    const bloco = linhas.slice(i, j + 1);
    i = j;
    const [ours, base, theirs] = partes;
    const versao = valido ? unirVersao(ours, base, theirs) : null;
    const juntas = valido && uniao && !incerto && base.length === 0 && !ler(out, true).aberto
      ? unir(ours, theirs, linhas.slice(j + 1)) : null;
    if (versao !== null) {
      out.push(versao);
      auto.push({ tipo: 'versao' });
    } else if (juntas) {
      out.push(...juntas);
      auto.push({ tipo: 'uniao' });
    } else {
      out.push(...bloco);
      pendentes++;
      if (bloco.some((l) => RE_VERSAO.test(l))) versaoPendente = true;
      if (bloco.some((l) => /`{3}|~{3}|<!--|-->|<\/?(pre|script|style|textarea)\b/i.test(l) || l.trimEnd() === '---')) incerto = true;
    }
  }
  return { texto: out.join('\n'), auto, pendentes, versaoPendente };
}

function versaoDe(texto) {
  for (const l of (texto ?? '').split('\n')) {
    const m = l.match(RE_VERSAO);
    if (m) return Number(m[2]);
  }
  return null;
}

// Os dois lados subiram VERSAO a partir da mesma base: mesmo que o valor seja igual (o git junta limpo),
// são duas mudanças → max + 1. Muta `res`. Se a linha está num bloco pendente, quem decide é a pessoa.
export function ajustarVersao(res, ours, anc, theirs) {
  if (res.versaoPendente) return;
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
// Texto do arquivo em `ref`, ou null se ele não existe lá. Falha de leitura é erro, nunca "não existe".
// Link simbólico e submódulo não têm texto para juntar: voltam como binário (`\0`).
export function conteudo(cwd, ref, arquivo) {
  const [meta] = git(['ls-tree', '-z', '--full-tree', ref, '--', `:(literal)${arquivo}`], { cwd }).split('\t');
  const [modo, tipo, hash] = meta.split(' ');
  if (!tipo || tipo === 'tree') return null;
  if (tipo === 'commit' || modo === '120000') return '\0';
  return git(['cat-file', 'blob', hash], { cwd });
}

// Outro arquivo dos `nomes` que não cabe no mesmo disco: o nome só muda na caixa, ou um é pasta do outro.
function vizinhoIncompativel(nomes, arquivo) {
  const a = arquivo.toLowerCase();
  return nomes.find((k) => {
    const b = k.toLowerCase();
    return k !== arquivo && (a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`));
  }) ?? null;
}

// Junta cada ref, em ordem, sobre o acumulado. Devolve { arquivos: Map(path → texto|null), relatorio: [...] }
export function consolidar({ cwd, base, refs, files }) {
  const acumulado = new Map(); // path → texto atual (null = apagado)
  const travados = new Map(); // path → PR que deixou pendente
  const relatorio = [];
  const pontas = new Map(); // commit → primeiro PR com ele
  const naBase = git(['ls-tree', '-r', '-z', '--name-only', '--full-tree', base], { cwd }).split('\0').filter(Boolean);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'consolidar-'));
  try {
    for (const { nome, ref } of refs) {
      const ponta = git(['rev-parse', '--verify', `${ref}^{commit}`], { cwd }).trim();
      if (pontas.has(ponta)) {
        // de novo, a mesma mudança pareceria de outro PR e subiria a VERSAO outra vez
        relatorio.push({ pr: nome, arquivo: '*', uniao: 0, versao: 0, pendentes: 0, nota: `mesma ponta de ${pontas.get(ponta)}: não juntado de novo` });
        continue;
      }
      pontas.set(ponta, nome);
      const mb = git(['merge-base', base, ref], { cwd }).trim();
      const mudados = git(['diff', '--name-only', '--no-renames', '-z', mb, ref], { cwd }).split('\0').filter(Boolean)
        .filter((f) => !files || files.includes(f));
      const apagados = new Set(mudados.filter((f) => conteudo(cwd, ref, f) === null));
      for (const arquivo of mudados) {
        // no Windows, `\` vira pasta e `:` vira fluxo oculto: o texto sumiria da saída com LIMPO
        if (/[\\:]/.test(arquivo)) throw new Error(`${nome}: nome de arquivo com \\ ou : não é aceito: ${arquivo}. Renomeie no PR ou escolha os outros com --files.`);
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
        const travar = (nota) => { linha.pendentes = 1; linha.nota = `${nota} (sem marcador)`; travados.set(arquivo, nome); relatorio.push(linha); };
        if (/[\0\uFFFD]/.test([ours, anc, theirs].join(''))) {
          // antes de comparar: a leitura com perda faz textos diferentes parecerem iguais
          travar('binário, link ou fora de UTF-8');
          continue;
        }
        // arquivo novo também é comparado com a base, menos o que já foi apagado ou que este PR apaga (troca de nome)
        const nomes = [...acumulado].filter(([, texto]) => texto !== null).map(([k]) => k);
        if (!naBase.includes(arquivo)) nomes.push(...naBase.filter((k) => !acumulado.has(k) && !apagados.has(k)));
        const vizinho = theirs === null ? null : vizinhoIncompativel(nomes, arquivo);
        if (vizinho) { travar(`nome incompatível com \`${vizinho}\``); continue; }
        if (theirs === null || ours === null) {
          // apagado de um lado: só é limpo se o outro lado não mudou
          if (ours !== anc && theirs !== ours && theirs !== anc) { travar('apagado de um lado e mudado no outro'); continue; }
          if (ours === anc) acumulado.set(arquivo, theirs);
          if (theirs === null) linha.nota = 'apagado';
          relatorio.push(linha);
          continue;
        }
        const [fo, fb, ft] = ['ours', 'base', 'theirs'].map((n) => path.join(tmp, n));
        fs.writeFileSync(fo, ours); fs.writeFileSync(fb, anc ?? ''); fs.writeFileSync(ft, theirs);
        const tamanho = tamanhoMarcador(ours, anc ?? '', theirs);
        const r = spawnSync('git', ['merge-file', '-p', '--diff3', `--marker-size=${tamanho}`, '-L', 'acumulado', '-L', 'base', '-L', nome, fo, fb, ft],
          { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
        if (r.status < 0 || r.status > 127 || r.error) throw new Error(`git merge-file falhou em ${arquivo}: ${r.stderr}`);
        const res = r.status === 0 ? { texto: r.stdout, auto: [], pendentes: 0 }
          : resolverConflitos(r.stdout, { tamanho, uniao: anc !== null && /\.md$/i.test(arquivo) });
        ajustarVersao(res, ours, anc, theirs);
        linha.uniao = res.auto.filter((a) => a.tipo === 'uniao').length;
        linha.versao = res.auto.filter((a) => a.tipo === 'versao').length;
        linha.pendentes = res.pendentes;
        if (anc === null && res.pendentes) linha.nota = 'criado nos dois lados com texto diferente';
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
    pend ? 'Estado: PENDENTE — veja a tabela. Conflito de texto está marcado com `<<<<<<<` no arquivo; a nota diz quando não há marcador.' : 'Estado: LIMPO',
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
  // ref ou PR inexistente, git que falha: 2, porque o 1 quer dizer 'pendente'
  process.on('uncaughtException', (e) => { console.error(e.message); process.exit(2); });
  const argv = process.argv.slice(2);
  const cwd = process.cwd();
  const base = arg(argv, '--base', 'origin/main');
  // sem --out: pasta nova e vazia na pasta temporária do sistema, fora do repositório
  const out = path.resolve(arg(argv, '--out') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'consolidado-')));
  // nunca apaga nem mistura: sobra de outra rodada pareceria resultado desta
  if (fs.existsSync(out) && fs.readdirSync(out).length) {
    console.error(`--out não está vazia: ${out}. Apague a pasta ou escolha outra.`);
    process.exit(2);
  }
  const files = arg(argv, '--files') ? arg(argv, '--files').split(',') : null;
  let refs;
  if (arg(argv, '--prs')) {
    const nums = arg(argv, '--prs').split(',').map(Number).sort((a, b) => a - b);
    process.on('exit', () => {
      for (const n of nums) spawnSync('git', ['update-ref', '-d', `refs/consolidar/${n}`], { cwd });
    });
    git(['fetch', '-q', 'origin', ...nums.map((n) => `+pull/${n}/head:refs/consolidar/${n}`)], { cwd });
    refs = nums.map((n) => ({ nome: `#${n}`, ref: `refs/consolidar/${n}` }));
  } else if (arg(argv, '--refs')) {
    refs = arg(argv, '--refs').split(',').map((r) => ({ nome: r, ref: r }));
  } else {
    console.error('uso: --prs 1,2 | --refs a,b [--base origin/main] [--out dir] [--files a,b]');
    process.exit(2);
  }
  const { arquivos, relatorio } = consolidar({ cwd, base, refs, files });
  const fora = (files ?? []).filter((f) => !relatorio.some((l) => l.arquivo === f));
  if (fora.length) {
    console.error(`--files: nenhum dos PRs muda ${fora.join(', ')}. Confira o caminho.`);
    process.exit(2);
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [arquivo, texto] of arquivos) {
    const destino = path.join(out, arquivo);
    if (texto === null) continue; // a exclusão está na nota do relatório
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, texto);
  }
  const ponta = git(['log', '-1', '--format=%h de %cI', base], { cwd }).trim();
  const rel = formatarRelatorio({ base: `${base} (${ponta})`, refs, relatorio });
  const ocupado = [...arquivos.keys()].some((f) => f.toLowerCase() === 'relatorio.md');
  fs.writeFileSync(path.join(out, ocupado ? 'RELATORIO-CONSOLIDACAO.md' : 'RELATORIO.md'), rel);
  console.log(rel);
  console.log(`Saída em ${out}`);
  process.exit(relatorio.some((l) => l.pendentes) ? 1 : 0);
}
