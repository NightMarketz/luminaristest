import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gravarEstado, lerEstado } from '../engine/armazem.ts';
import { espelharNaCaixa, noDaTarefa, posseDaSessao, sessoesNaCaixa, tomar } from '../engine/caixa.ts';
import type { Colhido, Contexto, Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { executor, type Resultado } from '../engine/processo.ts';
import { transicionar } from '../engine/transicao.ts';
import type { Estado } from '../schemas/estado.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import { ambienteFalso, ok, SPEC, tarefa } from './ambiente-falso.ts';
import { pastaNova } from './pastas.ts';

const ID = 'L-20261203-000000-0001';
const SESSAO: Opcoes = { rotina: 'linha', sessao: 's1' };
const PR = { numero: 7, estado: 'OPEN' } as const;

const recusa = (codigo: number, texto: RegExp) => (e: unknown) =>
  e instanceof ErroDoMotor && e.codigo === codigo && texto.test(e.message);

/** Uma lacuna ligada a uma caixa que anota as chamadas e devolve `resposta`. */
function lacuna(muda: Partial<EstadoTarefa> = {}, resposta: Resultado = ok()) {
  const chamadas: string[][] = [];
  const amb = ambienteFalso({ caixa: (args) => { chamadas.push([...args]); return resposta; } });
  const t = tarefa({ task_id: ID, tipo: 'lacuna', ...muda });
  const ctx = (evento: Evento, opcoes: Opcoes = {}): Contexto => ({ amb, tarefa: t, evento, opcoes });
  const espelhar = (evento: Evento, para: Estado, colhido: Colhido = { fatos: {} }, opcoes: Opcoes = {}): string[][] => {
    chamadas.length = 0;
    espelharNaCaixa(ctx(evento, opcoes), para, colhido, 'o motivo');
    return [...chamadas];
  };
  return { amb, t, chamadas, ctx, espelhar };
}

const set = (estado: string, destino: string, ...resto: string[]): string[] =>
  ['set', ID, '--estado', estado, '--destino', destino, ...resto];

test('a recusa da caixa sai com o código dela; código desconhecido é erro de infra', () => {
  for (const [status, codigo] of [[1, 1], [2, 2], [3, 3], [4, 4], [9, 1]] as const) {
    const m = lacuna({}, { status, stdout: '', stderr: 'RECUSADO posse viva\nsegunda linha\n' });
    assert.throws(() => m.espelhar('despacho', 'BUILDING', undefined, SESSAO), recusa(codigo, /^caixa tomar: RECUSADO posse viva$/));
  }
  const muda = lacuna({}, { status: 9, stdout: '', stderr: '' });
  assert.throws(() => tomar(muda.ctx('despacho', SESSAO)), recusa(1, /^caixa tomar: saiu com 9$/));
});

test('despacho toma a posse; com PR já publicado, em modo correção', () => {
  const base = ['tomar', ID, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's1'];
  assert.deepEqual(lacuna().espelhar('despacho', 'BUILDING', undefined, SESSAO), [base]);
  assert.deepEqual(lacuna({ pr: 7 }).espelhar('despacho', 'BUILDING', undefined, SESSAO), [[...base, '--correcao']]);
});

test('rotina e sessão ausentes, em branco ou começando com -- saem 2 antes de chamar a caixa', () => {
  const m = lacuna();
  for (const ruim of [undefined, ' ', '--correcao']) {
    assert.throws(() => tomar(m.ctx('despacho', { ...SESSAO, rotina: ruim })), recusa(2, /--rotina/));
    assert.throws(() => tomar(m.ctx('despacho', { ...SESSAO, sessao: ruim })), recusa(2, /--sessao/));
    assert.throws(() => sessoesNaCaixa(m.amb, { rotina: ruim }), recusa(2, /--rotina/));
  }
  assert.deepEqual(m.chamadas, []);
});

test('saída lida: PR aberto marca em-pr, correção também solta a posse, sem PR aberto só solta', () => {
  const emPr = set('em-pr', 'PR #7', '--pr', '7');
  assert.deepEqual(lacuna().espelhar('saida_lida', 'STATIC_GATES', { fatos: { pr: PR } }), [emPr]);
  assert.deepEqual(lacuna({ pr: 7 }).espelhar('saida_lida', 'STATIC_GATES', { fatos: { pr: PR } }), [emPr, ['soltar', ID]]);
  for (const pr of [undefined, { ...PR, estado: 'CLOSED' as const }]) {
    assert.deepEqual(lacuna().espelhar('saida_lida', 'BUILDING', { fatos: { pr } }), [['soltar', ID]]);
  }
});

test('paradas vão ao dono e o cancelamento descarta, com o destino numa linha que a caixa não lê como opção', () => {
  const m = lacuna();
  assert.deepEqual(m.espelhar('limite', 'CIRCUIT_BREAKER_TRIPPED'), [set('com-dono', 'o motivo')]);
  assert.deepEqual(m.espelhar('ambiguidade', 'BLOCKED_AMBIGUITY', { fatos: {}, pergunta: 'qual das\nduas?' }),
    [set('com-dono', 'fork: qual das duas?')]);
  assert.deepEqual(m.espelhar('ambiguidade', 'BLOCKED_AMBIGUITY'), [set('com-dono', 'fork: o motivo')]);
  assert.deepEqual(m.espelhar('dono_cancela', 'CANCELLED', undefined, { frase: '--desisto' }), [set('descartada', '· --desisto')]);
});

test('o dono respondeu: a lacuna com-dono volta a em-pr com PR aberto e a aberta sem ele; fora de com-dono fica', () => {
  const LIBERA: Opcoes = { frase: 'pode\nseguir' };
  const show = ['show', ID];
  const comDono = ok('{"estado":"com-dono"}');
  const libera = (pr: Colhido['fatos']['pr'], resposta = comDono) =>
    lacuna({ estado: 'CIRCUIT_BREAKER_TRIPPED' }, resposta).espelhar('dono_libera', 'PLAN_APPROVED', { fatos: { pr } }, LIBERA);
  assert.deepEqual(libera(PR), [show, set('em-pr', 'PR #7, reaberta pelo dono: pode seguir', '--pr', '7')]);
  for (const pr of [undefined, { ...PR, estado: 'CLOSED' as const }]) {
    assert.deepEqual(libera(pr), [show, set('aberta', 'reaberta pelo dono: pode seguir', '--sem-pr')]);
  }
  assert.deepEqual(libera({ ...PR, estado: 'MERGED' }),
    [show, set('aberta', 'reaberta pelo dono, correção nova depois do PR #7 mergeado: pode seguir', '--sem-pr')]);
  for (const estado of ['aberta', 'em-sessao', 'em-pr', 'resolvida']) {
    for (const pr of [PR, { ...PR, estado: 'MERGED' as const }]) {
      assert.deepEqual(libera(pr, ok(JSON.stringify({ estado }))), [show]);
    }
  }
  const spec = (estado: Estado) => lacuna({ estado }, comDono).espelhar('spec_entregue', 'SPEC_LOCKED');
  assert.deepEqual(spec('BLOCKED_AMBIGUITY'), [show, set('aberta', 'reaberta pelo dono: BRIEF novo depois da ambiguidade', '--sem-pr')]);
  assert.deepEqual(spec('INTAKE'), []);
});

test('cancelamento sem frase leva o motivo à caixa', () => {
  assert.deepEqual(lacuna().espelhar('dono_cancela', 'CANCELLED'), [set('descartada', 'o motivo')]);
});

test('evento fora da tabela não chama a caixa; tarefa de nó nunca chama', () => {
  assert.deepEqual(lacuna().espelhar('ci_verde', 'MERGE_QUEUE'), []);
  assert.deepEqual(lacuna().espelhar('assinado', 'DONE'), []);
  const no = lacuna({ task_id: 'DEMO', tipo: 'no' });
  assert.deepEqual(no.espelhar('despacho', 'BUILDING', undefined, SESSAO), []);
  assert.deepEqual(no.espelhar('limite', 'CIRCUIT_BREAKER_TRIPPED'), []);
  tomar(no.ctx('despacho', SESSAO));
  assert.equal(noDaTarefa(no.amb, no.t), 'DEMO');
  assert.deepEqual(no.chamadas, []);
});

test('o nó da lacuna é o campo `no` da caixa; vazio ou ausente é undefined; resposta sem JSON é erro de infra', () => {
  const lido = (stdout: string) => { const m = lacuna({}, ok(stdout)); return noDaTarefa(m.amb, m.t); };
  assert.equal(lido('{"no":" HARNESS "}'), 'HARNESS');
  assert.equal(lido('{"no":""}'), undefined);
  assert.equal(lido('{}'), undefined);
  for (const ruim of ['nada', 'null']) assert.throws(() => lido(ruim), recusa(1, /não devolveu JSON/));
});

test('sessões do dia saem da linha do pulso; sem a linha é erro de infra', () => {
  const contadas = (stdout: string) => sessoesNaCaixa(lacuna({}, ok(stdout)).amb, SESSAO);
  assert.equal(contadas('LOTE 0/5 · ABERTO\nSESSOES HOJE 12/8\n'), 12);
  assert.throws(() => contadas('LOTE 0/5\n'), recusa(1, /SESSOES HOJE/));
});

/** Contra a caixa de verdade (BRIEF §4.10 [?]), em pastas temporárias. */
function caixaReal() {
  const pasta = pastaNova();
  const env = {
    ...process.env,
    LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
    LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
    LACUNAS_TOOLS_DIR: join(pasta, 'tools'),
  };
  const caixa = executor(process.execPath, [fileURLToPath(new URL('../../scripts/lacunas.mjs', import.meta.url))], pasta, env);
  const nova = (n = 1): string => {
    const add = caixa(['add', '--local', `a.ts:${n}`, '--classe', 'defeito', '--o-que', `de mentira ${n}`, '--evidencia', 'e',
      '--dominio', 'engenharia', '--gravidade', 'G4', '--exposicao', 'E4', '--deteccao', 'ruidoso', '--certeza', 'assumido', '--no', 'DEMO']);
    assert.equal(add.status, 0, add.stderr);
    return /L-\d{8}-\d{6}-[0-9a-f]{4}/.exec(add.stdout)?.[0] as string;
  };
  const id = nova();
  const amb = ambienteFalso({ caixa, agora: () => new Date() });
  const ctx = (evento: Evento, opcoes: Opcoes = {}, muda: Partial<EstadoTarefa> = {}): Contexto =>
    ({ amb, evento, opcoes, tarefa: tarefa({ task_id: id, tipo: 'lacuna', ...muda }) });
  return {
    amb, ctx, nova,
    despachar: (sessao: string, muda: Partial<EstadoTarefa> = {}) => tomar(ctx('despacho', { rotina: 'linha', sessao }, muda)),
    /** O `sincronizar` de verdade, com o PR 7 no estado dado e tocando o arquivo da lacuna. */
    sincronizar: async (state?: string, mergedAt?: string) => {
      const { sincronizar } = await import(new URL('../../scripts/lacunas.mjs', import.meta.url).href);
      sincronizar(env.LUMINARIS_LACUNAS_DIR, { prs: new Map(state ? [['7', { state, mergedAt }]] : []), arquivosDoPr: () => ['a.ts'] });
    },
    lida: () => JSON.parse(caixa(['show', id]).stdout) as { despachos: number; estado: string; posse?: { modo: string }; pr?: string },
  };
}

test('caixa real: repetir o tomar da mesma sessão é aceito e não conta outro despacho; outra sessão é recusada', () => {
  const m = caixaReal();
  m.despachar('s1');
  m.despachar('s1');
  assert.deepEqual([m.lida().despachos, m.lida().estado], [1, 'em-sessao']);
  assert.throws(() => m.despachar('s2'), recusa(3, /posse viva/));
  assert.equal(noDaTarefa(m.amb, m.ctx('despacho').tarefa), 'DEMO');
  assert.equal(sessoesNaCaixa(m.amb, { rotina: 'linha' }), 1);
  // a posse que a caixa de verdade imprime é a que o motor reconhece, só para a sessão dona e no mesmo modo
  const de = (sessao: string, muda = {}) => posseDaSessao(m.ctx('despacho', { rotina: 'linha', sessao }, muda));
  assert.ok(de(' s1 ') instanceof Date);
  assert.deepEqual([de('s2'), de('s1', { pr: 7 })], [undefined, undefined]);
});

test('caixa real: a oitava sessão, cuja gravação falhou depois do tomar, repete e entra; a nona é barrada', async () => {
  const m = caixaReal();
  for (let n = 2; n <= 8; n++) m.despachar(`s${n}`, { task_id: m.nova(n) });
  const [oitava, nona] = [m.ctx('despacho').tarefa.task_id, m.nova(9)];
  for (const task_id of [oitava, nona]) gravarEstado(m.amb.raiz, tarefa({ task_id, tipo: 'lacuna' }));
  const vai = (id: string, sessao: string) => transicionar(m.amb, id, 'despacho', { rotina: 'linha', sessao });
  m.despachar('s1'); // a caixa contou, e o motor parou antes de gravar
  assert.equal(sessoesNaCaixa(m.amb, { rotina: 'linha' }), 8);
  await assert.rejects(vai(oitava, 'outra'), recusa(4, /teto de 8 sessões/));
  await vai(oitava, 's1');
  assert.equal(lerEstado(m.amb.raiz, oitava)?.estado, 'BUILDING');
  assert.equal(sessoesNaCaixa(m.amb, { rotina: 'linha' }), 8);
  await assert.rejects(vai(nona, 's9'), recusa(4, /teto de 8 sessões/));
});

test('caixa real: PR, correção e fim da correção deixam a lacuna em-pr e sem posse; repetir é seguro', () => {
  const m = caixaReal();
  const saiu = (muda: Partial<EstadoTarefa> = {}) =>
    espelharNaCaixa(m.ctx('saida_lida', {}, muda), 'STATIC_GATES', { fatos: { pr: PR } }, '');
  m.despachar('s1');
  saiu();
  saiu();
  assert.deepEqual([m.lida().estado, m.lida().pr, m.lida().posse], ['em-pr', '7', undefined]);
  m.despachar('s2', { pr: 7 });
  assert.equal(m.lida().posse?.modo, 'correcao');
  saiu({ pr: 7 });
  saiu({ pr: 7 });
  assert.deepEqual([m.lida().estado, m.lida().posse], ['em-pr', undefined]);
});

test('caixa real: o quarto despacho sai 4 e a lacuna vai ao dono', () => {
  const m = caixaReal();
  for (const sessao of ['s1', 's2', 's3']) {
    m.despachar(sessao);
    espelharNaCaixa(m.ctx('saida_lida'), 'BUILDING', { fatos: {} }, '');
    assert.equal(m.lida().estado, 'aberta');
  }
  assert.throws(() => m.despachar('s4'), recusa(4, /teto de tentativas/));
  assert.equal(m.lida().estado, 'com-dono');
});

test('caixa real: a resposta do dono e o despacho seguinte valem com o sincronizar no meio; correção só se o PR segue aberto', async () => {
  const casos = [['CIRCUIT_BREAKER_TRIPPED', 'dono_libera'], ['BLOCKED_AMBIGUITY', 'spec_entregue']] as const;
  for (const [parada, evento] of casos) {
    for (const state of [undefined, 'OPEN', 'CLOSED', 'MERGED'] as const) {
      const m = caixaReal();
      const spec = join(m.amb.repo, SPEC);
      mkdirSync(dirname(spec), { recursive: true });
      writeFileSync(spec, 'BRIEF novo\n');
      const amb = { ...m.amb, gh: () => ok(JSON.stringify({ state, headRefOid: 'd'.repeat(40) })) };
      const pr = state && 7;
      m.despachar('s1');
      if (pr) espelharNaCaixa(m.ctx('saida_lida'), 'STATIC_GATES', { fatos: { pr: PR } }, '');
      const mergedAt = state === 'MERGED' ? new Date().toISOString() : undefined;
      espelharNaCaixa(m.ctx('limite', {}, { pr }), parada, { fatos: {} }, 'parou');
      await m.sincronizar(state, mergedAt);
      assert.equal(m.lida().estado, 'com-dono', `${evento} ${state}: o sincronizar antes da resposta`);

      const id = m.ctx('despacho').tarefa.task_id;
      const parar = () => gravarEstado(amb.raiz, tarefa({ task_id: id, tipo: 'lacuna', estado: parada, pr, spec_hash: 'c'.repeat(64) }));
      const responde = () => transicionar(amb, id, evento, evento === 'dono_libera' ? { frase: 'ok', sessao: 's0' } : {});
      parar();
      await responde();
      const aberto = state === 'OPEN';
      assert.equal(m.lida().estado, aberto ? 'em-pr' : 'aberta', `${evento} ${state}`);
      const depois = lerEstado(amb.raiz, id);
      assert.equal(depois?.pr, aberto ? 7 : undefined);

      m.despachar('s2', { pr: depois?.pr });
      await m.sincronizar(state, mergedAt);
      assert.deepEqual([m.lida().estado, m.lida().posse?.modo], aberto ? ['em-pr', 'correcao'] : ['em-sessao', 'sessao'],
        `${evento} ${state}: o sincronizar antes do PR novo`);
      parar(); // a gravação do motor não ficou: repetir não tira a posse de quem já entrou
      await responde();
      assert.equal(m.lida().posse?.modo, aberto ? 'correcao' : 'sessao');

      if (aberto) continue; // sem PR aberto, a tentativa nova publica outro
      espelharNaCaixa(m.ctx('saida_lida'), 'STATIC_GATES', { fatos: { pr: { ...PR, numero: 8 } } }, '');
      assert.deepEqual([m.lida().estado, m.lida().pr, m.lida().posse], ['em-pr', '8', undefined]);
    }
  }
});
