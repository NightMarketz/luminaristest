#!/usr/bin/env node
// Trava do "só encolhe" do baseline da regra U10-view-via-hook (dono, 01/12/2026, F-VH-4 de
// docs/architecture/FE-VIEW-VIA-HOOK-brief.md; ADR-ARCH-BOUNDARIES, emenda 2026-12-01).
//
// O `check:arch` barra aresta nova, mas quem regenera o baseline absorve o que quiser. Este script
// compara a CONTAGEM de entradas da U10 no baseline do checkout com a do mesmo arquivo na base:
//   cresceu                      → falha
//   base ilegível                → falha (nunca pula)
//   base ainda sem a regra       → dispensa (é o PR que cria a regra: 0 → N)
//
// O que NÃO pega (declarado no ADR): trocar uma aresta por outra com a mesma contagem, e mover
// arquivo regenerando o baseline. Só a U10; as outras regras e o server ficam como estão.
//
// Uso (CI, job `frontend`): node scripts/baseline-so-encolhe.mjs --base <ref>
// Teste: node --test scripts/baseline-so-encolhe.test.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REGRA = 'U10-view-via-hook';
export const BASELINE = 'my-app/.dependency-cruiser-known-violations.json';
export const CONFIG = 'my-app/.dependency-cruiser.cjs';

/** Entradas da regra num baseline do dependency-cruiser (texto JSON). Lança se o texto não for o array esperado. */
export function entradasDaRegra(textoBaseline, regra = REGRA) {
  const lista = JSON.parse(textoBaseline);
  if (!Array.isArray(lista)) throw new Error('baseline não é um array');
  return lista.filter((v) => v && v.rule && v.rule.name === regra);
}

const chave = (v) => `${v.from} → ${v.to}`;

/**
 * Decide a trava. Textos `null` = arquivo ilegível na base.
 * @param {{ configBase: string | null, baselineBase: string | null, baselineAtual: string, regra?: string }} entrada
 * @returns {{ ok: boolean, motivo: string }}
 */
export function decidir({ configBase, baselineBase, baselineAtual, regra = REGRA }) {
  let atual;
  try {
    atual = entradasDaRegra(baselineAtual, regra);
  } catch (e) {
    return { ok: false, motivo: `baseline do checkout ilegível (${BASELINE}): ${e.message}` };
  }
  if (configBase === null) {
    return { ok: false, motivo: `não consegui ler ${CONFIG} na base; sem a base a trava não compara, e não pula.` };
  }
  if (!configBase.includes(regra)) {
    return {
      ok: true,
      motivo: `dispensa: a base ainda não tem a regra ${regra} (este é o PR que a cria). Baseline entra com ${atual.length} entradas.`,
    };
  }
  let base;
  try {
    if (baselineBase === null) throw new Error('arquivo ausente');
    base = entradasDaRegra(baselineBase, regra);
  } catch (e) {
    return { ok: false, motivo: `baseline da base ilegível (${BASELINE}): ${e.message}` };
  }
  if (atual.length > base.length) {
    const conhecidas = new Set(base.map(chave));
    const novas = atual.map(chave).filter((k) => !conhecidas.has(k));
    return {
      ok: false,
      motivo:
        `o baseline da ${regra} cresceu: ${base.length} na base → ${atual.length} aqui. Ele só encolhe ` +
        `(Contrato §3): mova a chamada do serviço para um hook em vez de acrescentar a aresta.\n` +
        novas.map((k) => `  + ${k}`).join('\n') +
        `\nSe a base encolheu depois que esta branch saiu dela, atualize a branch com a base.`,
    };
  }
  return { ok: true, motivo: `ok: ${regra} com ${atual.length} entradas (base: ${base.length}).` };
}

function gitShow(raiz, ref, caminho) {
  try {
    return execFileSync('git', ['show', `${ref}:${caminho}`], {
      cwd: raiz,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

function main(argv) {
  const i = argv.indexOf('--base');
  const ref = i >= 0 ? argv[i + 1] : undefined;
  if (!ref) {
    console.error('uso: node scripts/baseline-so-encolhe.mjs --base <ref>');
    return 2;
  }
  let raiz;
  try {
    raiz = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  } catch {
    console.error('baseline-so-encolhe: fora de um repositório git.');
    return 1;
  }
  let baselineAtual;
  try {
    baselineAtual = readFileSync(join(raiz, BASELINE), 'utf8');
  } catch (e) {
    console.error(`baseline-so-encolhe: não li ${BASELINE}: ${e.message}`);
    return 1;
  }
  const configBase = gitShow(raiz, ref, CONFIG);
  const baselineBase = configBase === null ? null : gitShow(raiz, ref, BASELINE);
  const { ok, motivo } = decidir({ configBase, baselineBase, baselineAtual });
  (ok ? console.log : console.error)(`baseline-so-encolhe (base ${ref}): ${motivo}`);
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
