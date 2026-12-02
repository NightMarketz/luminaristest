import type { IDynamicTableData } from '../components/shared/dynamic-tables.client';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

/**
 * Linhas de uma tabela relacionada (`GET` dos dados da tabela, por `DynamicTableService.getTableData`), para quem
 * monta rótulos de relação: o `RelationSelector` e as telas que traduzem id em nome.
 *
 * Forma: só `fetchRelated`, uma leitura imperativa que não é ação de escrita, sem a união `loading|error|loaded` do
 * BRIEF §5.2 — cada tela chama a leitura dentro do próprio efeito, na ordem dela (guarda de requisição, uma tabela
 * por vez) e guarda o estado que já tinha. A função é a mesma em todo render: pode entrar em dep array sem refazer
 * o efeito.
 */
export interface RelatedTableData {
  /** Chave vazia → `[]`, sem requisição. Falha → rejeita com `Error` (a mensagem do serviço ou o texto padrão). */
  fetchRelated: (tableKey: string) => Promise<IDynamicTableData[]>;
}

async function fetchRelated(tableKey: string): Promise<IDynamicTableData[]> {
  if (!tableKey || typeof tableKey !== 'string' || tableKey.trim().length === 0) {
    return [];
  }

  try {
    const body = await DynamicTableService.getTableData(tableKey);
    return (body.data || []) as IDynamicTableData[];
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load related data';
    throw new Error(message);
  }
}

const state: RelatedTableData = { fetchRelated };

export function useRelatedTableData(): RelatedTableData {
  return state;
}
