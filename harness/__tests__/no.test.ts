import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ErroDoMotor } from '../engine/erros.ts';
import { lerSpec, temForkPendente, writeSetDoNo, writeSetEfetivo } from '../engine/no.ts';
import { escrever, pastaNova } from './pastas.ts';

const codigo = (n: number) => (e: unknown) => e instanceof ErroDoMotor && e.codigo === n;
const no = (repo: string, writeSet: string) =>
  escrever(repo, 'docs/plano/nos/DEMO.md', `---\nid: "DEMO"\nwrite_set: ${writeSet}\n---\n# DEMO\n`);

test('o hash do BRIEF ignora CRLF e muda com o texto; ausente é undefined; ilegível é erro de infra', () => {
  const repo = pastaNova();
  const hash = (texto: string) => { escrever(repo, 'docs/b.md', texto); return lerSpec(repo, 'docs/b.md')?.hash; };
  assert.equal(hash('a\r\nb\r\n'), hash('a\nb\n'));
  assert.notEqual(hash('a\nc\n'), hash('a\nb\n'));
  assert.equal(lerSpec(repo, 'docs/nada.md'), undefined);
  assert.throws(() => lerSpec(repo, 'docs'), codigo(1));
});

test('fork pendente conta, riscado não', () => {
  for (const texto of ['RATIFICAÇÃO PENDENTE', 'status: pendente']) {
    assert.equal(temForkPendente(texto), true);
    assert.equal(temForkPendente(`~~${texto}~~ ratificado`), false);
  }
});

test('write_set do nó: lista, nó ausente e lista ilegível', async () => {
  const repo = pastaNova();
  no(repo, '["harness/**", "docs/a.md"]');
  assert.deepEqual(await writeSetDoNo(repo, 'DEMO'), ['harness/**', 'docs/a.md']);
  assert.equal(await writeSetDoNo(repo, 'OUTRO'), undefined);
  no(repo, '"harness"');
  await assert.rejects(writeSetDoNo(repo, 'DEMO'), codigo(1));
});

test('nota sem frontmatter não é nó e é ignorada; frontmatter quebrado recusa (e5c2, 0725)', async () => {
  const repo = pastaNova();
  no(repo, '["harness/**"]');
  escrever(repo, 'docs/plano/README.md', '# O plano\n\nid: "SOLTO"\n');
  assert.deepEqual(await writeSetDoNo(repo, 'DEMO'), ['harness/**']);
  assert.equal(await writeSetDoNo(repo, 'SOLTO'), undefined);
  for (const quebrado of ['---\nid: "X"\n', '---\nid: X\n---\n', '---\nsem dois-pontos\n---\n']) {
    escrever(repo, 'docs/plano/nos/X.md', quebrado);
    await assert.rejects(writeSetDoNo(repo, 'DEMO'), codigo(1), quebrado);
  }
});

test('write_set contra o docs/plano deste repositório (0725)', async () => {
  const repo = fileURLToPath(new URL('../..', import.meta.url));
  assert.ok((await writeSetEfetivo(repo, 'HARNESS', undefined))?.includes('harness/**'));
  assert.equal(await writeSetDoNo(repo, 'NAO-EXISTE'), undefined);
});

test('o BRIEF estreita o write_set do nó e nunca alarga', async () => {
  const repo = pastaNova();
  no(repo, '["harness/**", "docs/*.md"]');
  const com = (texto: string) => writeSetEfetivo(repo, 'DEMO', { hash: '', texto });
  const declara = (lista: string) => com(`---\nwrite_set: ${lista}\n---\n`);
  assert.deepEqual(await com('# sem frontmatter\n'), ['harness/**', 'docs/*.md']);
  assert.deepEqual(await declara('["harness/engine/**", "docs/a.md"]'), ['harness/engine/**', 'docs/a.md']);
  for (const fora of ['["server/a.ts"]', '["harness/../server/a.ts"]', '["**"]', '["docs/**"]', '[]', '[solto]']) {
    await assert.rejects(declara(fora), codigo(3), fora);
  }
});
