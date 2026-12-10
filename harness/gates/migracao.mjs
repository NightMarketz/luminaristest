#!/usr/bin/env node
// Migração destrutiva e expand-and-contract (E3, fase E-3 item 5). Não lê SQL por regex: aplica as migrações num
// SQLite sintético, semeia uma linha por tabela e compara schema e linhas antes e depois de cada migração nova
// (a redefinição de tabela do Prisma, DROP + RENAME, só aparece assim).
//   node harness/gates/migracao.mjs --base <ref>      CI: migrações somadas desde a base
//   node harness/gates/migracao.mjs --snapshot <db>   LOCAL e por rotina, nunca no CI: dry-run das pendentes numa
//                                                     cópia anonimizada do banco (a cópia é apagada no fim)
// Destrutivo (tabela ou coluna removida, tipo trocado, coluna obrigatória sem default, linha perdida) só passa na
// migração que declara a de expansão, já presente na base:
//   -- harness:contrai <pasta-da-migração-de-expansão>
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const PASTA = 'server/prisma/migrations';
const PII = /name|nome|email|cpf|cnpj|document|phone|telefone|address|endereco|logradouro|descri|memo|note|obs/i;
const q = (n) => `"${n.replaceAll('"', '""')}"`;

const tabelas = (db) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> '_prisma_migrations'").all().map((r) => r.name);

export function foto(db) {
  return new Map(tabelas(db).map((t) => [t, {
    linhas: db.prepare(`SELECT COUNT(*) AS n FROM ${q(t)}`).get().n,
    colunas: new Map(db.prepare(`PRAGMA table_info(${q(t)})`).all().map((c) => [c.name, c])),
  }]));
}

export function destrutivos(antes, depois) {
  const saida = [];
  for (const [t, a] of antes) {
    const d = depois.get(t);
    if (!d) { saida.push(`tabela ${t} removida`); continue; }
    if (d.linhas < a.linhas) saida.push(`tabela ${t} perdeu linha (${a.linhas} → ${d.linhas})`);
    for (const [nome, c] of a.colunas) {
      const n = d.colunas.get(nome);
      if (!n) saida.push(`coluna ${t}.${nome} removida`);
      else if (n.type !== c.type) saida.push(`coluna ${t}.${nome} trocou de tipo (${c.type} → ${n.type})`);
    }
    for (const [nome, c] of d.colunas) {
      if (c.notnull && c.dflt_value === null && !a.colunas.get(nome)?.notnull) saida.push(`coluna ${t}.${nome} obrigatória sem default`);
    }
  }
  return saida;
}

export function semear(db) {
  const falhas = [];
  for (const t of tabelas(db)) {
    const cols = db.prepare(`PRAGMA table_info(${q(t)})`).all();
    const valores = cols.map((c) => (/INT|REAL|DECIMAL|NUMERIC|BOOL/i.test(c.type) ? 1 : /DATE|TIME/i.test(c.type) ? '2020-01-01T00:00:00.000Z' : /JSON/i.test(c.type) ? '{}' : 'semente'));
    try {
      db.prepare(`INSERT INTO ${q(t)} (${cols.map((c) => q(c.name)).join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...valores);
    } catch (e) {
      falhas.push(`${t}: ${e.message}`);
    }
  }
  return falhas;
}

/** Aplica `novas` sobre `db` e devolve as falhas. `anteriores` = nomes que já estavam na base. */
export function verificar(db, novas, anteriores) {
  const falhas = [];
  for (const { nome, sql } of novas) {
    const antes = foto(db);
    try {
      db.exec(sql);
      db.exec('PRAGMA foreign_keys=OFF');
    } catch (e) {
      falhas.push(`${nome}: não aplica sobre o banco semeado: ${e.message}`);
      break;
    }
    const achados = destrutivos(antes, foto(db));
    if (!achados.length) continue;
    const expansao = /^--\s*harness:contrai\s+(\S+)/m.exec(sql)?.[1];
    if (expansao && anteriores.includes(expansao)) continue;
    const porque = expansao ? `a expansão ${expansao} não está na base` : 'sem `-- harness:contrai <expansão já na base>`';
    for (const a of achados) falhas.push(`${nome}: ${a} (${porque})`);
  }
  return falhas;
}

const abrir = (arquivo) => {
  const db = new DatabaseSync(arquivo, { enableForeignKeyConstraints: false });
  db.exec('PRAGMA ignore_check_constraints=ON');
  return db;
};
const sqlDe = (nome) => ({ nome, sql: readFileSync(join(RAIZ, PASTA, nome, 'migration.sql'), 'utf8') });
const noDisco = () => readdirSync(join(RAIZ, PASTA), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

function ci(base) {
  const git = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const ancestral = git('merge-base', base, 'HEAD').trim();
  const mudadas = git('diff', '--name-status', '--no-renames', ancestral, 'HEAD', '--', PASTA).split('\n').filter((l) => l.endsWith('/migration.sql'));
  const editadas = mudadas.filter((l) => !l.startsWith('A'));
  const somadas = mudadas.filter((l) => l.startsWith('A')).map((l) => l.split('/').at(-2)).sort();
  const falhas = editadas.map((l) => `migração já existente editada ou apagada: ${l.split('\t')[1]}`);
  if (somadas.length) {
    const anteriores = noDisco().filter((n) => !somadas.includes(n));
    const db = abrir(':memory:');
    for (const n of anteriores) db.exec(`${sqlDe(n).sql};\nPRAGMA foreign_keys=OFF`);
    const semFixture = semear(db);
    if (semFixture.length) console.log(`aviso: sem linha semeada em ${semFixture.length} tabela(s):\n  ${semFixture.join('\n  ')}`);
    falhas.push(...verificar(db, somadas.map(sqlDe), anteriores));
  }
  for (const f of falhas) console.error(`FAIL ${f}`);
  if (!falhas.length) console.log(`migração: ok (${somadas.length} nova(s))`);
  return falhas.length ? 1 : 0;
}

function snapshot(origem) {
  if (process.env.CI) { console.error('--snapshot não roda no CI'); return 2; }
  if (!existsSync(origem)) { console.error(`banco não encontrado: ${origem}`); return 2; }
  const pasta = mkdtempSync(join(tmpdir(), 'migracao-'));
  let db;
  try {
    const copia = join(pasta, 'snapshot.db');
    copyFileSync(origem, copia);
    db = abrir(copia);
    for (const t of tabelas(db)) {
      for (const c of db.prepare(`PRAGMA table_info(${q(t)})`).all()) {
        if (!c.pk && PII.test(c.name) && /TEXT|CHAR/i.test(c.type)) db.exec(`UPDATE ${q(t)} SET ${q(c.name)} = 'anon-' || rowid WHERE ${q(c.name)} IS NOT NULL`);
      }
    }
    const aplicadas = db.prepare('SELECT migration_name AS n FROM _prisma_migrations WHERE finished_at IS NOT NULL').all().map((r) => r.n);
    const pendentes = noDisco().filter((n) => !aplicadas.includes(n));
    const falhas = verificar(db, pendentes.map(sqlDe), aplicadas);
    for (const f of falhas) console.error(`FAIL ${f}`);
    if (!falhas.length) console.log(`dry-run: ok (${pendentes.length} pendente(s))`);
    return falhas.length ? 1 : 0;
  } finally {
    db?.close();
    rmSync(pasta, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [modo, valor] = process.argv.slice(2);
  if (modo === '--base' && valor) process.exitCode = ci(valor);
  else if (modo === '--snapshot' && valor) process.exitCode = snapshot(valor);
  else { console.error('uso: node harness/gates/migracao.mjs --base <ref> | --snapshot <db>'); process.exitCode = 2; }
}
