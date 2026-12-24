type Row = Record<string, unknown>;

/** Regras de uma tabela por cima do formulário genérico. Quem abre o formulário passa; sem elas, nada muda. */
export interface RecordFormRules {
  /** Sugestões por campo: lista para escolher, com a opção de digitar outro valor. */
  suggestions?: Record<string, string[]>;
  /** Erros por campo, conferidos antes de enviar. `before` é vazio na criação. */
  validate?: (data: Row, before: Row) => Record<string, string>;
  /** Pergunta antes de gravar a edição; `null` grava direto. */
  confirmUpdate?: (data: Row, record: { id: string; data?: object | null }) => { title: string; message: string; confirmLabel?: string } | null;
  /** Troca a recusa do servidor por erros nos campos; `null` mostra a mensagem do servidor. */
  explainRefusal?: (err: unknown, data: Row, recordId?: string) => Promise<Record<string, string> | null>;
}
