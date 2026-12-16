import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  arquivoDaTrava, arquivoDoEstado, comTrava, gravarEstado, lerEstado, listarEstados, prepararEstado, raizDoHarness,
} from '../engine/armazem.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { escrever, pastaNova } from './pastas.ts';

const tarefa: EstadoTarefa = {
  versao: 1, task_id: 'HARNESS', tipo: 'no', estado: 'INTAKE', spec_id: 'docs/x-brief.md', autorizacao: 'executa',
  attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-03T12:00:00.000Z',
};
const harness = fileURLToPath(new URL('..', import.meta.url));
const fixture = ['--import', 'tsx', join(harness, '__tests__', 'fixtures', 'segurar-trava.ts')];
const codigo = (n: number) => (e: unknown) => e instanceof ErroDoMotor && e.codigo === n;

test('o estado mora em <git-common-dir>/harness; a variável troca o lugar', () => {
  const comum = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: harness, encoding: 'utf8' }).trim();
  assert.equal(resolve(raizDoHarness({}, harness)), resolve(comum, 'harness'));
  assert.equal(raizDoHarness({ LUMINARIS_HARNESS_DIR: '/outro' }, harness), '/outro');
});

test('grava, lê e lista; preparar não muda nada até publicar; não sobra temporário', () => {
  const raiz = pastaNova();
  assert.equal(lerEstado(raiz, 'HARNESS'), undefined);
  assert.deepEqual(listarEstados(raiz), []);
  gravarEstado(raiz, tarefa);
  gravarEstado(raiz, { ...tarefa, attempt: 2 });
  assert.equal(lerEstado(raiz, 'HARNESS')?.attempt, 2);
  prepararEstado(raiz, { ...tarefa, attempt: 5 }).descartar();
  assert.deepEqual(listarEstados(raiz), [{ ...tarefa, attempt: 2 }]);
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
});

test('arquivo ilegível, fora do contrato ou de versão maior é erro de infra', () => {
  const raiz = pastaNova();
  for (const conteudo of ['{', JSON.stringify({ ...tarefa, estado: 'VOANDO' }), JSON.stringify({ ...tarefa, versao: 2 })]) {
    escrever(raiz, 'estado/HARNESS.json', conteudo);
    assert.throws(() => lerEstado(raiz, 'HARNESS'), codigo(1));
  }
  assert.throws(() => lerEstado(raiz, 'HARNESS'), /versao 2/);
});

test('task_id fora do padrão não vira caminho', () => {
  assert.throws(() => arquivoDoEstado(pastaNova(), '../fora'), codigo(2));
});

test('a trava é solta ao fim, inclusive quando o trabalho falha', async () => {
  const raiz = pastaNova();
  await assert.rejects(comTrava(raiz, ['HARNESS'], () => { throw new Error('caiu'); }), /caiu/);
  assert.equal(existsSync(arquivoDaTrava(raiz, 'HARNESS')), false);
});

test('várias tarefas: uma ocupada impede todas e nenhuma trava sobra', async () => {
  const raiz = pastaNova();
  await comTrava(raiz, ['NO-B'], async () => {
    await assert.rejects(comTrava(raiz, ['NO-B', 'NO-A'], () => assert.fail('não devia rodar')), codigo(1));
    assert.equal(existsSync(arquivoDaTrava(raiz, 'NO-A')), false);
    assert.equal(existsSync(arquivoDaTrava(raiz, 'NO-B')), true);
  });
});

for (const orfa of [false, true]) {
  test(`corrida de dois processos por uma trava ${orfa ? 'órfã' : 'livre'}: sempre um só ganhador (10 largadas)`, async () => {
    const morto = spawnSync(process.execPath, ['-e', '']).pid;
    for (let vez = 0; vez < 10; vez++) {
      const raiz = pastaNova();
      gravarEstado(raiz, tarefa);
      if (orfa) writeFileSync(arquivoDaTrava(raiz, 'HARNESS'), JSON.stringify({ pid: morto, desde: Date.now() }));
      const largada = join(raiz, 'largada');
      const filhos = ['A', 'B'].map((nome) => spawn(process.execPath, [...fixture, raiz, 'HARNESS', nome, largada], { cwd: harness }));
      const disse = (texto: string) => Promise.all(filhos.map((f) => new Promise<string>((fim) => {
        f.stdout.on('data', (d) => String(d).includes(texto) && fim(texto));
        f.once('exit', (c) => fim(`saiu ${c}`));
      })));
      assert.deepEqual(await disse('PRONTO'), ['PRONTO', 'PRONTO']);
      const fim = disse('PEGOU');
      writeFileSync(largada, '');
      const resultado = await fim;
      const gravou = lerEstado(raiz, 'HARNESS')?.autorizacao;
      await Promise.all(filhos.filter((f) => f.exitCode === null).map((f) => new Promise((saiu) => f.once('exit', saiu).stdin.end())));
      assert.deepEqual([...resultado].sort(), ['PEGOU', 'saiu 1'], `largada ${vez}`);
      assert.equal(gravou, ['A', 'B'][resultado.indexOf('PEGOU')]);
      assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
    }
  });
}

test('queda entre escrever e renomear: o estado anterior fica inteiro e a próxima execução retoma', async () => {
  const raiz = pastaNova();
  gravarEstado(raiz, tarefa);
  const cai = `import('./engine/armazem.ts').then((a) => a.comTrava(process.argv[1], ['HARNESS'], () => {
    a.prepararEstado(process.argv[1], { ...a.lerEstado(process.argv[1], 'HARNESS'), attempt: 9 }); process.kill(process.pid, 'SIGKILL'); }))`;
  spawnSync(process.execPath, ['--import', 'tsx', '-e', cai, raiz], { cwd: harness });
  assert.deepEqual(readdirSync(join(raiz, 'estado')).map((n) => n.replace(/\d+/, 'PID')), ['HARNESS.json', 'HARNESS.json.PID.tmp', 'HARNESS.lock']);
  assert.deepEqual(listarEstados(raiz), [tarefa]);
  await comTrava(raiz, ['HARNESS'], () => gravarEstado(raiz, { ...tarefa, attempt: 1 }));
  assert.equal(lerEstado(raiz, 'HARNESS')?.attempt, 1);
});

test('trava de processo vivo não é roubada, nem vazia recém-criada; vazia velha ou com mais de 6 h é órfã', async () => {
  const raiz = pastaNova();
  const trava = (conteudo: string) => escrever(raiz, 'estado/HARNESS.lock', conteudo);
  const viva = (horas: number) => trava(JSON.stringify({ pid: process.ppid, desde: Date.now() - horas * 3_600_000 }));
  const pegar = () => comTrava(raiz, ['HARNESS'], () => 1);
  for (const ocupar of [() => viva(5.9), () => trava('')]) {
    ocupar();
    await assert.rejects(pegar(), codigo(1));
  }
  const antes = new Date(Date.now() - 60_000);
  utimesSync(arquivoDaTrava(raiz, 'HARNESS'), antes, antes);
  assert.equal(await pegar(), 1);
  viva(6.1);
  assert.equal(await pegar(), 1);
});
