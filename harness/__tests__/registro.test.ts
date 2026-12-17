import assert from 'node:assert/strict';
import fs, { readdirSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { basename, join, resolve } from 'node:path';
import { mock, test } from 'node:test';
import { gravarEstado, lerEstado } from '../engine/armazem.ts';
import { acrescentar, completarTrilha, lerTrilha } from '../engine/auditoria.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import {
  acertarTrilha, arquivoDoManifesto, campoDoComando, conferirPacote, type EmCurso, gravarComTrilha, linhaDaTrilha,
} from '../engine/registro.ts';
import { hashDoManifesto } from '../schemas/manifesto.ts';
import { escrever, pastaNova } from './pastas.ts';

const HASH = 'a'.repeat(64);
const base = (opcoes: EmCurso['opcoes'] = {}): EmCurso => ({
  amb: { repo: pastaNova(), agora: () => new Date('2026-12-16T12:00:00.000Z') },
  tarefa: {
    versao: 1, task_id: 'HARNESS', tipo: 'no', estado: 'EVIDENCE_READY', spec_id: 'docs/x-brief.md', spec_hash: HASH, pr: 7,
    autorizacao: 'executa', attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-03T12:00:00.000Z',
  },
  evento: 'dono_libera',
  opcoes,
});
const manifesto = {
  versao: 1, task_id: 'HARNESS', spec_id: 'docs/x-brief.md', spec_hash: HASH, pr: 7, merge_sha: 'b'.repeat(40), arquivos: [],
  gerado_em: '2026-12-16T12:00:00.000Z',
};
const codigo = (n: number) => (e: unknown) => e instanceof ErroDoMotor && e.codigo === n;

test('a linha diz quem chamou, o que citou e o que o motor mediu; sem nada disso não há comando', () => {
  const linha = linhaDaTrilha(base({ frase: 'pode "ir"', rotina: 'r', manifesto: 'm.json' }), 'transicao', 'HUMAN_SIGNOFF', { e2e: 'verde' });
  assert.deepEqual([linha.ator, linha.de, linha.para, linha.ts], ['dono', 'EVIDENCE_READY', 'HUMAN_SIGNOFF', '2026-12-16T12:00:00.000Z']);
  assert.equal(linha.comando, '{"e2e":"verde","frase":"pode \\"ir\\"","rotina":"r"}');
  const doMotor = linhaDaTrilha({ ...base(), evento: 'ci_verde' }, 'transicao', 'HUMAN_SIGNOFF');
  assert.deepEqual([doMotor.ator, doMotor.comando], ['motor', undefined]);
  assert.throws(() => linhaDaTrilha(base({ frase: 'x'.repeat(500) }), 'acao', 'DONE'), codigo(3));
});

test('campo do comando: lido, ausente, ou erro de infra quando a linha está cortada', () => {
  const linha = linhaDaTrilha(base({ sessao: 's1' }), 'acao', 'EVIDENCE_READY');
  assert.equal(campoDoComando(linha, 'sessao'), 's1');
  assert.equal(campoDoComando(linha, 'frase'), undefined);
  assert.equal(campoDoComando(undefined, 'sessao'), undefined);
  for (const comando of ['{"sessao":"s', 'null', '3']) assert.throws(() => campoDoComando({ ...linha, comando }, 'sessao'), codigo(1));
});

test('o pacote só passa com o manifesto desta tarefa, deste BRIEF e deste PR', () => {
  const ctx = base();
  const por = (troca: object) => escrever(ctx.amb.repo, 'evidence/HARNESS/manifest.json', JSON.stringify({ ...manifesto, ...troca }));
  const motivo = () => { const { pacote } = conferirPacote(ctx); return pacote.ok ? 'ok' : pacote.motivo; };
  assert.match(motivo(), /não encontrado/);
  for (const [troca, diz] of [
    [{ task_id: 'OUTRA' }, /da tarefa OUTRA/], [{ spec_id: 'y' }, /outro BRIEF/], [{ spec_hash: HASH.replace('a', 'c') }, /outro BRIEF/], [{ pr: 8 }, /o PR 8/],
  ] as const) { por(troca); assert.match(motivo(), diz); }
  por({ extra: 1 });
  const { pacote, hash } = conferirPacote(ctx);
  assert.deepEqual([pacote.ok, hash], [true, hashDoManifesto({ ...manifesto, extra: 1 })]); // campo estranho entra no hash
  assert.equal(arquivoDoManifesto({ ...ctx, opcoes: { manifesto: 'm.json' } }), resolve(ctx.amb.repo, 'm.json'));
  por({ versao: 2 });
  assert.throws(() => conferirPacote(ctx), codigo(1));
});

/** Na `vez`-ésima chamada, a função do disco falha; `antes` roda primeiro, para deixar a gravação pela metade. */
function falha(funcao: 'writeFileSync' | 'renameSync' | 'appendFileSync', vez = 1, antes?: (arquivo: string, texto: string | Buffer) => void): void {
  const original = fs[funcao] as (...args: unknown[]) => void;
  let chamadas = 0;
  mock.method(fs, funcao, (...args: unknown[]) => {
    if (++chamadas !== vez) return original(...args);
    antes?.(args[0] as string, args[1] as string | Buffer);
    throw Object.assign(new Error('ENOSPC: disco cheio'), { code: 'ENOSPC' });
  });
  syncBuiltinESMExports();
}
const livrar = (): void => { mock.restoreAll(); syncBuiltinESMExports(); };
/** Grava só os primeiros bytes da linha, como um disco que enche no meio. */
const cortar = (quantos: (bytes: Buffer) => number) => (arquivo: string, texto: string | Buffer): void => {
  const bytes = Buffer.from(texto as string);
  fs.writeFileSync(arquivo, bytes.subarray(0, quantos(bytes)), { flag: 'a' });
};

test('falha em cada ponto da gravação: sem linha fantasma, sem linha faltando, e repetir não duplica', () => {
  const pontos: [string, boolean, () => void][] = [
    ['escrever o temporário', false, () => falha('writeFileSync')],
    ['publicar o estado', false, () => falha('renameSync')],
    ['trilha: nada escrito', true, () => falha('appendFileSync')],
    ['trilha: um byte', true, () => falha('appendFileSync', 1, cortar(() => 1))],
    ['trilha: cortada no meio de uma letra', true, () => falha('appendFileSync', 1, cortar((b) => b.indexOf(0xc3) + 1))],
    ['trilha: só faltou a quebra de linha', true, () => falha('appendFileSync', 1, cortar((b) => b.length - 1))],
    ['trilha: pegar a trava', true, () => falha('writeFileSync', 2)],
    ['limpar: escrever o temporário', true, () => falha('writeFileSync', 3)],
    ['limpar: publicar o estado', true, () => falha('renameSync', 2)],
  ];
  for (const [nome, aconteceu, quebrar] of pontos) {
    const raiz = pastaNova();
    const ctx = base({ frase: 'não é fantasma' });
    const nova = { ...ctx.tarefa, estado: 'HUMAN_SIGNOFF' as const };
    const linha = linhaDaTrilha(ctx, 'transicao', nova.estado);
    const irma = { ...linha, task_id: 'OUTRA' };
    gravarEstado(raiz, ctx.tarefa);
    acrescentar(raiz, irma);
    quebrar();
    try {
      assert.throws(() => gravarComTrilha(raiz, nova, linha), (e) => codigo(1)(e) && /disco cheio/.test(String(e)), nome);
    } finally { livrar(); }
    assert.equal(lerEstado(raiz, 'HARNESS')?.estado, aconteceu ? 'HUMAN_SIGNOFF' : 'EVIDENCE_READY', nome);
    assert.deepEqual(lerEstado(raiz, 'HARNESS')?.linha_pendente?.para, aconteceu ? 'HUMAN_SIGNOFF' : undefined, nome);
    assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json'], nome);
    if (!aconteceu) assert.equal(lerTrilha(raiz).length, 1, nome);

    for (let vez = 0; vez < 2; vez++) if (acertarTrilha(raiz, 'HARNESS')?.estado !== nova.estado) gravarComTrilha(raiz, nova, linha);
    assert.deepEqual(lerEstado(raiz, 'HARNESS'), nova, nome);
    acrescentar(raiz, { ...irma, task_id: 'DEPOIS' });
    assert.deepEqual(lerTrilha(raiz).map((l) => [l.task_id, l.comando]), ['OUTRA', 'HARNESS', 'DEPOIS'].map((id) => [id, linha.comando]), nome);
  }
});

/** O que chegou ao disco, em ordem: `fsync` de um arquivo e `rename` por cima dele, pelo nome final. */
function anotarDisco(): string[] {
  const feito: string[] = [];
  const abertos = new Map<number, string>();
  const nome = (arquivo: unknown): string => basename(String(arquivo)).replace(/\.\d+\.tmp$/, '');
  const { openSync, fsyncSync, renameSync } = fs;
  mock.method(fs, 'openSync', (...args: Parameters<typeof openSync>) => {
    const fd = openSync(...args);
    abertos.set(fd, nome(args[0]));
    return fd;
  });
  mock.method(fs, 'fsyncSync', (fd: number) => { fsyncSync(fd); feito.push(`fsync ${abertos.get(fd)}`); });
  mock.method(fs, 'renameSync', (de: string, para: string) => { renameSync(de, para); feito.push(`rename ${nome(para)}`); });
  syncBuiltinESMExports();
  return feito;
}

test('queda de energia: o estado vai ao disco antes do rename, e a linha da trilha antes de sair do estado', () => {
  const raiz = pastaNova();
  const ctx = base();
  const nova = { ...ctx.tarefa, estado: 'HUMAN_SIGNOFF' as const };
  const linha = linhaDaTrilha(ctx, 'transicao', nova.estado);
  const ESTADO = ['fsync HARNESS.json', 'rename HARNESS.json'];
  const TRILHA = 'fsync 2026-12.jsonl';
  const noDisco = (fn: () => void): string[] => {
    const feito = anotarDisco();
    try { fn(); } finally { livrar(); }
    return feito;
  };
  assert.deepEqual(noDisco(() => gravarComTrilha(raiz, nova, linha)), [...ESTADO, TRILHA, ...ESTADO]);

  // a linha já foi escrita e quem a escreveu morreu antes do fsync: retomar confirma no disco, sem escrever outra
  gravarEstado(raiz, { ...nova, linha_pendente: linha });
  assert.deepEqual(noDisco(() => acertarTrilha(raiz, 'HARNESS')), [TRILHA, ...ESTADO]);
  assert.equal(lerTrilha(raiz).length, 1);

  // a linha cortada: o resto dela também
  const trilha = join(raiz, 'audit', '2026-12.jsonl');
  fs.truncateSync(trilha, fs.statSync(trilha).size - 5);
  gravarEstado(raiz, { ...nova, linha_pendente: linha });
  assert.deepEqual(noDisco(() => completarTrilha(raiz)), [TRILHA]);
  assert.equal(lerTrilha(raiz).length, 1);
});

test('a transição seguinte não apaga a linha que ainda esperava', () => {
  const raiz = pastaNova();
  const ctx = base();
  const passo = (estado: 'HUMAN_SIGNOFF' | 'DONE') =>
    gravarComTrilha(raiz, { ...ctx.tarefa, estado }, linhaDaTrilha(ctx, 'transicao', estado));
  falha('appendFileSync');
  try { assert.throws(() => passo('HUMAN_SIGNOFF'), codigo(1)); } finally { livrar(); }
  passo('DONE');
  assert.deepEqual(lerTrilha(raiz).map((l) => l.para), ['HUMAN_SIGNOFF', 'DONE']);
  assert.equal(acertarTrilha(raiz, 'NADA'), undefined);
});

test('linha cortada de uma tarefa é completada pelo comando de outra, e nenhuma das duas se perde', () => {
  for (const corte of [1, 30, 150]) {
    const raiz = pastaNova();
    const ids = ['A', 'B', 'C', 'D'];
    const gravar = (id: string) => {
      const ctx = { ...base(), tarefa: { ...base().tarefa, task_id: id } };
      gravarComTrilha(raiz, ctx.tarefa, linhaDaTrilha(ctx, 'transicao', 'EVIDENCE_READY'));
    };
    const parada = (id: string, ...onde: Parameters<typeof falha>) => {
      falha(...onde);
      try { assert.throws(() => gravar(id), codigo(1)); } finally { livrar(); }
    };
    parada('A', 'renameSync', 2); // já está na trilha, e o estado ainda a guarda
    parada('B', 'appendFileSync');
    parada('C', 'appendFileSync', 1, cortar(() => corte)); // as três esperam, e o pedaço curto serve a todas
    assert.throws(() => lerTrilha(raiz), codigo(1));
    assert.equal(acertarTrilha(raiz, 'Z'), undefined); // até uma tarefa que nem existe
    assert.equal(lerTrilha(raiz).length, 2);
    gravar('D');
    for (let vez = 0; vez < 2; vez++) for (const id of ids) assert.equal(acertarTrilha(raiz, id)?.linha_pendente, undefined);
    assert.deepEqual(lerTrilha(raiz).map((l) => l.task_id).sort(), ids, `${corte} bytes`);
  }
});
