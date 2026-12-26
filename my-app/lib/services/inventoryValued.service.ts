import { apiClient } from '../api/api-client';
import type { InventoryListItemInput, InventoryListViewInput } from '../../types/contracts/accounting/InventoryDto.gen';
import type {
  CreateStockAdjustmentInput,
  StockAdjustmentResponseInput,
  UnvaluedItemInput,
} from '../../types/contracts/accounting/StockAdjustmentDto.gen';

/**
 * Estoque valorado (BE-INCR-ESTOQUE-COM-VALOR): lista com custo médio, "sem valor" e o ajuste de estoque. Toda chamada é
 * `silent`: quem mostra o erro é a tela, com texto próprio. `apiClient` já prefixa `/api`.
 */
interface Envelope<T> { success: boolean; data: T }

const BASE = '/accounting/inventory';
/** Teto do `limit` no servidor (`ListInventoryQuerySchema`). */
const PAGE_SIZE = 200;
const SILENT = { silent: true } as const;
const unitQuery = (unitId: string) => `unitId=${encodeURIComponent(unitId)}`;

export const inventoryValuedService = {
  /** Lê todas as páginas: a tela casa o custo por produto e não pode cortar a lista calada. */
  async listAll(unitId: string): Promise<InventoryListViewInput> {
    const items: InventoryListItemInput[] = [];
    for (let page = 1; ; page++) {
      const { data } = await apiClient.get<Envelope<InventoryListViewInput>>(
        `${BASE}?${unitQuery(unitId)}&status=ACTIVE&page=${page}&limit=${PAGE_SIZE}`, SILENT,
      );
      items.push(...data.items);
      if (data.items.length === 0 || items.length >= data.total) return { ...data, items };
    }
  },

  async listUnvalued(unitId: string): Promise<UnvaluedItemInput[]> {
    return (await apiClient.get<Envelope<UnvaluedItemInput[]>>(`${BASE}/unvalued?${unitQuery(unitId)}`, SILENT)).data;
  },

  /** Repetir a mesma `clientKey` e o mesmo corpo devolve o mesmo ajuste e retoma o que parou. */
  async createAdjustment(body: CreateStockAdjustmentInput): Promise<StockAdjustmentResponseInput> {
    return (await apiClient.post<Envelope<StockAdjustmentResponseInput>>(`${BASE}/adjustments`, body, SILENT)).data;
  },

  /** O que quem está logado pode fazer (`GET /tenant/me`): quem não grava não vê o botão. */
  async capabilities(): Promise<string[]> {
    return (await apiClient.get<Envelope<{ capabilities: string[] }>>('/tenant/me', SILENT)).data.capabilities;
  },
};
