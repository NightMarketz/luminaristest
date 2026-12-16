import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs, { existsSync, readdirSync, readFileSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join, resolve } from 'node:path';
import { mock, test } from 'node:test';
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
const DE_OUTRO = JSON.stringify({ pid: process.ppid, desde: Date.now() });
const DE_MORTO = JSON.stringify({ pid: spawnSync(process.execPath, ['-e', '']).pid, desde: Date.now() });
const HORA_ATRAS = new Date(Date.now() - 3_600_000);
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

test('a trava é solta ao fim, inclusive quando o trabalho falha; a de outro não é apagada', async () => {
  const raiz = pastaNova();
  await assert.rejects(comTrava(raiz, ['HARNESS'], () => { throw new Error('caiu'); }), /caiu/);
  assert.equal(existsSync(arquivoDaTrava(raiz, 'HARNESS')), false);
  await comTrava(raiz, ['HARNESS'], () => writeFileSync(arquivoDaTrava(raiz, 'HARNESS'), DE_OUTRO));
  assert.equal(readFileSync(arquivoDaTrava(raiz, 'HARNESS'), 'utf8'), DE_OUTRO);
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
    for (let vez = 0; vez < 10; vez++) {
      const raiz = pastaNova();
      gravarEstado(raiz, tarefa);
      if (orfa) writeFileSync(arquivoDaTrava(raiz, 'HARNESS'), DE_MORTO);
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
  for (const ocupar of [() => viva(5.9), () => trava('')]) { ocupar(); await assert.rejects(pegar(), codigo(1)); }
  utimesSync(arquivoDaTrava(raiz, 'HARNESS'), HORA_ATRAS, HORA_ATRAS);
  assert.equal(await pegar(), 1);
  viva(6.1);
  assert.equal(await pegar(), 1);
});

/** Roda `outro` uma vez, logo antes de a trava chamar `funcao` num caminho com esse fim: a ordem dos passos fica fixa. */
function antesDe(funcao: 'readFileSync' | 'rmSync' | 'writeFileSync', alvo: RegExp, outro: () => void): void {
  const original = fs[funcao] as (...args: unknown[]) => unknown;
  let feito = false;
  mock.method(fs, funcao, (...args: unknown[]) => {
    if (!feito && alvo.test(String(args[0]))) { feito = true; outro(); }
    return original(...args);
  });
  syncBuiltinESMExports();
}

/** `preparar` monta a disputa; a execução daqui tem de recusar e deixar `sobra` na trava. */
async function recusa(preparar: (trava: string) => void, sobra: string | undefined): Promise<void> {
  const raiz = pastaNova();
  const trava = escrever(raiz, 'estado/HARNESS.lock', DE_OUTRO);
  preparar(trava);
  await assert.rejects(comTrava(raiz, ['HARNESS'], () => assert.fail('entrou junto com o dono')), codigo(1)).finally(() => {
    mock.restoreAll();
    syncBuiltinESMExports();
  });
  assert.equal(existsSync(trava) ? readFileSync(trava, 'utf8') : undefined, sobra);
}

test('dono vivo solta no meio da disputa e um terceiro entra: a trava do terceiro não é apagada', () => recusa((trava) => {
  antesDe('readFileSync', /\.lock$/, () => unlinkSync(trava)); // o dono solta depois de a criação daqui falhar
  antesDe('rmSync', /\.lock$/, () => writeFileSync(trava, DE_OUTRO, { flag: 'wx' })); // o terceiro entra antes de apagar
}, undefined));

test('outro retoma a trava órfã antes da vez daqui: a segunda conferência vê o dono novo e recusa', () => recusa((trava) => {
  writeFileSync(trava, DE_MORTO);
  antesDe('writeFileSync', /\.retomada/, () => writeFileSync(trava, DE_OUTRO));
}, DE_OUTRO));

test('a vez de retomar segue a mesma regra: de processo vivo não é roubada, de morto é retomada', async () => {
  await recusa((trava) => {
    writeFileSync(trava, DE_MORTO);
    writeFileSync(`${trava}.retomada`, DE_OUTRO);
    utimesSync(`${trava}.retomada`, HORA_ATRAS, HORA_ATRAS);
  }, DE_MORTO);
  const raiz = pastaNova();
  for (const nome of ['', '.retomada']) escrever(raiz, `estado/HARNESS.lock${nome}`, DE_MORTO);
  assert.equal(await comTrava(raiz, ['HARNESS'], () => 1), 1);
  assert.deepEqual(readdirSync(join(raiz, 'estado')), []);
});

/** Faz `funcao` falhar como no Windows quando outro programa tem o arquivo aberto, nas primeiras `vezes`. */
function presa(funcao: 'readFileSync' | 'renameSync' | 'rmSync', alvo: RegExp, vezes: number, enquanto = (): void => {}): void {
  const original = fs[funcao] as (...args: unknown[]) => unknown;
  mock.method(fs, funcao, (...args: unknown[]) => {
    if (alvo.test(String(args[0])) && vezes-- > 0) {
      enquanto();
      throw Object.assign(new Error('EPERM: preso'), { code: 'EPERM' });
    }
    return original(...args);
  });
  syncBuiltinESMExports();
}
const livrar = (): void => { mock.restoreAll(); syncBuiltinESMExports(); };

for (const funcao of ['rmSync', 'readFileSync'] as const) {
  test(`trava presa por instantes na hora de soltar (${funcao}): insiste e solta`, async () => {
    const raiz = pastaNova();
    assert.equal(await comTrava(raiz, ['NO-A'], () => { presa(funcao, /NO-A\.lock$/, 2); return 7; }).finally(livrar), 7);
    assert.deepEqual(readdirSync(join(raiz, 'estado')), []);
  });
}

test('a trava troca de dono enquanto a daqui insiste em soltar: a do outro fica', async () => {
  const raiz = pastaNova();
  const trava = arquivoDaTrava(raiz, 'HARNESS');
  presa('rmSync', /HARNESS\.lock$/, 1, () => writeFileSync(trava, DE_OUTRO));
  await comTrava(raiz, ['HARNESS'], () => 1).finally(livrar);
  assert.equal(readFileSync(trava, 'utf8'), DE_OUTRO);
});

test('soltar confere PID e hora, e deixa a própria já vencida para quem a retomar', async () => {
  const raiz = pastaNova();
  const trava = arquivoDaTrava(raiz, 'HARNESS');
  const trocar = (muda: object) => () => writeFileSync(trava, JSON.stringify({ ...JSON.parse(readFileSync(trava, 'utf8')), ...muda }));
  const vencer = () => { const futuro = Date.now() + 7 * 3_600_000; mock.method(Date, 'now', () => futuro); };
  for (const [nome, durante] of Object.entries({ pid: trocar({ pid: process.ppid }), hora: trocar({ desde: 1 }), vencida: vencer })) {
    await comTrava(raiz, ['HARNESS'], durante).finally(livrar);
    assert.equal(existsSync(trava), true, nome);
    unlinkSync(trava);
  }
});

test('trava que não solta: as outras saem, o erro é de infra e não esconde o do trabalho', async () => {
  const raiz = pastaNova();
  presa('rmSync', /NO-A\.lock$/, Infinity);
  try {
    await assert.rejects(comTrava(raiz, ['NO-A', 'NO-B'], () => 1), (e) => codigo(1)(e) && /não soltei a trava/.test(String(e)));
    assert.deepEqual(readdirSync(join(raiz, 'estado')), ['NO-A.lock']);
    await assert.rejects(comTrava(raiz, ['NO-C', 'NO-D'], () => {
      presa('rmSync', /NO-C\.lock$/, Infinity);
      throw new Error('caiu');
    }), /caiu/);
  } finally {
    livrar();
  }
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['NO-A.lock', 'NO-C.lock']);
});

test('publicar que falha é erro de infra: fica o estado anterior, sem temporário', () => {
  const raiz = pastaNova();
  gravarEstado(raiz, tarefa);
  presa('renameSync', /\.tmp$/, Infinity);
  try {
    assert.throws(() => gravarEstado(raiz, { ...tarefa, attempt: 3 }), codigo(1));
  } finally {
    livrar();
  }
  assert.deepEqual(listarEstados(raiz), [tarefa]);
  assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
});
