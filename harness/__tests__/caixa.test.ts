import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { acrescentar, lerTrilha } from '../engine/auditoria.ts';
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
  /** Quem abriu a sessão: a última linha de `despacho` da trilha. Sem ela o motor não solta nada. */
  const abrir = (rotina: string, sessao: string): void => acrescentar(amb.raiz, {
    versao: 1, ts: '2026-12-03T14:00:00.000Z', ator: 'motor', tipo: 'transicao', task_id: ID, de: 'PLAN_APPROVED', para: 'BUILDING',
    evento: 'despacho', comando: JSON.stringify({ rotina, sessao }),
  });
  abrir('linha', 's1');
  const ctx = (evento: Evento, opcoes: Opcoes = {}): Contexto => ({ amb, tarefa: t, evento, opcoes });
  const espelhar = (evento: Evento, para: Estado, colhido: Colhido = { fatos: {} }, opcoes: Opcoes = {}): string[][] => {
    chamadas.length = 0;
    espelharNaCaixa(ctx(evento, opcoes), para, colhido, 'o motivo');
    return [...chamadas];
  };
  return { amb, t, chamadas, ctx, espelhar, abrir };
}

/** A identidade que o motor passa ao `soltar`: só a posse desta sessão, nunca a de outra. */
const DE_S1 = ['--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's1'];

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
  assert.deepEqual(lacuna({ pr: 7 }).espelhar('saida_lida', 'STATIC_GATES', { fatos: { pr: PR } }), [emPr, ['soltar', ID, ...DE_S1]]);
  for (const pr of [undefined, { ...PR, estado: 'CLOSED' as const }]) {
    assert.deepEqual(lacuna().espelhar('saida_lida', 'BUILDING', { fatos: { pr } }), [['soltar', ID, ...DE_S1]]);
  }
  // quem abriu a sessão é a última linha de despacho da trilha
  const outra = lacuna();
  outra.abrir('outra', 's9');
  assert.deepEqual(outra.espelhar('saida_lida', 'BUILDING', { fatos: {} }),
    [['soltar', ID, '--ferramenta', 't3', '--rotina', 'outra', '--sessao', 's9']]);
});

test('sem linha de despacho na trilha o motor não solta a posse de ninguém (127f)', () => {
  const m = lacuna();
  const vazia = { ...m, amb: { ...m.amb, raiz: join(m.amb.raiz, 'outra-trilha') } };
  const chamadas: string[][] = [];
  vazia.amb.caixa = (args) => { chamadas.push([...args]); return ok(); };
  espelharNaCaixa({ amb: vazia.amb, tarefa: m.t, evento: 'saida_lida', opcoes: {} }, 'BUILDING', { fatos: {} }, '');
  assert.deepEqual(chamadas, []);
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
  let relogio = 0;
  const amb = ambienteFalso({ caixa, agora: () => new Date() });
  const ctx = (evento: Evento, opcoes: Opcoes = {}, muda: Partial<EstadoTarefa> = {}): Contexto =>
    ({ amb, evento, opcoes, tarefa: tarefa({ task_id: id, tipo: 'lacuna', ...muda }) });
  return {
    amb, ctx, nova,
    /** Como o motor: toma a posse e, tomada, deixa na trilha quem abriu a sessão. */
    despachar: (sessao: string, muda: Partial<EstadoTarefa> = {}) => {
      const c = ctx('despacho', { rotina: 'linha', sessao }, muda);
      tomar(c);
      acrescentar(amb.raiz, {
        versao: 1, ts: new Date(Date.UTC(2026, 11, 3, 12, 0, relogio++)).toISOString(), ator: 'motor', tipo: 'transicao',
        task_id: c.tarefa.task_id, de: 'PLAN_APPROVED', para: 'BUILDING', evento: 'despacho',
        comando: JSON.stringify({ rotina: 'linha', sessao }),
      });
    },
    caixa,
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

const naFila = (turno: string): string => readdirSync(turno).map((n) => readFileSync(join(turno, n), 'utf8')).join('\n');

/** A caixa e o motor, com a tarefa gravada: `vai` é o `transicionar` de verdade. */
function comMotor() {
  const m = caixaReal();
  const id = m.ctx('despacho').tarefa.task_id;
  const grava = (muda: Partial<EstadoTarefa> = {}) => gravarEstado(m.amb.raiz, tarefa({ task_id: id, tipo: 'lacuna', ...muda }));
  const vai = (evento: Evento, opcoes: Opcoes = {}) => transicionar(m.amb, id, evento, opcoes);
  const sessoes = (n: number) => { // n sessões já feitas e soltas, só na caixa
    for (let i = 1; i <= n; i++) { m.despachar(`a${i}`); m.caixa(['soltar', id]); }
  };
  return { ...m, id, grava, vai, sessoes, estado: () => lerEstado(m.amb.raiz, id) };
}

test('uma parada, um ok: o 4º despacho põe a lacuna com o dono e para o motor juntos; um ok zera as duas contagens', async () => {
  const m = comMotor();
  m.grava();
  m.sessoes(3); // a caixa já contou 3 e o motor ainda não gastou tentativa (reprova + re-despacho)
  assert.equal(m.lida().despachos, 3);
  await assert.rejects(m.vai('despacho', { rotina: 'linha', sessao: 's4' }), recusa(4, /teto de tentativas \(3\)/));
  assert.equal(m.lida().estado, 'com-dono');
  assert.deepEqual([m.estado()?.estado, m.estado()?.attempt], ['CIRCUIT_BREAKER_TRIPPED', 0]);
  const ultima = lerTrilha(m.amb.raiz).at(-1);
  assert.deepEqual([ultima?.evento, ultima?.tipo, ultima?.para], ['despacho', 'transicao', 'CIRCUIT_BREAKER_TRIPPED']);
  assert.match(ultima?.comando ?? '', /teto de tentativas/);
  assert.match(naFila(m.amb.turno), new RegExp(m.id));
  // repetir não abre sessão: o motor parou, e a chamada não vira "repetido"
  await assert.rejects(m.vai('despacho', { rotina: 'linha', sessao: 's4' }), recusa(3, /não vale em CIRCUIT_BREAKER_TRIPPED/));
  // um ok, duas contagens zeradas
  await m.vai('dono_libera', { frase: 'pode seguir', sessao: 's0' });
  assert.deepEqual([m.estado()?.estado, m.estado()?.attempt, m.lida().estado], ['PLAN_APPROVED', 0, 'aberta']);
  await m.vai('despacho', { rotina: 'linha', sessao: 's4' });
  assert.deepEqual([m.estado()?.estado, m.lida().estado], ['BUILDING', 'em-sessao']);
  assert.equal(m.lida().despachos, 4);
});

test('uma parada, um ok: a sessão nova que a caixa recusa com a tarefa em BUILDING também para o motor', async () => {
  const m = comMotor();
  m.grava();
  await m.vai('despacho', { rotina: 'linha', sessao: 's1' });
  m.caixa(['soltar', m.id]);
  m.sessoes(2); // com a de cima, 3 sessões na caixa
  assert.equal(m.lida().despachos, 3);
  await assert.rejects(m.vai('despacho', { rotina: 'linha', sessao: 's4' }), recusa(4, /teto de tentativas/));
  assert.deepEqual([m.estado()?.estado, m.lida().estado], ['CIRCUIT_BREAKER_TRIPPED', 'com-dono']);
  await m.vai('dono_libera', { frase: 'pode seguir', sessao: 's0' });
  await m.vai('despacho', { rotina: 'linha', sessao: 's4' });
  assert.deepEqual([m.estado()?.estado, m.lida().estado], ['BUILDING', 'em-sessao']);
});

test('f02f: parada do motor (limite) depois de 3 sessões: o ok do dono recomeça a conta da caixa, e a 4ª sessão entra', async () => {
  const m = comMotor();
  m.sessoes(3);
  m.grava({ estado: 'CIRCUIT_BREAKER_TRIPPED', attempt: 3 });
  espelharNaCaixa(m.ctx('limite'), 'CIRCUIT_BREAKER_TRIPPED', { fatos: {} }, 'tentativa 3 de 3');
  assert.equal(m.lida().estado, 'com-dono');
  await m.vai('dono_libera', { frase: 'pode seguir', sessao: 's0' });
  assert.deepEqual([m.estado()?.estado, m.estado()?.attempt, m.lida().estado], ['PLAN_APPROVED', 0, 'aberta']);
  await m.vai('despacho', { rotina: 'linha', sessao: 's4' }); // antes: saía 4 de novo e a lacuna voltava ao dono
  assert.deepEqual([m.estado()?.estado, m.lida().estado], ['BUILDING', 'em-sessao']);
});

test('127f: o fim de uma sessão só solta a posse dela, nunca a de outra rotina', () => {
  const m = comMotor();
  m.despachar('s1');
  m.caixa(['soltar', m.id]); // s1 já tinha soltado
  const toma = m.caixa(['tomar', m.id, '--ferramenta', 't3', '--rotina', 'outra', '--sessao', 'x']);
  assert.equal(toma.status, 0, toma.stderr);
  espelharNaCaixa(m.ctx('saida_lida'), 'BUILDING', { fatos: {} }, '');
  assert.deepEqual([m.lida().estado, m.lida().posse?.modo], ['em-sessao', 'sessao']);
  // sem PR o fim da sessão da própria rotina solta a dela
  const mesma = comMotor();
  mesma.despachar('s1');
  espelharNaCaixa(mesma.ctx('saida_lida'), 'BUILDING', { fatos: {} }, '');
  assert.deepEqual([mesma.lida().estado, mesma.lida().posse], ['aberta', undefined]);
});
