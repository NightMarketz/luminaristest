import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { configuracao, rodar, travasBaratas, travaClasse, travaFila, resumoMarkdown, TETO_DIA, TETO_EXECUCAO } from './merge-listener.mjs';

const pr = (n, extra = {}) => ({
  number: n, title: `feat: ${n}`, body: '', isDraft: false, baseRefName: 'main', headRefName: `ramo-${n}`,
  headRefOid: `sha${n}`, mergeStateStatus: 'CLEAN', isCrossRepository: false,
  author: { login: 'web3br1', is_bot: false }, labels: [], ...extra,
});

const commit = (oid) => ({ __typename: 'PullRequestCommit', commit: { oid } });
const forcado = (oid) => ({ __typename: 'HeadRefForcePushedEvent', afterCommit: { oid } });
const saiu = (reason) => ({ __typename: 'RemovedFromMergeQueueEvent', reason });

// gh falso: devolve a lista de abertos, a contagem do dia e guarda toda chamada de escrita.
function ambiente({ abertos, mergedHoje = 0, rotuladosAbertos = 0, falhaMerge = new Set(), historico = {} }) {
  const chamadas = [];
  const gh = (args) => {
    chamadas.push(args);
    if (args[0] === 'api' && args[1] === 'graphql') {
      const n = Number(args.find((a) => a.startsWith('n=')).slice(2));
      const nodes = historico[n] ?? [commit(`sha${n}`)];
      if (nodes instanceof Error) throw nodes;
      return JSON.stringify({ data: { repository: { pullRequest: { timelineItems: { nodes } } } } });
    }
    if (args[0] === 'pr' && args[1] === 'list' && args.includes('--label')) {
      return JSON.stringify(Array.from({ length: args.includes('merged') ? mergedHoje : rotuladosAbertos }, (_, i) => ({ number: i })));
    }
    if (args[0] === 'pr' && args[1] === 'list') return JSON.stringify(abertos);
    if (args[0] === 'pr' && args[1] === 'merge' && falhaMerge.has(Number(args[2]))) {
      throw Object.assign(new Error('x'), { stderr: 'GraphQL: Head branch was modified\nresto' });
    }
    return '';
  };
  const registros = [];
  return { gh, chamadas, registros, registrar: (r) => registros.push(r) };
}
const escritas = (chamadas) => chamadas.filter((a) => (a[0] === 'pr' && (a[1] === 'merge' || a[1] === 'edit')) || a[0] === 'label');
const merges = (chamadas) => chamadas.filter((a) => a[0] === 'pr' && a[1] === 'merge');
const verde = () => ({ classe: 'verde', motivos: [] });
const ligado = { ligado: true, dryRun: false, tetoExecucao: TETO_EXECUCAO, tetoDia: TETO_DIA };

test('1: verde, main, CLEAN, autor comum → enfileira com --match-head-commit e registra', () => {
  const e = ambiente({ abertos: [pr(10)] });
  rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
  assert.deepEqual(merges(e.chamadas), [['pr', 'merge', '10', '--squash', '--match-head-commit', 'sha10']]);
  assert.equal(merges(e.chamadas)[0].includes('--admin'), false);
  assert.equal(merges(e.chamadas)[0].includes('--delete-branch'), false);
  assert.equal(e.registros.at(-1).acao, 'enfileirou');
  assert.equal(e.registros.at(-1).sha, 'sha10');
});

test('2: vermelho nunca entra (inclui fiscal): nenhuma escrita e trava classe', () => {
  const e = ambiente({ abertos: [pr(11)] });
  rodar({ cfg: ligado, gh: e.gh, classificar: () => ({ classe: 'vermelho', motivos: ['server/src/features/accounting/x.ts — fiscal'] }), registrar: e.registrar });
  assert.equal(escritas(e.chamadas).length, 0);
  assert.equal(e.registros.at(-1).trava, 'classe');
});

test('2b: classe-risco que falha ou devolve lixo recusa (em dúvida, não merge)', () => {
  for (const classificar of [() => { throw new Error('boom'); }, () => ({}), () => null]) {
    const e = ambiente({ abertos: [pr(12)] });
    rodar({ cfg: ligado, gh: e.gh, classificar, registrar: e.registrar });
    assert.equal(escritas(e.chamadas).length, 0);
    assert.equal(e.registros.at(-1).trava, 'classe');
  }
});

test('3: base fora da main (integration/*, pilha) → trava base; PR que é base de outro aberto → trava pilha', () => {
  assert.equal(travasBaratas(pr(1, { baseRefName: 'integration/x' }), []).trava, 'base');
  assert.equal(travasBaratas(pr(1, { baseRefName: 'claude/outro-pr' }), []).trava, 'base');
  const pai = pr(1, { headRefName: 'pai' });
  const filha = pr(2, { baseRefName: 'pai' });
  assert.equal(travasBaratas(pai, [pai, filha]).trava, 'pilha');
  assert.equal(travasBaratas(pr(3), [pr(3), pr(4)]), null);
});

test('4: dependabot, draft, fork, estado ≠ CLEAN, rótulo e texto "não mergear" ficam de fora', () => {
  assert.equal(travasBaratas(pr(1, { author: { login: 'app/dependabot', is_bot: true } }), []).trava, 'autor');
  assert.equal(travasBaratas(pr(1, { isDraft: true }), []).trava, 'draft');
  assert.equal(travasBaratas(pr(1, { isCrossRepository: true }), []).trava, 'repo');
  for (const s of ['BLOCKED', 'UNSTABLE', 'BEHIND', 'DIRTY', 'UNKNOWN']) {
    assert.equal(travasBaratas(pr(1, { mergeStateStatus: s }), []).trava, 'estado');
  }
  assert.equal(travasBaratas(pr(1, { labels: [{ name: 'nao-mergear' }] }), []).trava, 'rotulo');
  assert.equal(travasBaratas(pr(1, { title: 'feat (não mergear sem o dono)' }), []).trava, 'rotulo');
  assert.equal(travasBaratas(pr(1, { body: 'Não mergear sem o dono' }), []).trava, 'rotulo');
});

test('5: merge que falha registra, tira o rótulo, não repete e segue para o próximo', () => {
  const e = ambiente({ abertos: [pr(20), pr(21)], falhaMerge: new Set([20]) });
  rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
  assert.equal(merges(e.chamadas).filter((a) => a[2] === '20').length, 1);
  assert.equal(merges(e.chamadas).filter((a) => a[2] === '21').length, 1);
  assert.ok(e.chamadas.some((a) => a[1] === 'edit' && a[2] === '20' && a.includes('--remove-label')));
  const r20 = e.registros.find((r) => r.pr === 20);
  assert.equal(r20.acao, 'falhou');
  assert.equal(r20.motivo, 'GraphQL: Head branch was modified');
  assert.equal(e.registros.find((r) => r.pr === 21).acao, 'enfileirou');
});

test('6: teto por execução (5) e teto do dia (10)', () => {
  const sete = Array.from({ length: 7 }, (_, i) => pr(30 + i));
  const e = ambiente({ abertos: sete });
  rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
  assert.equal(merges(e.chamadas).length, 5);
  assert.deepEqual(e.registros.filter((r) => r.trava === 'teto').map((r) => r.pr), [35, 36]);

  const d = ambiente({ abertos: sete, mergedHoje: 6, rotuladosAbertos: 2 }); // 8 hoje → só 2 cabem
  rodar({ cfg: ligado, gh: d.gh, classificar: verde, registrar: d.registrar });
  assert.equal(merges(d.chamadas).length, 2);
  assert.equal(d.registros.filter((r) => r.trava === 'teto-dia').length, 5);
});

test('6b: contagem do dia que falha para tudo (em dúvida, não merge)', () => {
  const e = ambiente({ abertos: [pr(40)] });
  const gh = (args) => { if (args.includes('--label')) throw new Error('api fora'); return e.gh(args); };
  rodar({ cfg: ligado, gh, classificar: verde, registrar: e.registrar });
  assert.equal(escritas(e.chamadas).length, 0);
  assert.equal(e.registros.at(-1).trava, 'contagem');
});

test('7: desligado não chama nada; dry-run decide e registra sem escrever', () => {
  const off = ambiente({ abertos: [pr(50)] });
  rodar({ cfg: { ...ligado, ligado: false }, gh: off.gh, classificar: () => assert.fail('não classifica'), registrar: off.registrar });
  assert.equal(off.chamadas.length, 0);
  assert.equal(off.registros[0].acao, 'desligado');

  const dry = ambiente({ abertos: [pr(51)] });
  rodar({ cfg: { ...ligado, dryRun: true }, gh: dry.gh, classificar: verde, registrar: dry.registrar });
  assert.equal(escritas(dry.chamadas).length, 0);
  assert.equal(dry.registros.at(-1).acao, 'dry-run');
});

test('7b: padrões seguros — sem variável fica desligado; ligado sem DRY_RUN=false fica em dry-run', () => {
  assert.deepEqual([configuracao({}).ligado, configuracao({}).dryRun], [false, true]);
  assert.deepEqual([configuracao({ MERGE_LISTENER_ON: 'true' }).ligado, configuracao({ MERGE_LISTENER_ON: 'true' }).dryRun], [true, true]);
  const completo = configuracao({ MERGE_LISTENER_ON: 'true', MERGE_LISTENER_DRY_RUN: 'false', MERGE_LISTENER_CREDENCIAL_PROPRIA: 'true' });
  assert.deepEqual([completo.dryRun, completo.semCredencial], [false, false]);
  assert.equal(configuracao({ MERGE_LISTENER_ON: 'TRUE' }).ligado, false);
});

test('7c: sem credencial própria não enfileira, mesmo com DRY_RUN=false, e o resumo avisa', () => {
  const cfg = configuracao({ MERGE_LISTENER_ON: 'true', MERGE_LISTENER_DRY_RUN: 'false', MERGE_LISTENER_CREDENCIAL_PROPRIA: 'false' });
  assert.deepEqual([cfg.dryRun, cfg.semCredencial], [true, true]);
  assert.match(resumoMarkdown([], cfg), /MERGE_LISTENER_TOKEN/);
});

test('8: o workflow não faz checkout nem executa o ramo do PR, e está inerte sem a variável', () => {
  const yml = readFileSync(new URL('../.github/workflows/merge-listener.yml', import.meta.url), 'utf8');
  const codigo = yml.split(/\r?\n/).filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(codigo, /pull_request_target|event\.pull_request|head_ref|head_sha|head\.ref|head\.sha/);
  assert.doesNotMatch(codigo, /^\s+ref:/m);
  assert.match(codigo, /if: \$\{\{ vars\.MERGE_LISTENER_ON == 'true' \}\}/);
  assert.match(codigo, /workflow_run:/);
  assert.match(codigo, /cancel-in-progress: false/);
  assert.match(codigo, /GH_TOKEN: \$\{\{ secrets\.MERGE_LISTENER_TOKEN \|\| secrets\.GITHUB_TOKEN \}\}/);
  assert.match(codigo, /MERGE_LISTENER_CREDENCIAL_PROPRIA: \$\{\{ secrets\.MERGE_LISTENER_TOKEN != '' \}\}/);
  assert.doesNotMatch(codigo, /: write/);
});

test('9: commit que já saiu da fila não volta sozinho; commit novo volta', () => {
  const casos = [
    [[commit('sha60'), saiu('timeout')], false],
    [[commit('sha60'), saiu('timeout'), commit('outro')], false], // o novo não é a ponta atual
    [[commit('velho'), saiu('failed'), commit('sha60')], true],
    [[commit('velho'), saiu('manual'), forcado('sha60')], true],
    [[commit('sha60'), saiu('failed'), forcado('sha60'), saiu('manual')], false], // vale a última saída
  ];
  for (const [nodes, entra] of casos) {
    const e = ambiente({ abertos: [pr(60)], historico: { 60: nodes } });
    rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
    assert.equal(merges(e.chamadas).length, entra ? 1 : 0);
    assert.equal(escritas(e.chamadas).length > 0, entra);
    assert.equal(e.registros.at(-1).trava, entra ? undefined : 'fila');
  }
  assert.match(travaFila([commit('a'), saiu('timeout')], 'a').motivo, /timeout/);
});

test('9b: histórico ilegível recusa só aquele PR (em dúvida, não merge)', () => {
  const e = ambiente({ abertos: [pr(61), pr(62)], historico: { 61: new Error('api fora') } });
  rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
  assert.deepEqual(merges(e.chamadas).map((a) => a[2]), ['62']);
  const r = e.registros.find((x) => x.pr === 61);
  assert.deepEqual([r.acao, r.trava], ['recusou', 'fila']);
  assert.match(r.motivo, /api fora/);
});

test('travaClasse e resumoMarkdown', () => {
  assert.equal(travaClasse({ classe: 'verde' }), null);
  assert.equal(travaClasse({ classe: 'vermelho', motivos: ['a'] }).trava, 'classe');
  const md = resumoMarkdown([{ pr: 1, acao: 'recusou', trava: 'base', motivo: 'a|b' }], { ligado: true, dryRun: true });
  assert.match(md, /dry-run/);
  assert.match(md, /\| #1 \| recusou \| base \| a\/b \|/);
});
