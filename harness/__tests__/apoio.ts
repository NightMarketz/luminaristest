import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';
import { executar } from '../cli.ts';
import type { Ambiente } from '../engine/ambiente.ts';
import { gravarEstado, lerEstado } from '../engine/armazem.ts';
import { lerTrilha } from '../engine/auditoria.ts';
import type { Resultado } from '../engine/processo.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';

/** Um repositório de mentira em pasta temporária: nada aqui toca a caixa, a fila do dono ou o estado reais. */

export const NO = 'DEMO';
export const SPEC = 'docs/demo-brief.md';
export const CABECA = 'a'.repeat(40);
export const BASE = 'b'.repeat(40);

const pastas: string[] = [];
after(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

export function pastaNova(): string {
  const pasta = mkdtempSync(join(tmpdir(), 'harness-cli-'));
  pastas.push(pasta);
  return pasta;
}

export function escrever(pasta: string, caminho: string, conteudo: string): string {
  const arquivo = join(pasta, caminho);
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, conteudo);
  return arquivo;
}

export const nota = (id: string, writeSet: readonly string[]): string =>
  `---\nid: ${JSON.stringify(id)}\nwrite_set: ${JSON.stringify(writeSet)}\n---\n# ${id}\n`;

const ok = (stdout: string): Resultado => ({ status: 0, stdout, stderr: '' });

export function mundo() {
  const pasta = pastaNova();
  const repo = join(pasta, 'repo');
  escrever(repo, `docs/plano/nos/${NO}.md`, nota(NO, ['harness/**', '.claude/prompts/maestro.md']));
  escrever(repo, SPEC, '# BRIEF de mentira\n');
  const gh = {
    chamadas: [] as string[][],
    state: 'OPEN' as 'OPEN' | 'CLOSED' | 'MERGED',
    head: CABECA,
    checks: ['pass', 'skipping'] as string[],
    arquivos: ['server/src/app.ts'] as string[],
    falha: false,
  };
  const classe = { revisor: false };
  const relogio = { agora: new Date('2026-12-03T15:00:00.000Z') };
  const saidas: string[] = [];
  const erros: string[] = [];
  const amb: Ambiente = {
    repo,
    raiz: join(pasta, 'harness'),
    turno: join(pasta, 'turno'),
    agora: () => relogio.agora,
    git: () => ok(`${BASE}\n`),
    gh: (args) => {
      gh.chamadas.push([...args]);
      if (gh.falha) return { status: 1, stdout: '', stderr: 'gh fora do ar' };
      if (args[1] === 'view') return ok(JSON.stringify({ state: gh.state, headRefOid: gh.head }));
      if (args[1] === 'diff') return ok(gh.arquivos.map((a) => `diff --git a/${a} b/${a}\n+linha\n`).join(''));
      const verde = gh.checks.every((b) => b !== 'fail' && b !== 'pending');
      return { status: verde ? 0 : 8, stdout: JSON.stringify(gh.checks.map((bucket) => ({ bucket, name: 'ci', state: bucket }))), stderr: '' };
    },
    classeRisco: () => ok(JSON.stringify({ classe: 'vermelho', revisor: classe.revisor, lote: false })),
    saida: (l) => void saidas.push(l),
    erro: (l) => void erros.push(l),
  };

  async function rodar(...argv: string[]) {
    saidas.length = 0;
    erros.length = 0;
    const codigo = await executar(argv, amb);
    return { codigo, saida: saidas.join('\n'), erro: erros.join('\n') };
  }

  const base: EstadoTarefa = {
    versao: 1, task_id: NO, tipo: 'no', estado: 'INTAKE', spec_id: SPEC, autorizacao: 'executa', attempt: 0,
    rodada_revisao: 0, saidas: [], atualizado_em: relogio.agora.toISOString(),
  };

  return {
    pasta, repo, amb, gh, classe, relogio, rodar,
    semear: (muda: Partial<EstadoTarefa>) => gravarEstado(amb.raiz, { ...base, ...muda }),
    estado: (id = NO) => lerEstado(amb.raiz, id),
    trilha: () => lerTrilha(amb.raiz),
  };
}
