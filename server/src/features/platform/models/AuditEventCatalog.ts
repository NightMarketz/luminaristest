/** O que um evento da trilha pode gravar. */
export interface AuditEventSpec {
  /**
   * Chaves do payload que sobrevivem à canonicalização; o resto (token, PII, corpo da requisição) é descartado. Dinheiro
   * chega como string, nunca number. A lista decide a CHAVE, nunca o VALOR.
   */
  keys: readonly string[];
  /**
   * Quais das `keys` são texto livre digitado (`description`/`reason`): o nome de contraparte nelas é mascarado antes do hash
   * (`domain/audit/auditFreeTextMask`). Campo só de id não entra. Chave fora de `keys` é erro: seria mascarada e depois
   * descartada. O teste `auditFreeTextMask` cobra as duas direções.
   */
  freeText?: readonly string[];
}

/**
 * Eventos que um domínio emite (ADR-PAIS-NA-BORDA §5, fatia F2, item 13). Cada domínio declara o seu em
 * `features/<d>/domain/audit/<d>AuditEvents.ts`; o que só existe em um país, em `features/<d>/paises/<cc>/domain/audit/`.
 * O `lib/factory.ts` soma todos. Emitir evento não declarado lança dentro da `tx` e desfaz a operação.
 */
export type AuditEventCatalog = Readonly<Record<string, AuditEventSpec>>;
