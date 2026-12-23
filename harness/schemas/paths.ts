import { z } from 'zod';
import { InputEnvelope } from './input-envelope.ts';

/**
 * BRIEF HARNESS §4.7 (D1, D3, D5): `harness/paths.json`. Quem impõe é o hook `harness/hooks/pre-tool-use.mjs` (que lê o
 * JSON sem esquema, porque roda só com `node:`) e o gate de escopo; este esquema é a prova de forma, rodada no teste.
 */
const Globs = z.array(z.string().min(1));

export const PapelDeCaminho = z.object({
  /** O que o papel pode ler dentro da worktree (segredo é barrado à parte). */
  leitura: Globs,
  /** O que pode escrever. `<allowed_paths>` e `<BRIEF>` vêm do Input Envelope da sessão. */
  escrita: Globs,
  /** O que não lê nem escreve, mesmo dentro de `escrita`. */
  proibido: Globs,
  /** Prefixos de comando aceitos no Bash/PowerShell (D3). Vazio = o papel não tem shell. */
  shell: z.array(z.string().min(1)),
}).strict();
export type PapelDeCaminho = z.infer<typeof PapelDeCaminho>;

export const Paths = z.object({
  versao: z.literal(1),
  segredo: Globs.min(1),
  segredo_liberado: Globs,
  barrado_todos: z.array(z.string().min(1)).min(1),
  /** Papel sem entrada aqui não escreve nem usa shell. */
  papeis: z.partialRecord(InputEnvelope.shape.role, PapelDeCaminho),
}).strict();
export type Paths = z.infer<typeof Paths>;
