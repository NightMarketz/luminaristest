// node --import tsx --test "gates/*.test.mjs"  (de dentro de harness/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { semear, verificar } from './migracao.mjs';

const banco = () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec('CREATE TABLE "a" ("id" TEXT NOT NULL PRIMARY KEY, "x" TEXT, "y" INTEGER)');
  assert.deepEqual(semear(db), []);
  return db;
};
const roda = (sql, anteriores = []) => verificar(banco(), [{ nome: 'm2', sql }], anteriores);
const refaz = (colunas, copia) => `CREATE TABLE "new_a" (${colunas}); INSERT INTO "new_a" (${copia}) SELECT ${copia} FROM "a"; DROP TABLE "a"; ALTER TABLE "new_a" RENAME TO "a";`;

test('aditiva passa; redefinição que preserva tudo passa', () => {
  assert.deepEqual(roda('ALTER TABLE "a" ADD COLUMN "z" TEXT; CREATE TABLE "b" ("id" TEXT NOT NULL PRIMARY KEY);'), []);
  assert.deepEqual(roda(refaz('"id" TEXT NOT NULL PRIMARY KEY, "x" TEXT, "y" INTEGER', '"id","x","y"')), []);
});

test('coluna perdida na redefinição, tabela removida, linha perdida e obrigatória sem default reprovam', () => {
  assert.match(roda(refaz('"id" TEXT NOT NULL PRIMARY KEY, "x" TEXT', '"id","x"')).join(), /coluna a\.y removida/);
  assert.match(roda('DROP TABLE "a";').join(), /tabela a removida/);
  assert.match(roda('DELETE FROM "a";').join(), /perdeu linha/);
  assert.match(roda(refaz('"id" TEXT NOT NULL PRIMARY KEY, "x" TEXT NOT NULL, "y" INTEGER', '"id","x","y"')).join(), /obrigatória sem default/);
});

test('contração só passa citando expansão que já está na base', () => {
  const sql = '-- harness:contrai m1\nDROP TABLE "a";';
  assert.deepEqual(roda(sql, ['m1']), []);
  assert.match(roda(sql, []).join(), /não está na base/);
});

test('todas as migrações versionadas aplicam em ordem no SQLite do Node', () => {
  const pasta = new URL('../../server/prisma/migrations/', import.meta.url);
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  for (const m of readdirSync(pasta, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    db.exec(`${readFileSync(new URL(`${m}/migration.sql`, pasta), 'utf8')};\nPRAGMA foreign_keys=OFF`);
  }
  semear(db);
});
