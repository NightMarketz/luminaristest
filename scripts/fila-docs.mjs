#!/usr/bin/env node
// Contador read-only da fila de PR por arquivo quente (nó GOV-FILA-DOCS, OPS-005 item 9).
// Uso: node scripts/fila-docs.mjs            → lê `gh pr list` e imprime 1 linha por arquivo quente
//      --entrada F                          → lê a lista de PRs de um arquivo JSON (teste/offline)
//      --json                               → saída em JSON (para rotina/script), em vez de texto
//      --base B                             → conta só PRs com essa base (padrão: main)
// Só lê: não escreve no GitHub nem no disco. Imprime e não recusa (quem decide é quem abre o PR).
// Regras em docs/operating-manual/FILA-DE-PR-DOCS.md.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const QUENTES = [
  'CLAUDE.md',
  'docs/operating-manual/GAP-MAP.md',
  '.claude/prompts/maestro.md',
  '.claude/skills/_OPERATING-GATES.md',
  'scripts/lacunas.mjs',
  'docs/operating-manual/CLAUDE-RAIZ-DETALHE.md',
  '.claude/skills/sessao-feature/SKILL.md',
];
export const WIP = 1;
export const TTL_HORAS = 48;

// prs: [{ number, isDraft, createdAt, baseRefName, files: [{ path }] }] (formato de `gh pr list --json`)
// Só disputa a vaga quem mira a mesma base: PR para ramo integration/* não conflita com PR para main.
export function avaliar(prs, agora = new Date(), quentes = QUENTES, base = 'main') {
  return quentes.map((arquivo) => {
    const abertos = prs
      .filter((pr) => !pr.isDraft && (pr.baseRefName ?? 'main') === base && (pr.files ?? []).some((f) => f.path === arquivo))
      .map((pr) => {
        const horas = (agora.getTime() - new Date(pr.createdAt).getTime()) / 36e5;
        return { number: pr.number, horas, velho: horas > TTL_HORAS };
      })
      .sort((a, b) => a.number - b.number);
    return { arquivo, abertos, cheio: abertos.length > WIP, velhos: abertos.filter((p) => p.velho).map((p) => p.number) };
  });
}

export function formatar(linhas) {
  return linhas
    .map(({ arquivo, abertos, cheio, velhos }) => {
      const estado = cheio ? 'CHEIO' : abertos.length >= WIP ? 'OCUPADO' : 'OK';
      const lista = abertos.map((p) => `#${p.number}${p.velho ? '(VELHO)' : ''}`).join(' ') || '—';
      return `${estado.padEnd(5)} ${abertos.length}/${WIP} ${arquivo} · ${lista}${velhos.length ? ' · VELHO' : ''}`;
    })
    .join('\n');
}

function lerBase(argv) {
  const i = argv.indexOf('--base');
  return i >= 0 ? argv[i + 1] : 'main';
}

function lerPrs(argv) {
  const i = argv.indexOf('--entrada');
  if (i >= 0) {
    if (!argv[i + 1]) throw new Error('--entrada precisa de um caminho de arquivo JSON');
    return JSON.parse(fs.readFileSync(argv[i + 1], 'utf8'));
  }
  const out = execFileSync(
    'gh',
    ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,isDraft,createdAt,baseRefName,files'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(out);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const argv = process.argv.slice(2);
  const base = lerBase(argv);
  const linhas = avaliar(lerPrs(argv), new Date(), QUENTES, base);
  console.log(argv.includes('--json') ? JSON.stringify({ base, wip: WIP, ttlHoras: TTL_HORAS, linhas }, null, 2) : formatar(linhas));
}
