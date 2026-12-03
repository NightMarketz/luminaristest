import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  arquivoDaTrava, arquivoDoEstado, comTrava, gravarEstado, lerEstado, listarEstados, prepararEstado, raizDoHarness,
} from '../engine/armazem.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';

const pastas: string[] = [];
const raizNova = () => {
  const pasta = mkdtempSync(join(tmpdir(), 'harness-armazem-'));
  pastas.push(pasta);
  return pasta;
};
after(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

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

test('grava, lê e lista; não sobra temporário', () => {
  const raiz = raizNova();
  assert.equal(lerEstado(raiz, 'HARNESS'), undefined);
  assert.deepEqual(listarEstados(raiz), []);
  gravarEstado(raiz, tarefa);
  gravarEstado(raiz, { ...tarefa, attempt: 2 });
  assert.equal(lerEstado(raiz, 'HARNESS')?.attempt, 2);
  assert.equal(listarEstados(raiz).length, 1);
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
});

test('preparar não muda o estado até publicar', () => {
  const raiz = raizNova();
  gravarEstado(raiz, tarefa);
  const preparado = prepararEstado(raiz, { ...tarefa, attempt: 5 });
  assert.equal(lerEstado(raiz, 'HARNESS')?.attempt, 0);
  preparado.descartar();
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
});

test('arquivo ilegível, fora do contrato ou de versão maior é erro de infra', () => {
  const raiz = raizNova();
  mkdirSync(join(raiz, 'estado'), { recursive: true });
  for (const conteudo of ['{', JSON.stringify({ ...tarefa, estado: 'VOANDO' }), JSON.stringify({ ...tarefa, versao: 2 })]) {
    writeFileSync(arquivoDoEstado(raiz, 'HARNESS'), conteudo);
    assert.throws(() => lerEstado(raiz, 'HARNESS'), codigo(1));
  }
  assert.throws(() => lerEstado(raiz, 'HARNESS'), /versao 2/);
});

test('task_id fora do padrão não vira caminho', () => {
  assert.throws(() => arquivoDoEstado(raizNova(), '../fora'), codigo(2));
});

test('a trava é solta ao fim, inclusive quando o trabalho falha', async () => {
  const raiz = raizNova();
  await assert.rejects(comTrava(raiz, ['HARNESS'], () => { throw new Error('caiu'); }), /caiu/);
  assert.equal(existsSync(arquivoDaTrava(raiz, 'HARNESS')), false);
});

test('várias tarefas: uma ocupada impede todas e nenhuma trava sobra', async () => {
  const raiz = raizNova();
  await comTrava(raiz, ['NO-B'], async () => {
    await assert.rejects(comTrava(raiz, ['NO-B', 'NO-A'], () => assert.fail('não devia rodar')), codigo(1));
    assert.equal(existsSync(arquivoDaTrava(raiz, 'NO-A')), false);
    assert.equal(existsSync(arquivoDaTrava(raiz, 'NO-B')), true);
  });
});

test('dois processos na mesma tarefa: um recebe a trava, o outro sai 1 sem gravar', async () => {
  const raiz = raizNova();
  gravarEstado(raiz, tarefa);
  const primeiro = spawn(process.execPath, [...fixture, raiz, 'HARNESS', 'primeiro'], { cwd: harness, stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    await new Promise<void>((pronto, falhou) => {
      primeiro.stdout.once('data', () => pronto());
      primeiro.once('exit', (c) => falhou(new Error(`primeiro saiu com ${c}`)));
    });
    const segundo = spawnSync(process.execPath, [...fixture, raiz, 'HARNESS', 'segundo'], { cwd: harness, encoding: 'utf8', input: '' });
    assert.equal(segundo.status, 1, segundo.stderr);
    assert.match(segundo.stderr, /^RECUSA .*travada/);
    assert.equal(lerEstado(raiz, 'HARNESS')?.autorizacao, 'primeiro');
  } finally {
    const saiu = new Promise((fim) => primeiro.once('exit', fim));
    primeiro.stdin.end();
    assert.equal(await saiu, 0);
  }
});

test('trava de processo morto é retomada', () => {
  const raiz = raizNova();
  gravarEstado(raiz, tarefa);
  const morto = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync(arquivoDaTrava(raiz, 'HARNESS'), JSON.stringify({ pid: morto, desde: Date.now() }));
  const r = spawnSync(process.execPath, [...fixture, raiz, 'HARNESS', 'retomou'], { cwd: harness, encoding: 'utf8', input: '' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(lerEstado(raiz, 'HARNESS')?.autorizacao, 'retomou');
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
});

test('trava vazia recém-criada ainda é de alguém; velha, é órfã', async () => {
  const raiz = raizNova();
  mkdirSync(join(raiz, 'estado'), { recursive: true });
  const trava = arquivoDaTrava(raiz, 'HARNESS');
  writeFileSync(trava, '');
  await assert.rejects(comTrava(raiz, ['HARNESS'], () => 1), codigo(1));
  const antes = new Date(Date.now() - 60_000);
  utimesSync(trava, antes, antes);
  assert.equal(await comTrava(raiz, ['HARNESS'], () => 1), 1);
});
