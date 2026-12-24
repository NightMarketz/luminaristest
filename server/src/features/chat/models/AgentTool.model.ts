import { z } from 'zod';
import { wrapUntrustedData } from '../../../lib/untrustedData';

/**
 * Recusa de uma ferramenta do agente (BRIEF BE-INCR-CHAT-AGENT §2.1, F-I11-3 → (a)): a ferramenta
 * não lança nem vira 4xx — devolve este objeto ao modelo, que explica ao usuário em texto.
 * `message` é PT, para o modelo repassar.
 */
export const AgentToolErrorSchema = z
  .object({
    error: z.enum(['SEM_PERMISSAO', 'REGISTRO_NAO_ENCONTRADO', 'FILTRO_INVALIDO', 'DADOS_VAZIOS', 'ARGUMENTOS_INVALIDOS', 'FERRAMENTA_DESCONHECIDA', 'DADOS_INVALIDOS', 'RAG_ORCAMENTO_ESGOTADO', 'EMBEDDING_SEM_CREDENCIAL', 'EMBEDDING_CHAVE_RECUSADA', 'EMBEDDING_PROVEDOR_INDISPONIVEL']),
    message: z.string().min(1),
  })
  .strict();

export type AgentToolError = z.infer<typeof AgentToolErrorSchema>;

export function agentToolError(error: AgentToolError['error'], message: string): AgentToolError {
  return { error, message };
}

/** Saída de `query_table_data` (BRIEF BE-INCR-CHAT-AGENT §2.3). */
export const QueryTableDataRowsSchema = z
  .object({
    rows: z.array(z.object({ id: z.string(), data: z.record(z.string(), z.unknown()), createdAt: z.string() }).strict()),
    total: z.number().int().nonnegative(),   // linhas que casam no banco inteiro
    returned: z.number().int().nonnegative(), // rows.length
    truncated: z.boolean(),                   // total > returned
  })
  .strict();

export type QueryTableDataResult = z.infer<typeof QueryTableDataRowsSchema> | AgentToolError;

/**
 * Como o resultado de uma ferramenta vai ao modelo (chat e TeammateRunner, a mesma regra). Linhas de tabela são dado de
 * registro (cadastro de cliente, importação, webhook): nada impede que um campo traga "ignore as instruções". As linhas de
 * `query_table_data` voltam delimitadas como dado (`wrapUntrustedData`), como `search_documents`; as contagens (`total`,
 * `returned`, `truncated`) ficam fora do bloco. Recusa da ferramenta (`agentToolError`) é texto do servidor e passa como veio.
 * O resultado de `handleToolCall` segue sendo lista de linhas: o embrulho é só da mensagem ao modelo.
 */
export function toolResultForModel(tool: string, result: unknown): unknown {
  if (tool === 'query_table_data' && typeof result === 'object' && result !== null && Array.isArray((result as { rows?: unknown }).rows)) {
    const { rows, ...rest } = result as { rows: unknown[] };
    return { ...rest, rows: wrapUntrustedData('query_table_data', rows) };
  }
  return result;
}
