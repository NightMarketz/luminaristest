import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ErroDoMotor } from '../engine/erros.ts';
import { lerPr, somenteLeitura } from '../engine/merge-queue.ts';
import { avaliar } from '../engine/maquina.ts';
import { type Executor, executor } from '../engine/processo.ts';
import limitesJson from '../limits.json' with { type: 'json' };
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { Limites } from '../schemas/limites.ts';

const head = 'b'.repeat(40);
const gh = (stdout: string, status = 0, chamadas: string[][] = []): Executor => (args) => {
  chamadas.push([...args]);
  return { status, stdout, stderr: status ? 'HTTP 502\nresto' : '' };
};
const infraCom = (padrao: RegExp) => (e: unknown) => e instanceof ErroDoMotor && e.codigo === 1 && padrao.test(e.message);

const naFila: EstadoTarefa = {
  versao: 1, task_id: 'HARNESS', tipo: 'no', estado: 'MERGE_QUEUE', spec_id: 'x', autorizacao: 'executa', attempt: 1,
  rodada_revisao: 0, pr: 7, saidas: [], atualizado_em: '2026-12-03T12:00:00.000Z',
};

test('merge_observado só com o PR MERGED, lido por gh pr view', () => {
  for (const [state, ok] of [['MERGED', true], ['OPEN', false], ['CLOSED', false]] as const) {
    const chamadas: string[][] = [];
    const pr = lerPr(gh(JSON.stringify({ state, headRefOid: head }), 0, chamadas), 7);
    assert.deepEqual(chamadas, [['pr', 'view', '7', '--json', 'state,headRefOid']]);
    assert.equal(avaliar(naFila, 'merge_observado', { limites: Limites.parse(limitesJson), pr }).ok, ok, state);
  }
});

test('gh que falha ou responde fora do esperado é erro de infra, não estado do PR', () => {
  assert.throws(() => lerPr(gh('', 1), 7), infraCom(/HTTP 502/));
  assert.throws(() => lerPr(gh('não é json'), 7), infraCom(/inesperada/));
  assert.throws(() => lerPr(gh(JSON.stringify({ state: 'DRAFT', headRefOid: head })), 7), infraCom(/inesperada/));
});

test('o motor não mergeia: comando que escreve no GitHub não passa', () => {
  const chamadas: string[][] = [];
  const preso = somenteLeitura(gh('', 0, chamadas));
  for (const args of [['pr', 'merge', '7'], ['pr', 'ready', '7'], ['pr', 'close', '7'], ['api', '-X', 'PUT']]) {
    assert.throws(() => preso(args), infraCom(/só lê/));
  }
  assert.deepEqual(chamadas, []);
});

test('executor: o argumento chega como foi escrito, sem shell; programa que não roda é erro de infra', () => {
  const frase = 'pode & "refazer" %PATH% $HOME; 100%';
  const eco = executor(process.execPath, ['-e', 'process.stdout.write(process.argv[1]); process.exitCode = 5'], process.cwd(), process.env);
  assert.deepEqual(eco([frase]), { status: 5, stdout: frase, stderr: '' });
  assert.throws(() => executor('programa-que-nao-existe', [], process.cwd(), process.env)([]), infraCom(/não rodei/));
});
