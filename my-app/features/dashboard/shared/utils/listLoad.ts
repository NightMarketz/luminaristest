/** O que uma lista precisa saber de cada tabela que lê (`useTableData`). */
export interface ListSource {
  isLoading: boolean;
  error: string | null;
  forbidden: boolean;
  hasLoaded: boolean;
  refetch: () => Promise<void>;
}

export type ListLoadProblemKind = 'error' | 'forbidden';

export interface ListLoad {
  /** Ainda não há o que mostrar. Recarga de lista já carregada não conta: a lista fica na tela. */
  isFirstLoad: boolean;
  problem: ListLoadProblemKind | null;
  /** Falta uma tabela sem a qual a lista mentiria (vazia, ou com zero no lugar do valor). */
  blocked: boolean;
  /** Repete só o que falhou. */
  retry: () => void;
}

/**
 * Estado de carga de uma lista que junta várias tabelas. `required`: sem ela a lista não abre; `optional`: a lista
 * abre com aviso. "Sem permissão" só quando nada mais falhou: havendo outro erro, tentar de novo ainda ajuda.
 */
export function listLoadOf(required: ListSource[], optional: ListSource[] = [], relationsLoading = false): ListLoad {
  const sources = [...required, ...optional];
  const failed = sources.filter((s) => s.error);
  return {
    isFirstLoad: relationsLoading || sources.some((s) => s.isLoading && !s.hasLoaded),
    problem: failed.length === 0 ? null : failed.every((s) => s.forbidden) ? 'forbidden' : 'error',
    blocked: required.some((s) => s.error && !s.hasLoaded),
    retry: () => { failed.forEach((s) => void s.refetch()); },
  };
}
