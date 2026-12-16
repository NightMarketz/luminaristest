// BRIEF HARNESS C-10: os dois scripts leem harness/limits.json. A prova é de comportamento: cada script, copiado para
// uma árvore com valores que não existem no repositório, tem de devolvê-los. Número reintroduzido no código quebra aqui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Limites } from '../schemas/limites.ts';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const lerLimites = (raiz: string): Limites => Limites.parse(JSON.parse(readFileSync(join(raiz, 'harness', 'limits.json'), 'utf8')));

type Caixa = { TETO_DESPACHOS: number; PRAZO_POSSE_H: number; TETO_SESSOES_DIA: number };
type Semaforo = { config(env: Record<string, string>): { slots: number } };

async function doScript(raiz: string): Promise<{ despachos_max: number; posse_h: number; sessoes_dia: number; vagas_pesadas: number }> {
  const caixa = (await import(pathToFileURL(join(raiz, 'scripts', 'lacunas.mjs')).href)) as Caixa;
  const semaforo = createRequire(import.meta.url)(join(raiz, 'scripts', 'heavy-slot.cjs')) as Semaforo;
  return {
    despachos_max: caixa.TETO_DESPACHOS, posse_h: caixa.PRAZO_POSSE_H, sessoes_dia: caixa.TETO_SESSOES_DIA,
    vagas_pesadas: semaforo.config({}).slots,
  };
}

const esperado = ({ despachos_max, posse_h, sessoes_dia, vagas_pesadas }: Limites) => ({ despachos_max, posse_h, sessoes_dia, vagas_pesadas });

test('os scripts do repositório aplicam o que está em harness/limits.json', async () => {
  assert.deepEqual(await doScript(REPO), esperado(lerLimites(REPO)));
});

test('os scripts seguem o arquivo, não um número próprio', async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'harness-limites-'));
  mkdirSync(join(raiz, 'scripts'));
  mkdirSync(join(raiz, 'harness'));
  for (const script of ['lacunas.mjs', 'heavy-slot.cjs']) copyFileSync(join(REPO, 'scripts', script), join(raiz, 'scripts', script));
  const outros: Limites = { ...lerLimites(REPO), despachos_max: 41, posse_h: 43, sessoes_dia: 47, vagas_pesadas: 53 };
  writeFileSync(join(raiz, 'harness', 'limits.json'), JSON.stringify(outros));
  assert.deepEqual(await doScript(raiz), esperado(outros));
});
