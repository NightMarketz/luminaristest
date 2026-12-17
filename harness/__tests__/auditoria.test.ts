import assert from 'node:assert/strict';
import fs, { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, mock, test } from 'node:test';
import { acrescentar, completarTrilha, lerTrilha, pastaDaTrilha, ultimaLinha } from '../engine/auditoria.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';

const pastas: string[] = [];
const raizNova = () => {
  const pasta = mkdtempSync(join(tmpdir(), 'harness-trilha-'));
  pastas.push(pasta);
  return pasta;
};
after(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

const linha = (ts: string, remendo: Partial<LinhaAuditoria> = {}): LinhaAuditoria => ({
  versao: 1, ts, ator: 'motor', tipo: 'transicao', task_id: 'HARNESS', ...remendo,
});

test('acrescenta no arquivo do mês, sem reescrever o que havia', () => {
  const raiz = raizNova();
  acrescentar(raiz, linha('2026-12-03T12:00:00.000Z', { evento: 'spec_entregue', para: 'SPEC_LOCKED' }));
  const primeira = readFileSync(join(pastaDaTrilha(raiz), '2026-12.jsonl'), 'utf8');
  acrescentar(raiz, linha('2026-12-04T12:00:00.000Z', { evento: 'plano_aprovado', para: 'PLAN_APPROVED' }));
  acrescentar(raiz, linha('2027-01-01T00:00:00.000Z', { task_id: 'OUTRA' }));
  assert.deepEqual(readdirSync(pastaDaTrilha(raiz)).sort(), ['2026-12.jsonl', '2027-01.jsonl']);
  assert.ok(readFileSync(join(pastaDaTrilha(raiz), '2026-12.jsonl'), 'utf8').startsWith(primeira));
  assert.equal(lerTrilha(raiz).length, 3);
  assert.equal(ultimaLinha(raiz, 'HARNESS', () => true)?.evento, 'plano_aprovado');
  assert.equal(ultimaLinha(raiz, 'HARNESS', (l) => l.evento === 'spec_entregue')?.para, 'SPEC_LOCKED');
  assert.equal(ultimaLinha(raiz, 'NADA', () => true), undefined);
});

test('ao abrir o mês, apaga os meses com mais de 180 dias', () => {
  const raiz = raizNova();
  mkdirSync(pastaDaTrilha(raiz), { recursive: true });
  // Corte de 2026-12-03: 2026-06-06. Maio acabou antes; junho ainda tem dia dentro dos 180.
  for (const nome of ['2025-12.jsonl', '2026-05.jsonl', '2026-06.jsonl', 'leia-me.txt']) writeFileSync(join(pastaDaTrilha(raiz), nome), '');
  acrescentar(raiz, linha('2026-12-03T12:00:00.000Z'));
  assert.deepEqual(readdirSync(pastaDaTrilha(raiz)).sort(), ['2026-06.jsonl', '2026-12.jsonl', 'leia-me.txt']);
});

test('mês já aberto não apaga nada', () => {
  const raiz = raizNova();
  acrescentar(raiz, linha('2026-12-03T12:00:00.000Z'));
  writeFileSync(join(pastaDaTrilha(raiz), '2025-01.jsonl'), '');
  acrescentar(raiz, linha('2026-12-04T12:00:00.000Z'));
  assert.ok(readdirSync(pastaDaTrilha(raiz)).includes('2025-01.jsonl'));
});

test('linha fora do contrato não entra; linha ilegível é erro de infra', () => {
  const raiz = raizNova();
  assert.throws(() => acrescentar(raiz, linha('ontem')));
  acrescentar(raiz, linha('2026-12-03T12:00:00.000Z'));
  appendFileSync(join(pastaDaTrilha(raiz), '2026-12.jsonl'), '{"versao":1\n');
  assert.throws(() => lerTrilha(raiz), (e) => e instanceof ErroDoMotor && e.codigo === 1 && /linha 2/.test(e.message));
});

test('fim cortado que nenhum estado tem inteiro é corrupção: nada entra depois dele e a leitura continua recusando', () => {
  const raiz = raizNova();
  const arquivo = join(pastaDaTrilha(raiz), '2026-12.jsonl');
  acrescentar(raiz, linha('2026-12-03T12:00:00.000Z'));
  const corte = readFileSync(arquivo, 'utf8').slice(0, 30);
  writeFileSync(arquivo, corte);
  for (const tentar of [() => acrescentar(raiz, linha('2026-12-04T12:00:00.000Z')), () => completarTrilha(raiz)]) {
    assert.throws(tentar, (e) => e instanceof ErroDoMotor && e.codigo === 1 && /linha cortada/.test(e.message));
  }
  assert.equal(readFileSync(arquivo, 'utf8'), corte);
  assert.throws(() => lerTrilha(raiz), ErroDoMotor);
});

test('ler o fim e acrescentar é uma vez só: a trilha fica travada até a linha entrar', () => {
  const raiz = raizNova();
  const original = fs.appendFileSync;
  const visto: boolean[] = [];
  mock.method(fs, 'appendFileSync', (...args: Parameters<typeof original>) => {
    visto.push(existsSync(join(pastaDaTrilha(raiz), 'trilha.lock')));
    return original(...args);
  });
  syncBuiltinESMExports();
  try { acrescentar(raiz, linha('2026-12-03T12:00:00.000Z')); } finally { mock.restoreAll(); syncBuiltinESMExports(); }
  assert.deepEqual(visto, [true]);
});

test('a mesma linha não entra duas vezes; a que só começa ou termina igual entra', () => {
  const raiz = raizNova();
  for (const id of ['A', 'A', 'A-2', 'A-2', 'A']) acrescentar(raiz, linha('2026-12-03T12:00:00.000Z', { task_id: id }));
  assert.deepEqual(lerTrilha(raiz).map((l) => l.task_id), ['A', 'A-2']);
  assert.deepEqual(readdirSync(pastaDaTrilha(raiz)), ['2026-12.jsonl']); // a trava saiu
});
