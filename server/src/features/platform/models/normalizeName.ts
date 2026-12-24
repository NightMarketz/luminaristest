/**
 * Forma comparável de um nome: sem espaço nas pontas, espaços internos colapsados, minúsculas. Sem tirar acento: "Café" e
 * "Cafe" continuam nomes diferentes (F-W2A-3, 30/08/2026).
 *
 * Primitiva comum (ADR-PAIS-NA-BORDA §5, fatia F2, item 10): é a chave de negócio da contraparte e também o que a máscara da
 * auditoria usa para achar o nome no texto livre. Se as duas divergissem, a máscara deixaria passar nome cadastrado.
 */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
