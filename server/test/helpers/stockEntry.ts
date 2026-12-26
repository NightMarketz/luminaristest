/**
 * Preparo de teste: saldo para produto de venda. A API genérica recusa a entrada manual (EV-22), então a linha entra
 * como a do próprio sistema (`isSystem`, a mesma porta do Contas a Pagar e do ajuste de estoque).
 */
import { getFactory } from '@/lib/factory';

export async function systemStockEntry(userId: string, movementsTableId: string, data: Record<string, unknown>) {
  return getFactory()
    .getDynamicTableService()
    .createTableData({ userId, role: 'USER' } as never, movementsTableId, { data: { reason: 'Adjustment', ...data } }, { isSystem: true });
}
