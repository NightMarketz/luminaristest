import assert from 'node:assert/strict';
import fs, { readdirSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join, resolve } from 'node:path';
import { mock, test } from 'node:test';
import { gravarEstado, lerEstado } from '../engine/armazem.ts';
import { lerTrilha } from '../engine/auditoria.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { arquivoDoManifesto, campoDoComando, conferirPacote, type EmCurso, gravarComTrilha, linhaDaTrilha } from '../engine/registro.ts';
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

test('estado e trilha andam juntos: sem linha não há estado novo; linha sem estado só se o rename falhar', () => {
  const raiz = pastaNova();
  const ctx = base();
  const nova = { ...ctx.tarefa, estado: 'HUMAN_SIGNOFF' as const };
  const linha = linhaDaTrilha(ctx, 'transicao', nova.estado);
  const quebrar = (funcao: 'appendFileSync' | 'renameSync') => {
    mock.method(fs, funcao, () => { throw new Error('disco cheio'); });
    syncBuiltinESMExports();
    try {
      assert.throws(() => gravarComTrilha(raiz, nova, linha), (e) => codigo(1)(e) && /disco cheio/.test(String(e)));
    } finally {
      mock.restoreAll();
      syncBuiltinESMExports();
    }
    assert.equal(lerEstado(raiz, 'HARNESS')?.estado, 'EVIDENCE_READY');
    assert.deepEqual(readdirSync(join(raiz, 'estado')), ['HARNESS.json']);
  };
  gravarEstado(raiz, ctx.tarefa);
  quebrar('appendFileSync');
  assert.deepEqual(lerTrilha(raiz), []);
  quebrar('renameSync');
  assert.equal(lerTrilha(raiz).length, 1);
  gravarComTrilha(raiz, nova, linha);
  assert.equal(lerEstado(raiz, 'HARNESS')?.estado, 'HUMAN_SIGNOFF');
  assert.equal(lerTrilha(raiz).length, 2);
});
