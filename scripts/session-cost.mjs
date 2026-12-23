// session-cost — soma tokens e custo (US$) das sessões do Claude Code que rodaram numa worktree.
//   node scripts/session-cost.mjs            → worktree atual (git toplevel)
//   node scripts/session-cost.mjs <caminho>  → outra worktree
//   node scripts/session-cost.mjs --desfechos [pasta] → rodadas e destinos de achado das passagens de turno (abaixo)
// Fonte: os .jsonl que o Claude Code grava em ~/.claude/projects/<cwd codificado>/ (sessão + subagents/),
// campo `message.usage` de cada resposta. Inclui o revisor despachado como subagente, separado por modelo.
// Medição para o teste Sonnet × Opus (dono, 2026-10-01) — não é gate, nada roda na CI.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// US$ por milhão de tokens — platform.claude.com/docs/en/about-claude/pricing (lido em 2026-11-20).
// Escrita de cache: 1,25× o input (TTL 5 min) e 2× (TTL 1 h), em todos os modelos da tabela.
// Cache hit NÃO é sempre 0,1×: Fable 5.2 é 0,025×, Opus/Sonnet 5.5 são 0,05× — por isso o valor explícito.
export const PRICES = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  // Haiku 5.5 cobra por tamanho de prompt: acima de 100k (input + cache read + cache write) a requisição
  // inteira paga a faixa `long`, inclusive o output.
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, long: { above: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05 } },
  'claude-haiku-4-5': { input: 1, output: 5, cacheRead: 0.1 },
};

function priceFor(model, promptTokens) {
  const p = PRICES[model];
  return p?.long && promptTokens > p.long.above ? p.long : p;
}

// Cada bloco de conteúdo vira uma linha com o mesmo message.id e o mesmo usage — conta uma vez por id.
export function tally(records) {
  const byId = new Map();
  for (const r of records) {
    const m = r?.message;
    if (r?.type === 'assistant' && m?.id && m.usage && m.model && m.model !== '<synthetic>') byId.set(m.id, { ...m, sidechain: !!r.isSidechain });
  }
  const models = {};
  for (const m of byId.values()) {
    const u = m.usage;
    const cw1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const cw5m = u.cache_creation?.ephemeral_5m_input_tokens ?? (u.cache_creation_input_tokens ?? 0) - cw1h;
    const t = (models[m.model] ??= { input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, requests: 0, usd: 0 });
    t.input += u.input_tokens ?? 0;
    t.cacheWrite5m += cw5m;
    t.cacheWrite1h += cw1h;
    t.cacheRead += u.cache_read_input_tokens ?? 0;
    t.output += u.output_tokens ?? 0;
    t.requests += 1;
    const p = priceFor(m.model, (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + cw5m + cw1h);
    // atalho: fast mode = 2× tudo (preço oficial do Opus 5.5 fast é 2× input/output; cache read assumido 2×)
    const k = u.speed === 'fast' ? 2 : 1;
    if (p) t.usd += k * ((u.input_tokens ?? 0) * p.input + cw5m * p.input * 1.25 + cw1h * p.input * 2
      + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.output_tokens ?? 0) * p.output) / 1e6;
    else t.usd = NaN; // modelo fora da tabela: tokens contam, custo fica explícito como desconhecido
  }
  const usd = Object.values(models).reduce((s, t) => s + t.usd, 0);
  return { models, usd };
}

export function projectDir(worktree) {
  return join(homedir(), '.claude', 'projects', worktree.replace(/[^A-Za-z0-9]/g, '-'));
}

function readJsonl(file) {
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}

// ── Desfechos da revisão (D-2026-12-01-ADOCAO-REVISAO, ponto 5a) ─────────────────────────────────────────
//   node scripts/session-cost.mjs --desfechos [pasta]   (padrão: <git-common-dir>/turno)
// Conta, sem LLM e sem gravar nada, as rodadas e os destinos de achado a partir das passagens de turno:
// - revisao-AAAA-MM-DD.md (turno da noite): 1ª linha `NOITE … · revisados <n> · PASS <a> · FAIL <b> · BLOCKED <c>`;
//   um bloco `## #<n> · <SHA> · rodada <k> · PASS|FAIL|BLOCKED` por PR, com os achados `- **A1** ·`, `- **P1** ·`, `- **M1** ·`.
// - maestro-AAAA-MM-DD.md (resumo do dia): no LOTE VERMELHO, abaixo de cada `- #<n> · …`, um achado por linha
//   `<A|P><k> · arquivo:linha · classe · <destino>` (`.claude/prompts/maestro.md`, LOTE VERMELHO).
// A linha NOITE só é comparada com os blocos da noite: ficam de fora os que vêm depois do começo do dia no corpo
// (linha `MEIO-DIA` ou `## Janela MEIO-DIA`) e os que se declaram do dia no título (L-20261208-210650-7e3e).
// Destino fora da lista, ou vazio, conta como "sem destino" — nunca é adivinhado de prosa.
export const DESTINOS = ['corrigido', 'estava errado', 'era intencional', 'não importava'];

export function parseRevisao(text) {
  const lines = text.split(/\r?\n/);
  const h = lines[0]?.match(/^NOITE\s.*?revisados\s+(\d+)\s*·\s*PASS\s+(\d+)\s*·\s*FAIL\s+(\d+)\s*·\s*BLOCKED\s+(\d+)/);
  const header = h ? { revisados: +h[1], PASS: +h[2], FAIL: +h[3], BLOCKED: +h[4] } : null;
  const blocks = [];
  let cur = null;
  let meioDia = false;
  let corpo = false; // linha `MEIO-DIA` colada na NOITE é resumo do topo e não marca onde o dia começa
  for (const [i, l] of lines.entries()) {
    if (i > 0 && l.trim() && !/^MEIO-DIA\s/.test(l)) corpo = true;
    if ((corpo && /^MEIO-DIA\s/.test(l)) || /^## Janela (do )?MEIO-DIA/.test(l)) meioDia = true;
    const b = l.match(/^## #(\d+)\s*·\s*([0-9a-f]{7,40})\s*·\s*rodada\s+(\d)\s*·\s*(PASS|FAIL|BLOCKED)\b/);
    if (b) { cur = { pr: +b[1], sha: b[2], rodada: +b[3], veredito: b[4], dia: meioDia || /\(revisor de dia|fora da contagem da NOITE|execução MEIO-DIA/.test(l), achados: { A: 0, P: 0, M: 0 } }; blocks.push(cur); continue; }
    if (/^## /.test(l)) { cur = null; continue; }
    const a = cur && l.match(/^\s*-\s+\*\*([APM])\d+\*\*/);
    if (a) cur.achados[a[1]] += 1;
  }
  return { header, blocks };
}

export function parseLote(text) {
  const out = [];
  let pr = null;
  for (const l of text.split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(l)) { pr = null; continue; }
    const p = l.match(/^\s*-\s+#(\d+)\s*·/);
    if (p) { pr = +p[1]; continue; }
    const a = pr && l.match(/^\s*-\s+(?:\*\*)?([AP]\d+)(?:\*\*)?\s*·(.*)$/);
    if (!a) continue;
    const ultimo = a[2].split('·').at(-1).trim().toLowerCase();
    out.push({ pr, id: a[1], destino: DESTINOS.includes(ultimo) ? ultimo : '' });
  }
  return out;
}

// files: [{ name, text }]. O dia mais novo vence (o maestro repete o lote enquanto o PR não sai dele).
export function desfechos(files) {
  const ordered = [...files].sort((x, y) => x.name.localeCompare(y.name));
  const rodadas = new Map(); // `${pr}#${rodada}` → bloco
  const lote = new Map(); // `${pr}#${id}` → destino
  const avisos = [];
  const achados = { A: 0, P: 0, M: 0 };
  for (const f of ordered) {
    if (/^revisao-/.test(f.name)) {
      const { header, blocks } = parseRevisao(f.text);
      for (const b of blocks) {
        rodadas.set(`${b.pr}#${b.rodada}`, b);
        for (const k of Object.keys(achados)) achados[k] += b.achados[k];
      }
      if (!header) { avisos.push(`${f.name}: sem a linha NOITE no topo`); continue; }
      const noite = blocks.filter((b) => !b.dia);
      const prs = new Set(noite.map((b) => b.pr)).size;
      const n = (v) => noite.filter((b) => b.veredito === v).length;
      if (prs !== header.revisados || n('PASS') !== header.PASS || n('FAIL') !== header.FAIL || n('BLOCKED') !== header.BLOCKED) {
        avisos.push(`${f.name}: a linha NOITE diz revisados ${header.revisados} · PASS ${header.PASS} · FAIL ${header.FAIL} · BLOCKED ${header.BLOCKED}; os blocos dão ${prs} · ${n('PASS')} · ${n('FAIL')} · ${n('BLOCKED')}`);
      }
    } else if (/^maestro-/.test(f.name)) {
      for (const a of parseLote(f.text)) lote.set(`${a.pr}#${a.id}`, a.destino);
    }
  }
  const porPr = new Map(); // pr → bloco da maior rodada
  for (const b of rodadas.values()) if (!porPr.has(b.pr) || porPr.get(b.pr).rodada < b.rodada) porPr.set(b.pr, b);
  const maxRodada = { 1: 0, 2: 0, 3: 0 };
  const final = { PASS: 0, FAIL: 0, BLOCKED: 0 };
  for (const b of porPr.values()) { maxRodada[b.rodada] = (maxRodada[b.rodada] ?? 0) + 1; final[b.veredito] += 1; }
  const destinos = Object.fromEntries([...DESTINOS, ''].map((d) => [d, 0]));
  for (const d of lote.values()) destinos[d] += 1;
  return { prs: porPr.size, rodadas: rodadas.size, maxRodada, final, achados, destinos, achadosNoLote: lote.size, avisos };
}

function mainDesfechos(dir) {
  const pasta = dir ?? join(execSync('git rev-parse --path-format=absolute --git-common-dir').toString().trim(), 'turno');
  if (!existsSync(pasta)) { console.error(`sem passagens de turno em ${pasta}`); process.exit(1); }
  const files = readdirSync(pasta).filter((n) => /^(revisao|maestro)-\d{4}-\d{2}-\d{2}\.md$/.test(n))
    .map((name) => ({ name, text: readFileSync(join(pasta, name), 'utf8') }));
  const r = desfechos(files);
  const nr = files.filter((f) => f.name.startsWith('revisao-')).length;
  console.log(`desfechos: ${pasta} · revisao ${nr} · maestro ${files.length - nr}`);
  console.log(`rodadas: ${r.rodadas} em ${r.prs} PRs · última rodada 1: ${r.maxRodada[1]} · 2: ${r.maxRodada[2]} · 3: ${r.maxRodada[3]} · veredito final PASS ${r.final.PASS} · FAIL ${r.final.FAIL} · BLOCKED ${r.final.BLOCKED}`);
  console.log(`achados nos blocos: A ${r.achados.A} · P ${r.achados.P} · M ${r.achados.M}`);
  console.log(`destinos (LOTE do maestro, ${r.achadosNoLote} achados): ${DESTINOS.map((d) => `${d} ${r.destinos[d]}`).join(' · ')} · sem destino ${r.destinos['']}`);
  if (r.achadosNoLote === 0) console.log('AVISO: nenhum achado no formato do LOTE (`<A|P><k> · arquivo:linha · classe · destino` abaixo de `- #<n> ·`) — não há destino para contar');
  for (const a of r.avisos) console.log(`AVISO: ${a}`);
}

function main() {
  if (process.argv[2] === '--desfechos') return mainDesfechos(process.argv[3]);
  const worktree = process.argv[2] ?? execSync('git rev-parse --show-toplevel').toString().trim();
  const dir = projectDir(worktree);
  if (!existsSync(dir)) { console.error(`sem transcrições em ${dir}`); process.exit(1); }
  const files = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && e.name.endsWith('.jsonl')) files.push(join(dir, e.name));
    const sub = join(dir, e.name, 'subagents');
    if (e.isDirectory() && existsSync(sub)) for (const f of readdirSync(sub)) if (f.endsWith('.jsonl')) files.push(join(sub, f));
  }
  const perFile = files.map(readJsonl);
  const records = perFile.flat();
  const { models, usd } = tally(records);
  // duração = soma de (última − primeira linha) por arquivo; só sessões principais (subagente roda dentro delas); worktree reaproveitada não soma o intervalo entre sessões
  const min = Math.round(perFile.filter((_, i) => !files[i].includes('subagents')).reduce((s, rs) => {
    const st = rs.map((r) => r.timestamp).filter(Boolean).sort();
    return s + (st.length ? Date.parse(st.at(-1)) - Date.parse(st[0]) : 0);
  }, 0) / 60000);
  const k = (n) => `${(n / 1000).toFixed(0)}k`;
  console.log(`worktree: ${worktree}\narquivos: ${files.length} · duração: ${min} min`);
  for (const [model, t] of Object.entries(models)) {
    console.log(`${model}: ${t.requests} req · input ${k(t.input)} · cache-write ${k(t.cacheWrite5m + t.cacheWrite1h)} · cache-read ${k(t.cacheRead)} · output ${k(t.output)} · US$ ${t.usd.toFixed(2)}`);
  }
  console.log(`custo: US$ ${usd.toFixed(2)} · ${Object.entries(models).map(([m, t]) => `${m} US$ ${t.usd.toFixed(2)}`).join(' + ')} · ${min} min`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
