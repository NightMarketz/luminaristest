/**
 * Regra única do `reasoning_effort` no Chat Completions da OpenAI, usada pelo `OpenAiLlmProvider` (teammate/chat) e pelo
 * `OpenAIService.getChatCompletionWithToolsAndHistory` (agente). Mora aqui para os dois não divergirem.
 *
 * O gpt-6-luna devolve 400 (param `reasoning_effort`) em todo pedido com `tools` que não leve `reasoning_effort: 'none'`.
 * Fonte: teste do dono contra a API real em 19/12/2026 (sem o campo: 400; com `'none'`: 130 chamadas aceitas). A
 * regressão veio com o #1600 (14/12), que passou todos os papéis para o gpt-6-luna.
 *
 * Só esse modelo entra na lista. gpt-4o, gpt-4o-mini e gpt-4.1 fazem o contrário (400 se o campo vier junto, medido na
 * mesma data) e modelo desconhecido segue sem o campo, como antes. Outro modelo só entra aqui com a documentação oficial
 * da OpenAI (reasoning guide) ou medição na API real.
 */
const REQUIRE_EFFORT_NONE_WITH_TOOLS: ReadonlySet<string> = new Set(['gpt-6-luna']);

/** `'none'` existe no tipo do SDK `openai` (`ReasoningEffort`, 7.74.0); o tipo local do adaptador só repete o valor usado. */
export type OpenAiReasoningEffortField = { reasoning_effort: 'none' } | Record<string, never>;

/**
 * Campo para espalhar no corpo do pedido: `{ reasoning_effort: 'none' }` só quando há ferramentas (lista não vazia) E o
 * modelo exige; senão `{}` (o campo nem existe no corpo).
 */
export function reasoningEffortFor(model: string, tools: ReadonlyArray<unknown> | null | undefined): OpenAiReasoningEffortField {
  return tools && tools.length > 0 && REQUIRE_EFFORT_NONE_WITH_TOOLS.has(model) ? { reasoning_effort: 'none' } : {};
}
