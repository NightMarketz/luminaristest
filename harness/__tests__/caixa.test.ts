import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executor } from '../engine/processo.ts';
import { escrever, mundo, NO, pastaNova } from './apoio.ts';

const ID = 'L-20261203-000000-0001';
const ROTINA = ['--rotina', 'linha', '--sessao', 's1'] as const;

const comandos = (chamadas: string[][]): string[] => chamadas.map((c) => c[0] as string);

function lacuna(muda: Parameters<ReturnType<typeof mundo>['semear']>[0] = {}) {
  const m = mundo();
  m.semear({ task_id: ID, tipo: 'lacuna', estado: 'PLAN_APPROVED', ...muda });
  return m;
}

const envelope = (m: ReturnType<typeof mundo>, muda: Record<string, unknown>) => escrever(m.repo, 'saida.json', JSON.stringify({
  versao: 1, task_id: ID, attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'b', arquivos_tocados: [],
  gates_locais: [], lacunas_registradas: [], resumo: 'r', ...muda,
}));

test('a caixa recusa o tomar: o motor sai com o código dela e não grava', async () => {
  const m = lacuna();
  m.caixa.recusa = { comando: 'tomar', status: 3, stderr: 'RECUSADO: posse viva de outra sessão\n' };
  const r = await m.rodar('transicao', ID, 'despacho', ...ROTINA);
  assert.equal(r.codigo, 3);
  assert.match(r.erro, /^RECUSA caixa tomar: RECUSADO: posse viva/);
  assert.equal(m.estado(ID)?.estado, 'PLAN_APPROVED');
  assert.equal(m.estado(ID)?.attempt, 0);
  assert.equal(m.trilha().length, 0);
  m.caixa.recusa = { comando: 'tomar', status: 4, stderr: 'RECUSADO teto de tentativas (3)\n' };
  assert.equal((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 4);
  assert.equal(m.trilha().length, 0);
});

test('despacho de lacuna: toma a posse; repetido só repete o tomar; sessão nova passa por ela', async () => {
  const m = lacuna();
  assert.equal((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 0);
  assert.deepEqual(m.caixa.chamadas.at(-1), ['tomar', ID, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's1']);
  m.caixa.chamadas.length = 0;
  assert.match((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).saida, /^repetido/);
  assert.deepEqual(comandos(m.caixa.chamadas), ['tomar']);
  m.caixa.recusa = { comando: 'tomar', status: 3, stderr: 'RECUSADO\n' };
  assert.equal((await m.rodar('transicao', ID, 'despacho', '--rotina', 'linha', '--sessao', 's2')).codigo, 3);
  assert.equal(m.trilha().length, 1);
});

test('teto do dia soma as sessões que a caixa conta com os despachos de nó da trilha', async () => {
  const m = lacuna();
  m.semear({ estado: 'PLAN_APPROVED' });
  assert.equal((await m.rodar('transicao', NO, 'despacho', ...ROTINA)).codigo, 0);
  m.caixa.sessoesHoje = 7;
  assert.equal((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 4);
  assert.equal(comandos(m.caixa.chamadas).includes('tomar'), false);
});

test('saída lida: PR aberto marca em-pr; sem PR solta; correção marca em-pr e solta a posse', async () => {
  const comPr = lacuna({ estado: 'BUILDING', attempt: 1 });
  assert.equal((await comPr.rodar('transicao', ID, 'saida_lida', '--saida', envelope(comPr, { pr: 7 }))).codigo, 0);
  assert.deepEqual(comPr.caixa.chamadas, [['set', ID, '--estado', 'em-pr', '--destino', 'PR #7', '--pr', '7']]);

  const semPr = lacuna({ estado: 'BUILDING', attempt: 1 });
  assert.equal((await semPr.rodar('transicao', ID, 'saida_lida', '--saida', envelope(semPr, { codigo_declarado: 'GATE_FAILED' }))).codigo, 0);
  assert.deepEqual(semPr.caixa.chamadas, [['soltar', ID]]);
  // a tentativa nova foi aberta pela saída: o despacho da mesma sessão volta a passar pela caixa
  semPr.caixa.chamadas.length = 0;
  assert.equal((await semPr.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 0);
  assert.deepEqual(comandos(semPr.caixa.chamadas), ['pulso', 'tomar']);

  const correcao = lacuna({ estado: 'BUILDING', attempt: 2, pr: 7 });
  assert.equal((await correcao.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 0);
  assert.equal(correcao.caixa.chamadas.at(-1)?.at(-1), '--correcao');
  correcao.caixa.chamadas.length = 0;
  assert.equal((await correcao.rodar('transicao', ID, 'saida_lida', '--saida', envelope(correcao, { attempt: 2, pr: 7 }))).codigo, 0);
  assert.deepEqual(comandos(correcao.caixa.chamadas), ['set', 'soltar']);
});

test('paradas e fim: ambiguidade e limite vão ao dono, cancelar descarta, evento fora da tabela não chama', async () => {
  const duvida = lacuna({ estado: 'BUILDING', attempt: 1 });
  const saida = envelope(duvida, { codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio: { pergunta: 'qual das\nduas?', opcoes: ['a', 'b'] } });
  assert.equal((await duvida.rodar('transicao', ID, 'ambiguidade', '--saida', saida)).codigo, 0);
  assert.deepEqual(duvida.caixa.chamadas, [['set', ID, '--estado', 'com-dono', '--destino', 'fork: qual das duas?']]);

  const estouro = lacuna({ estado: 'BUILDING', attempt: 3 });
  assert.equal((await estouro.rodar('transicao', ID, 'limite', '--motivo', 'três tentativas')).codigo, 0);
  assert.deepEqual(estouro.caixa.chamadas.at(-1)?.slice(0, 5), ['set', ID, '--estado', 'com-dono', '--destino']);
  assert.match(estouro.caixa.chamadas.at(-1)?.[5] ?? '', /três tentativas/);

  estouro.caixa.chamadas.length = 0;
  assert.equal((await estouro.rodar('transicao', ID, 'dono_libera', '--frase', 'pode', '--sessao', 's9')).codigo, 0);
  assert.deepEqual(estouro.caixa.chamadas, []);
  assert.equal((await estouro.rodar('transicao', ID, 'dono_cancela', '--frase', '--desisto', '--sessao', 's9')).codigo, 0);
  assert.deepEqual(estouro.caixa.chamadas, [['set', ID, '--estado', 'descartada', '--destino', '· --desisto']]);
});

test('o nó da lacuna vem do campo `no` da caixa', async () => {
  const m = lacuna({ estado: 'SPEC_LOCKED' });
  m.caixa.no = '';
  assert.equal((await m.rodar('transicao', ID, 'plano_aprovado')).codigo, 3);
  assert.deepEqual(m.caixa.chamadas, [['show', ID]]);
});

/** §4.10 [?]: contra a caixa de verdade, em pastas temporárias. */
test('caixa real: repetir o tomar da mesma sessão é aceito e não conta outro despacho', () => {
  const pasta = pastaNova();
  const env = {
    ...process.env,
    LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
    LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
    LACUNAS_TOOLS_DIR: join(pasta, 'tools'),
  };
  const script = fileURLToPath(new URL('../../scripts/lacunas.mjs', import.meta.url));
  const caixa = executor(process.execPath, [script], pasta, env);
  const add = caixa(['add', '--local', 'a.ts:1', '--classe', 'defeito', '--o-que', 'de mentira', '--evidencia', 'e',
    '--dominio', 'engenharia', '--gravidade', 'G4', '--exposicao', 'E4', '--deteccao', 'ruidoso', '--certeza', 'assumido', '--no', NO]);
  assert.equal(add.status, 0, add.stderr);
  const id = /L-\d{8}-\d{6}-[0-9a-f]{4}/.exec(add.stdout)?.[0] as string;
  const tomar = (sessao: string) => caixa(['tomar', id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', sessao]);
  const lida = () => JSON.parse(caixa(['show', id]).stdout) as { despachos: number; estado: string; no: string };
  assert.equal(tomar('s1').status, 0);
  const repetida = tomar('s1');
  assert.equal(repetida.status, 0, repetida.stderr);
  assert.deepEqual([lida().despachos, lida().estado, lida().no], [1, 'em-sessao', NO]);
  assert.equal(tomar('s2').status, 3);
  assert.match(caixa(['pulso', '--rotina', 'linha']).stdout, /^SESSOES HOJE 1\//m);
});

/** Achado A2 da revisão do PR #1515: o passo 3c do `maestro.md` manda soltar e repetir o `despacho` da mesma sessão. */
test('despacho repetido da mesma sessão volta a tomar a posse; recusa da caixa vira o código do despacho', async () => {
  const m = lacuna();
  assert.equal((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).codigo, 0);
  for (const status of [3, 4]) {
    m.caixa.recusa = { comando: 'tomar', status, stderr: 'RECUSADO\n' };
    const r = await m.rodar('transicao', ID, 'despacho', ...ROTINA);
    assert.equal(r.codigo, status, r.saida);
    assert.match(r.erro, /^RECUSA caixa tomar: RECUSADO/);
  }
  assert.equal(m.trilha().length, 1);
  // no teto de sessões do dia a repetição legítima continua saindo 0
  m.caixa.recusa = undefined;
  m.caixa.sessoesHoje = 8;
  assert.match((await m.rodar('transicao', ID, 'despacho', ...ROTINA)).saida, /^repetido/);
});

test('caixa real: depois do soltar, o despacho repetido retoma a posse e outra rotina é recusada', async () => {
  const pasta = pastaNova();
  const env = {
    ...process.env,
    LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'),
    LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
    LACUNAS_TOOLS_DIR: join(pasta, 'tools'),
    LUMINARIS_HARNESS_DIR: join(pasta, 'harness'),
  };
  const caixa = executor(process.execPath, [fileURLToPath(new URL('../../scripts/lacunas.mjs', import.meta.url))], pasta, env);
  const add = caixa(['add', '--local', 'a.ts:1', '--classe', 'defeito', '--o-que', 'de mentira', '--evidencia', 'e',
    '--dominio', 'engenharia', '--gravidade', 'G4', '--exposicao', 'E4', '--deteccao', 'ruidoso', '--certeza', 'assumido', '--no', NO]);
  assert.equal(add.status, 0, add.stderr);
  const id = /L-\d{8}-\d{6}-[0-9a-f]{4}/.exec(add.stdout)?.[0] as string;
  const m = mundo();
  (m.amb as { caixa: unknown }).caixa = caixa;
  m.semear({ task_id: id, tipo: 'lacuna', estado: 'PLAN_APPROVED' });
  const despacha = () => m.rodar('transicao', id, 'despacho', '--rotina', 'maestro', '--sessao', 's1');
  const primeiro = await despacha();
  assert.equal(primeiro.codigo, 0, primeiro.erro);
  assert.equal(caixa(['soltar', id]).status, 0);
  const segundo = await despacha();
  assert.equal(segundo.codigo, 0, segundo.erro);
  const outra = caixa(['tomar', id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 'outra']);
  assert.equal(outra.status, 3, `outra rotina tomou a lacuna: ${outra.stdout}`);
});
