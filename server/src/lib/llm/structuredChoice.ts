/**
 * Helpers puros de saída estruturada, comuns ao `OpenAIService` e ao `AnthropicService`. Moram aqui (e não no
 * `OpenAIService`) para os dois serviços usarem sem um importar o outro (X3-no-circular): o `OpenAIService`
 * chama o `AnthropicService` como reserva.
 */

/**
 * Classificação presa a um conjunto fechado (BE-INCR-KIT-SETOR-EMENDA-1 PR-K3, item 7c; L1 do dono, 13/10): structured
 * outputs `json_schema` strict, com `key` = uma das opções ou `null` — a API não pode devolver valor fora da lista.
 */
export function buildEnumResponseFormat(options: readonly string[]) {
  return {
    type: 'json_schema' as const,
    json_schema: {
      name: 'classificacao',
      strict: true,
      schema: {
        type: 'object',
        properties: { key: { anyOf: [{ type: 'string', enum: [...options] }, { type: 'null' }] } },
        required: ['key'],
        additionalProperties: false,
      },
    },
  };
}

/** Lê a escolha da resposta; JSON inválido, `null` ou valor fora de `options` ⇒ `null` (defesa além do schema). */
export function parseEnumChoice(content: string | null | undefined, options: readonly string[]): string | null {
  if (!content) return null;
  try {
    const key = (JSON.parse(content) as { key?: unknown }).key;
    return typeof key === 'string' && options.includes(key) ? key : null;
  } catch {
    return null;
  }
}

/**
 * Escolha MÚLTIPLA presa a um conjunto fechado — irmã do `buildEnumResponseFormat` (W5 item 9, c12 do I8): `keys` é
 * uma lista cujos itens só podem ser opções. Lista vazia = nenhuma escolha.
 */
export function buildEnumSetResponseFormat(options: readonly string[]) {
  return {
    type: 'json_schema' as const,
    json_schema: {
      name: 'selecao' as const,
      strict: true as const,
      schema: {
        type: 'object' as const,
        properties: { keys: { type: 'array' as const, items: { type: 'string' as const, enum: [...options] } } },
        required: ['keys'] as ['keys'],
        additionalProperties: false as const,
      },
    },
  };
}

/** Lê a escolha múltipla; JSON inválido ⇒ `[]`; item fora de `options` é descartado; duplicata conta uma vez. */
export function parseEnumSetChoice(content: string | null | undefined, options: readonly string[]): string[] {
  if (!content) return [];
  try {
    const keys = (JSON.parse(content) as { keys?: unknown }).keys;
    if (!Array.isArray(keys)) return [];
    return [...new Set(keys.filter((k): k is string => typeof k === 'string' && options.includes(k)))];
  } catch {
    return [];
  }
}

/**
 * BRD F-56.2 (decisão do dono, BRD Q7 = a, 10/11): resposta cortada pelo limite de tokens volta com o texto recebido
 * e este aviso, em vez de passar por completa. Só nos métodos de texto livre; os de `json_schema` já caem no ramo de
 * parse quando o JSON vem cortado.
 */
export const TRUNCATED_REPLY_NOTICE = '\n\n[Resposta cortada: o limite de tamanho da resposta foi atingido.]';
