import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { configuracao, rodar, travasBaratas, travaClasse, travaFila, travaFicha, travaChecks, esperaPor, ordenar, resumoMarkdown,
  travaOkDono, travaTamanho, CAMPOS_FICHA, CHECKS_OBRIGATORIOS, TETO_DIA, TETO_EXECUCAO } from './merge-listener.mjs';

const ficha = (extra = {}) => ['| Campo | Plano |', '|---|---|',
  ...CAMPOS_FICHA.map((c) => `| ${c} | ${extra[c] ?? 'preenchido'} |`)].join('\n');
const DIA = 86_400_000;
const AGORA = new Date('2026-12-11T12:00:00Z');
const haDias = (n) => new Date(AGORA - n * DIA).toISOString();

const pr = (n, extra = {}) => ({
  number: n, title: `feat: ${n}`, body: ficha(), createdAt: haDias(1), isDraft: false, baseRefName: 'main', headRefName: `ramo-${n}`,
  headRefOid: `sha${n}`, mergeStateStatus: 'CLEAN', isCrossRepository: false,
  author: { login: 'web3br1', is_bot: false }, labels: [], ...extra,
});

const commit = (oid) => ({ __typename: 'PullRequestCommit', commit: { oid } });
const forcado = (oid) => ({ __typename: 'HeadRefForcePushedEvent', afterCommit: { oid } });
const saiu = (reason) => ({ __typename: 'RemovedFromMergeQueueEvent', reason });

// gh falso: devolve a lista de abertos, a contagem do dia e guarda toda chamada de escrita.
const okDono = (sha, extra = {}) => ({ author: { login: 'web3br1' }, body: `OK ${sha}`, ...extra });
const checksBons = () => CHECKS_OBRIGATORIOS.map((name) => ({ name, status: 'COMPLETED', conclusion: 'SUCCESS' }));
function ambiente({ abertos, mergedHoje = 0, rotuladosAbertos = 0, falhaMerge = new Set(), historico = {}, revisao = {},
  checks = {}, atras = {}, commits = {}, estados = {}, comentarios = {}, tamanhos = {} }) {
  const chamadas = [];
  const gh = (args) => {
    chamadas.push(args);
    if (args[0] === 'api' && args[1] === 'graphql') {
      const n = Number(args.find((a) => a.startsWith('n=')).slice(2));
      const nodes = historico[n] ?? [commit(`sha${n}`)];
      if (nodes instanceof Error) throw nodes;
      return JSON.stringify({ data: { repository: { pullRequest: { timelineItems: { nodes } } } } });
    }
    if (args[0] === 'api' && /\/status\?/.test(args[1])) {
      const sha = /commits\/(\w+)\/status/.exec(args[1])[1];
      const estado = revisao[sha];
      if (estado instanceof Error) throw estado;
      return JSON.stringify({ statuses: [{ context: 'outro', state: 'success' }, ...(estado ? [{ context: 'revisao', state: estado }] : [])] });
    }
    if (args[0] === 'api' && /\/compare\//.test(args[1])) return JSON.stringify({ behind_by: atras[args[1].split('...')[1]] ?? 0 });
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('statusCheckRollup')) {
      return JSON.stringify({ statusCheckRollup: checks[args[2]] ?? checksBons() });
    }
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('state')) return JSON.stringify({ state: estados[args[2]] ?? 'MERGED' });
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('commits')) {
      return JSON.stringify({ commits: [{ committedDate: commits[args[2]] }] });
    }
    if (args[0] === 'pr' && args[1] === 'list' && args.includes('--label')) {
      return JSON.stringify(Array.from({ length: args.includes('merged') ? mergedHoje : rotuladosAbertos }, (_, i) => ({ number: i })));
    }
    if (args[0] === 'pr' && args[1] === 'list') return JSON.stringify(abertos);
    if (args[0] === 'pr' && args[1] === 'merge' && falhaMerge.has(Number(args[2]))) {
      throw Object.assign(new Error('x'), { stderr: 'GraphQL: Head branch was modified\nresto' });
    }
    // Por padrão o dono já deu OK na ponta atual e o PR é pequeno: os testes antigos não tratam desses gates.
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('comments')) {
      return JSON.stringify({ comments: comentarios[args[2]] ?? [okDono(`sha${args[2]}`)] });
    }
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) {
      return JSON.stringify({ files: tamanhos[args[2]] ?? [{ path: 'a.js', additions: 1, deletions: 0 }] });
    }
    return '';
  };
  const registros = [];
  return { gh, chamadas, registros, registrar: (r) => registros.push(r) };
}
const escritas = (chamadas) => chamadas.filter((a) => (a[0] === 'pr' && ['merge', 'edit', 'close', 'update-branch'].includes(a[1])) || a[0] === 'label');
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

test('2: vermelho sem `lote` legível é do dono: nenhuma escrita', () => {
  const e = ambiente({ abertos: [pr(11)] });
  rodar({ cfg: ligado, gh: e.gh, classificar: () => ({ classe: 'vermelho', motivos: ['server/src/features/accounting/x.ts — fiscal'] }), registrar: e.registrar });
  assert.equal(escritas(e.chamadas).length, 0);
  assert.equal(e.registros.at(-1).trava, 'dono');
});

test('2b: classe-risco que falha ou devolve lixo recusa (em dúvida, não merge)', () => {
  for (const classificar of [() => { throw new Error('boom'); }, () => ({}), () => null]) {
    const e = ambiente({ abertos: [pr(12)] });
    rodar({ cfg: ligado, gh: e.gh, classificar, registrar: e.registrar });
    assert.equal(escritas(e.chamadas).length, 0);
    assert.equal(e.registros.at(-1).trava, 'classe');
  }
});

test('3: base em outro PR → trava base; integration/* passa; PR que é base de outro aberto → trava pilha', () => {
  assert.equal(travasBaratas(pr(1, { baseRefName: 'integration/x' }), []), null);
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
  for (const s of ['BLOCKED', 'UNSTABLE', 'BEHIND', 'UNKNOWN']) {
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

test('6: teto por execução (5) e teto do dia (20)', () => {
  const sete = Array.from({ length: 7 }, (_, i) => pr(30 + i));
  const e = ambiente({ abertos: sete });
  rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
  assert.equal(merges(e.chamadas).length, 5);
  assert.deepEqual(e.registros.filter((r) => r.trava === 'teto').map((r) => r.pr), [35, 36]);

  const d = ambiente({ abertos: sete, mergedHoje: 16, rotuladosAbertos: 2 }); // 18 hoje → só 2 cabem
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
    [[commit('sha60'), saiu('timeout'), forcado('sha60'), saiu('manual')], false], // vale a última saída
  ];
  for (const [nodes, entra] of casos) {
    const e = ambiente({ abertos: [pr(60)], historico: { 60: nodes } });
    rodar({ cfg: ligado, gh: e.gh, classificar: verde, registrar: e.registrar });
    assert.equal(merges(e.chamadas).length, entra ? 1 : 0);
    const falhou = nodes.some((x) => x.reason === 'failed');
    if (!entra) assert.equal(escritas(e.chamadas).length > 0, falhou); // só a etiqueta `conflito`, e só se a fila reprovou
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
  assert.equal(travaClasse({ classe: 'vermelho', motivos: ['a'] }).trava, 'dono');
  const md = resumoMarkdown([{ pr: 1, acao: 'recusou', trava: 'base', motivo: 'a|b' }], { ligado: true, dryRun: true });
  assert.match(md, /dry-run/);
  assert.match(md, /\| #1 \| recusou \| base \| a\/b \|/);
});

const PASSA = () => ({ classe: 'vermelho', lote: false, motivos: ['x'], motivosLote: [] });
const DONO = () => ({ classe: 'vermelho', lote: true, motivos: ['x'], motivosLote: ['server/prisma/x — lista dura: migração'] });
const roda = (opcoes, classificar = verde, cfg = {}) => {
  const e = ambiente(opcoes);
  rodar({ cfg: { ...ligado, ...cfg }, gh: e.gh, classificar, registrar: e.registrar, agora: () => AGORA });
  return { ...e, ultimo: e.registros.at(-1) };
};

test('10: vermelho com lote: não entra só com revisao = success no commit de cabeça', () => {
  assert.equal(merges(roda({ abertos: [pr(70)], revisao: { sha70: 'success' } }, PASSA).chamadas).length, 1);
  for (const revisao of [{}, { sha70: 'failure' }, { sha70: 'pending' }, { shaVelho: 'success' }, { sha70: new Error('api fora') }]) {
    const e = roda({ abertos: [pr(70)], revisao }, PASSA);
    assert.equal(escritas(e.chamadas).length, 0);
    assert.equal(e.ultimo.trava, 'revisao');
  }
});

test('11: área do dono não entra nem com PASS, em main nem em integration/*', () => {
  for (const baseRefName of ['main', 'integration/x']) {
    const e = roda({ abertos: [pr(71, { baseRefName })], revisao: { sha71: 'success' } }, DONO);
    assert.equal(escritas(e.chamadas).length, 0);
    assert.equal(e.ultimo.trava, 'dono');
    assert.match(e.ultimo.motivo, /migração/);
  }
});

test('12: sem ficha completa não entra; comentário do modelo, traço e TODO não contam como preenchido', () => {
  assert.equal(travaFicha(ficha()), null);
  assert.equal(travaFicha(CAMPOS_FICHA.map((c) => `- **${c}:** texto`).join('\n')), null);
  assert.match(travaFicha('').motivo, /Branch.*Se der errado/);
  for (const vazio of ['', '—', 'TODO', '<!-- preencha -->']) {
    assert.match(travaFicha(ficha({ Tamanho: vazio })).motivo, /^ficha sem: Tamanho$/, vazio);
  }
  assert.equal(roda({ abertos: [pr(72, { body: 'sem ficha' })] }).ultimo.trava, 'ficha');
});

test('13: "espera #n" segura enquanto o outro está aberto e o põe na frente; citar o número não segura', () => {
  for (const texto of ['espera #9 e #8', 'espera: #9, #8', 'Espera o PR #9 e o #8', 'depende do #9 e do #8', 'ao lado do #7; aguarda #9/#8']) {
    assert.deepEqual(esperaPor(ficha({ 'Dependências': texto })), [9, 8], texto);
  }
  assert.deepEqual(esperaPor(ficha({ 'Dependências': 'nenhuma; o #9 é vizinho' })), []);
  const depende = pr(73, { body: ficha({ 'Dependências': 'espera #75' }) });
  assert.equal(travasBaratas(depende, [depende, pr(75)]).trava, 'dependencia');
  assert.equal(travasBaratas(depende, [depende]), null);
  assert.deepEqual(ordenar([pr(74), depende, pr(75)]).map((p) => p.number), [75, 73, 74]);
});

test('13b: dependência fechada sem merge continua segurando; mergeada libera; estado ilegível recusa', () => {
  const depende = pr(73, { body: ficha({ 'Dependências': 'espera #75' }) });
  for (const estado of ['CLOSED', undefined]) {
    const e = roda({ abertos: [depende], estados: { 75: estado ?? '' } });
    assert.equal(e.ultimo.trava, 'dependencia');
    assert.equal(merges(e.chamadas).length, 0);
  }
  assert.equal(merges(roda({ abertos: [depende], estados: { 75: 'MERGED' } }).chamadas).length, 1);
});

test('14: conflito ganha a etiqueta uma vez e não trava os outros; com a etiqueta, espera a correção', () => {
  const e = roda({ abertos: [pr(76, { mergeStateStatus: 'DIRTY' }), pr(77)] });
  assert.ok(e.chamadas.some((a) => a[1] === 'edit' && a[2] === '76' && a.includes('conflito')));
  assert.deepEqual(merges(e.chamadas).map((a) => a[2]), ['77']);
  const ocupado = roda({ abertos: [pr(76, { mergeStateStatus: 'BLOCKED', labels: [{ name: 'conflito' }] })] });
  assert.equal(ocupado.ultimo.trava, 'estado');
  assert.equal(escritas(ocupado.chamadas).length, 0);
  assert.equal(escritas(roda({ abertos: [pr(76, { mergeStateStatus: 'DIRTY' })] }, verde, { dryRun: true }).chamadas).length, 0);
});

test('14b: etiqueta `conflito` em PR já consertado vira `conflito-resolvido`; no commit que caiu da fila ela fica', () => {
  const marcado = pr(76, { labels: [{ name: 'conflito' }] });
  const caiu = roda({ abertos: [marcado], historico: { 76: [commit('sha76'), saiu('failed_checks')] } });
  assert.equal(caiu.ultimo.trava, 'conflito');
  assert.equal(escritas(caiu.chamadas).length, 0);
  const novo = { abertos: [marcado], historico: { 76: [commit('velho'), saiu('failed_checks'), commit('sha76')] } };
  const e = roda(novo);
  assert.equal(e.ultimo.acao, 'etiquetou');
  assert.equal(merges(e.chamadas).length, 0);
  const edits = e.chamadas.filter((a) => a[1] === 'edit').map((a) => a.slice(2));
  assert.deepEqual(edits, [['76', '--add-label', 'conflito-resolvido'], ['76', '--remove-label', 'conflito']]);
  assert.equal(escritas(roda(novo, verde, { dryRun: true }).chamadas).length, 0);
});

test('15: conflito resolvido por sessão pede PASS mesmo em PR verde', () => {
  const abertos = [pr(78, { labels: [{ name: 'conflito-resolvido' }] })];
  assert.equal(roda({ abertos }).ultimo.trava, 'revisao');
  assert.equal(merges(roda({ abertos, revisao: { sha78: 'success' } }).chamadas).length, 1);
});

test('gitflow: develop, feature/* e release/* são bases; branch longa não sofre squash do robô', () => {
  for (const baseRefName of ['develop', 'feature/x', 'release/1.0']) {
    assert.equal(travasBaratas(pr(1, { baseRefName }), []), null);
  }
  for (const headRefName of ['main', 'develop', 'feature/x', 'release/1.0', 'hotfix/y']) {
    assert.equal(travasBaratas(pr(1, { headRefName }), []).trava, 'gitflow');
  }
});

test('gitflow: ok do dono só na main', () => {
  assert.equal(merges(roda({ abertos: [pr(93)], comentarios: { 93: [] } }).chamadas).length, 0);
  const naDevelop = pr(94, { baseRefName: 'develop' });
  assert.equal(merges(roda({ abertos: [naDevelop], comentarios: { 94: [] } }).chamadas).length, 1);
});

test('16: integration/* exige os 5 checks presentes e verdes (lá CLEAN não prova nada)', () => {
  const naInt = pr(79, { baseRefName: 'integration/x' });
  assert.equal(roda({ abertos: [naInt] }).ultimo.acao, 'mergeou');
  const bons = checksBons();
  for (const itens of [[], bons.slice(1), [{ ...bons[0], status: 'IN_PROGRESS', conclusion: '' }, ...bons.slice(1)],
    [{ ...bons[0], conclusion: 'FAILURE' }, ...bons.slice(1)]]) {
    const e = roda({ abertos: [naInt], checks: { 79: itens } });
    assert.equal(e.ultimo.trava, 'checks');
    assert.equal(merges(e.chamadas).length, 0);
  }
  assert.equal(travaChecks(bons), null);
});

test('17: integration/* um por vez por base; branch atrasada é atualizada, não mergeada', () => {
  const a = pr(80, { baseRefName: 'integration/x' });
  const b = pr(81, { baseRefName: 'integration/x' });
  const e = roda({ abertos: [a, b, pr(82, { baseRefName: 'integration/y' })] });
  assert.deepEqual(merges(e.chamadas).map((x) => x[2]), ['80', '82']);
  assert.equal(e.registros.find((x) => x.pr === 81).trava, 'vez');
  const velha = roda({ abertos: [a], atras: { sha80: 3 } });
  assert.equal(velha.ultimo.acao, 'atualizou');
  assert.equal(merges(velha.chamadas).length, 0);
  assert.equal(escritas(roda({ abertos: [a], atras: { sha80: 3 } }, verde, { dryRun: true }).chamadas).length, 0);
});

test('18: os 5 checks conferidos existem com esse nome no ci.yml', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  for (const nome of CHECKS_OBRIGATORIOS) assert.ok(ci.split(/\r?\n/).some((l) => l.trim().replace(/['"]/g, '') === `name: ${nome}`), nome);
});

test('19: só fecha draft parado há 7 dias, com a variável ligada, e mantém a branch', () => {
  const parado = pr(83, { isDraft: true, createdAt: haDias(20) });
  const commits = { 83: haDias(8) };
  const fecha = (abertos, cfg = { fecharParado: true }, c = commits) => roda({ abertos, commits: c }, verde, cfg).chamadas.filter((a) => a[1] === 'close');
  assert.deepEqual(fecha([parado]), [['pr', 'close', '83']]);
  assert.equal(fecha([parado], {}).length, 0);
  assert.equal(fecha([parado], { fecharParado: true, dryRun: true }).length, 0);
  assert.equal(fecha([parado], { fecharParado: true }, { 83: haDias(6) }).length, 0);
  assert.equal(fecha([{ ...parado, isDraft: false, body: '' }]).length, 0); // espera o dono, o revisor ou a correção
  assert.equal(fecha([{ ...parado, labels: [{ name: 'espera-dono' }] }]).length, 0);
  assert.equal(fecha([parado, pr(84, { baseRefName: 'ramo-83' })]).length, 0);
  assert.equal(fecha([parado, pr(85, { body: ficha({ 'Dependências': 'espera #83' }) })]).length, 0); // outro PR depende dele
  assert.equal(configuracao({}).fecharParado, false);
});

test('20: OK do dono: só vale comentário de web3br1 com "OK" e a ponta atual (push novo invalida)', () => {
  const sha = 'abc1234def5678abc1234def5678abc1234def56';
  assert.equal(travaOkDono([okDono(sha)], sha), null);
  assert.equal(travaOkDono([{ author: { login: 'web3br1' }, body: `ok ${sha.slice(0, 9)}` }], sha), null); // SHA abreviado, minúsculas
  assert.equal(travaOkDono([], sha).trava, 'ok-dono');
  assert.equal(travaOkDono(undefined, sha).trava, 'ok-dono');
  assert.equal(travaOkDono([okDono('0000000000000000000000000000000000000000')], sha).trava, 'ok-dono'); // ponta antiga
  assert.equal(travaOkDono([{ author: { login: 'outro' }, body: `OK ${sha}` }], sha).trava, 'ok-dono'); // outro autor
  assert.equal(travaOkDono([{ author: { login: 'web3br1' }, body: `vi ${sha}` }], sha).trava, 'ok-dono'); // sem "OK"
  assert.equal(travaOkDono([{ author: { login: 'web3br1' }, body: 'OK' }], sha).trava, 'ok-dono'); // sem SHA
  assert.equal(travaOkDono([{ author: { login: 'web3br1' }, body: `OK abc12` }], sha).trava, 'ok-dono'); // prefixo curto demais
});

test('21: tamanho: 15 arquivos e 800 linhas passam; 16 arquivos ou 801 linhas travam; lockfile não conta', () => {
  const arq = (n, linhas = 1) => Array.from({ length: n }, (_, i) => ({ path: `f${i}.js`, additions: linhas, deletions: 0 }));
  assert.equal(travaTamanho({ files: arq(15) }), null);
  assert.equal(travaTamanho({ files: [{ path: 'a.js', additions: 500, deletions: 300 }] }), null);
  assert.equal(travaTamanho({ files: arq(16) }).trava, 'tamanho');
  assert.equal(travaTamanho({ files: [{ path: 'a.js', additions: 500, deletions: 301 }] }).trava, 'tamanho');
  assert.equal(travaTamanho({ files: [...arq(15), { path: 'package-lock.json', additions: 9000, deletions: 100 }] }), null);
});

test('22: rodar recusa PR sem OK do dono na ponta atual ou grande demais, e nada é mergeado', () => {
  const semOk = roda({ abertos: [pr(90)], comentarios: { 90: [] } });
  assert.equal(merges(semOk.chamadas).length, 0);
  assert.equal(semOk.registros.find((x) => x.pr === 90).trava, 'ok-dono');
  const velho = roda({ abertos: [pr(91)], comentarios: { 91: [okDono('sha-velha')] } });
  assert.equal(velho.registros.find((x) => x.pr === 91).trava, 'ok-dono');
  const grande = roda({ abertos: [pr(92)], tamanhos: { 92: Array.from({ length: 16 }, (_, i) => ({ path: `f${i}.js`, additions: 1, deletions: 0 })) } });
  assert.equal(merges(grande.chamadas).length, 0);
  assert.equal(grande.registros.find((x) => x.pr === 92).trava, 'tamanho');
});
