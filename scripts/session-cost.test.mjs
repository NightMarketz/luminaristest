// node --test scripts/session-cost.test.mjs
// O erro que este teste pega: contar o mesmo message.id várias vezes (o transcript grava uma linha por bloco
// de conteúdo, todas com o mesmo usage) — inflaria o custo de toda sessão por um fator ~2-5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally, projectDir, parseRevisao, parseLote, desfechos } from './session-cost.mjs';

const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_read_input_tokens: 1_000_000,
  cache_creation_input_tokens: 2_000_000, cache_creation: { ephemeral_5m_input_tokens: 1_000_000, ephemeral_1h_input_tokens: 1_000_000 } };
const line = (id, model, extra = {}) => ({ type: 'assistant', message: { id, model, usage: { ...usage, ...extra } } });

test('dedupe por message.id e preço do Sonnet 5.5', () => {
  const { models, usd } = tally([line('a', 'claude-sonnet-5-5'), line('a', 'claude-sonnet-5-5'), { type: 'user', message: {} }]);
  assert.equal(models['claude-sonnet-5-5'].requests, 1);
  // 2 input + 2×1,25 write5m + 2×2 write1h + 0,1 read + 10 output
  assert.equal(usd.toFixed(2), (2 + 2.5 + 4 + 0.1 + 10).toFixed(2));
});

test('Opus 5.5 e revisor em subagente somam separados por modelo', () => {
  const { models, usd } = tally([line('a', 'claude-sonnet-5-5'), { ...line('b', 'claude-opus-5-5'), isSidechain: true }]);
  assert.equal(models['claude-opus-5-5'].usd.toFixed(2), (4 + 5 + 8 + 0.2 + 20).toFixed(2));
  assert.equal(usd.toFixed(2), (18.6 + 37.2).toFixed(2));
});

// Preços oficiais de 20/11/2026 (platform.claude.com/docs/en/about-claude/pricing): cache hit do Sonnet 5.5 é
// 0,05× ($0,10), não 0,1×; Haiku 5.5 e Fable 5.2 estavam fora da tabela e saíam NaN.
const so = (model, u) => tally([{ type: 'assistant', message: { id: 'x', model, usage: u } }]).usd;

test('cache hit do Sonnet 5.5 custa $0,10 por milhão', () => {
  assert.equal(so('claude-sonnet-5-5', { cache_read_input_tokens: 1_000_000 }).toFixed(2), '0.10');
});

test('Fable 5.2: $8 input, $40 output, $0,20 cache hit', () => {
  assert.equal(so('claude-fable-5-2', { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 }).toFixed(2), (8 + 40 + 0.2).toFixed(2));
});

test('Haiku 5.5 até 100k de prompt: $0,10 input, $0,50 output, $0,01 cache hit', () => {
  assert.equal(so('claude-haiku-5-5', { input_tokens: 50_000, output_tokens: 1_000_000, cache_read_input_tokens: 40_000 }).toFixed(6),
    ((50_000 * 0.1 + 1_000_000 * 0.5 + 40_000 * 0.01) / 1e6).toFixed(6));
});

test('Haiku 5.5 acima de 100k de prompt (input + cache) paga a faixa longa em tudo', () => {
  // 60k input + 50k cache read = 110k de prompt → $0,50 input, $0,05 cache hit, $2,50 output
  assert.equal(so('claude-haiku-5-5', { input_tokens: 60_000, output_tokens: 10_000, cache_read_input_tokens: 50_000 }).toFixed(6),
    ((60_000 * 0.5 + 50_000 * 0.05 + 10_000 * 2.5) / 1e6).toFixed(6));
});

test('modelo fora da tabela vira custo NaN, não zero silencioso', () => {
  assert.ok(Number.isNaN(tally([line('a', 'claude-xyz')]).usd));
});

test('caminho da worktree codifica como o Claude Code', () => {
  assert.match(projectDir('C:\\Users\\a\\.claude\\worktrees\\x-1'), /C--Users-a--claude-worktrees-x-1$/);
});

// Desfechos (D-2026-12-01-ADOCAO-REVISAO, 5a). Os erros que estes testes pegam: contar o achado duas vezes (o resumo
// "Para o maestro" repete `- #1223 · A1 ·` acima do bloco), tirar destino de prosa ("corrigido pelo #1437") e
// contar a rodada repetida em outra noite como rodada nova.

const NOITE = [
  'NOITE 2026-11-28 · revisados 2 · PASS 1 · FAIL 1 · BLOCKED 0 · ficaram nenhum',
  '## Para o maestro das 08:00',
  '- #1223 · A1 · `maestro.md:34` contradiz `:35`.',
  '## #1223 · 0d90adda20b257f85da476ba4d2b02c9672f9bbc · rodada 1 · FAIL',
  '- **A1** · `maestro.md:34` · classe: prosa velha',
  '- **A2** · `classe-risco.mjs:134` · classe: lista por nome',
  '- **M1** · `classe-risco.mjs:134` · globs estreitos',
  '### #1146 · 14e3b7553 · 3 rodadas no regime antigo · REPENSAR (não despachado)',
  '## #1354 · df40a23109d1bfea897d0030fb83e745480df6d4 · rodada 1 · PASS',
  '- **P1** · `x.ts:1` · pré-existente',
].join('\n');

test('revisao: só os blocos `## #n · SHA · rodada k` contam; o resumo do topo não duplica achado', () => {
  const { header, blocks } = parseRevisao(NOITE);
  assert.deepEqual(header, { revisados: 2, PASS: 1, FAIL: 1, BLOCKED: 0 });
  assert.deepEqual(blocks.map((b) => [b.pr, b.rodada, b.veredito, b.achados]),
    [[1223, 1, 'FAIL', { A: 2, P: 0, M: 1 }], [1354, 1, 'PASS', { A: 0, P: 1, M: 0 }]]);
});

const LOTE = [
  '## Lote vermelho',
  '- #1223 · método Fable · vermelho de código · CI verde · revisor FAIL rodada 2',
  '  - A1 · `maestro.md:34` · prosa velha · corrigido',
  '  - **A2** · `classe-risco.mjs:134` · lista por nome · Estava errado',
  '  - P1 · `x.ts:1` · pré-existente · não importava',
  '  - A3 · `y.ts:2` · classe · ',
  '- #1434, #1423: Frontend-build vermelho era o vitest de data fixa (corrigido pelo #1437).',
  '## Retornos',
  '- #1422: A1 corrigido no 2fd979239 (só docs).',
].join('\n');

test('lote: destino só no último campo de uma linha de achado sob `- #n ·`; prosa não vira destino', () => {
  assert.deepEqual(parseLote(LOTE), [
    { pr: 1223, id: 'A1', destino: 'corrigido' },
    { pr: 1223, id: 'A2', destino: 'estava errado' },
    { pr: 1223, id: 'P1', destino: 'não importava' },
    { pr: 1223, id: 'A3', destino: '' },
  ]);
});

test('desfechos: rodada repetida em outra noite conta uma vez, a maior rodada dá o veredito final, o dia mais novo dá o destino', () => {
  const r2 = NOITE.replace('revisados 2 · PASS 1 · FAIL 1', 'revisados 1 · PASS 1 · FAIL 0')
    .replace('rodada 1 · FAIL', 'rodada 2 · PASS').split('\n').slice(0, 5).join('\n');
  const r = desfechos([
    { name: 'revisao-2026-11-29.md', text: r2 },
    { name: 'revisao-2026-11-28.md', text: NOITE },
    { name: 'revisao-2026-11-30.md', text: NOITE.split('\n').slice(0, 1).join('\n') + '\n' + NOITE.split('\n').slice(8).join('\n') },
    { name: 'maestro-2026-11-28.md', text: LOTE.replace('· corrigido', '· ') },
    { name: 'maestro-2026-11-29.md', text: LOTE },
  ]);
  assert.equal(r.prs, 2);
  assert.equal(r.rodadas, 3); // 1223#1, 1223#2, 1354#1 (repetido na noite 30)
  assert.deepEqual(r.maxRodada, { 1: 1, 2: 1, 3: 0 });
  assert.deepEqual(r.final, { PASS: 2, FAIL: 0, BLOCKED: 0 });
  assert.deepEqual(r.destinos, { corrigido: 1, 'estava errado': 1, 'era intencional': 0, 'não importava': 1, '': 1 });
  // a noite 30 diz revisados 2 / FAIL 1 mas só tem o bloco PASS do #1354: o contador avisa
  assert.ok(r.avisos.some((a) => a.startsWith('revisao-2026-11-30.md')));
  assert.ok(!r.avisos.some((a) => a.startsWith('revisao-2026-11-28.md')));
});

// L-20261208-210650-7e3e: a linha NOITE só conta a noite; o turno do dia acrescenta blocos depois.
const SHA = 'a'.repeat(40);
const DIA = [
  'MEIO-DIA 2026-11-28 · revisados 1 · PASS 1 · FAIL 0 · BLOCKED 0 · ficaram nenhum',
  `## #1500 · ${SHA} · rodada 1 · PASS`,
].join('\n');
const DIA_NO_TITULO = `## #1501 · ${SHA} · rodada 1 · PASS (revisor de dia, só harness; fora da contagem da NOITE)`;
const avisosDe = (text) => desfechos([{ name: 'revisao-2026-11-28.md', text }]);

test('desfechos: bloco do turno do dia não vira divergência da linha NOITE, mas segue contado nas rodadas', () => {
  const janela = `## Janela do MEIO-DIA (início 11:00)\n## #1502 · ${SHA} · rodada 1 · PASS`;
  for (const dia of [DIA, DIA_NO_TITULO, janela]) {
    const r = avisosDe(`${NOITE}\n${dia}`);
    assert.deepEqual(r.avisos, []);
    assert.equal(r.prs, 3);
  }
});

test('desfechos: divergência verdadeira da noite continua acusada mesmo com blocos do dia no arquivo', () => {
  const faltaBloco = NOITE.replace('revisados 2 · PASS 1', 'revisados 3 · PASS 2');
  const sobraBloco = NOITE.replace('revisados 2 · PASS 1', 'revisados 1 · PASS 0');
  for (const noite of [faltaBloco, sobraBloco]) {
    assert.equal(avisosDe(`${noite}\n${DIA}`).avisos.length, 1);
  }
});

test('desfechos: linha MEIO-DIA colada na NOITE não tira os blocos da noite da conta', () => {
  const [noite, ...resto] = NOITE.split('\n');
  assert.deepEqual(avisosDe([noite, DIA.split('\n')[0], ...resto].join('\n')).avisos, []);
});
