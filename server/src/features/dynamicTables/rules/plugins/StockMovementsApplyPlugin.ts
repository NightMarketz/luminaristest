/**
 * StockMovementsApplyPlugin
 *
 * Applies manual inventory movements (In/Out) to Product Units, excluding those
 * generated via sales (which are handled atomically by SalesPlugin).
 *
 * - beforeCreate: validates the movement row, refuses a system key and the manual entry of a sale product
 * - beforeUpdate: refuses editing system rows and movements of sale products
 * - afterCreate: applies the stock delta
 * - afterUpdate: reverts previous effect and applies new effect
 * - beforeDelete: reverts movement effect
 *
 * The stock is written only in hooks that run INSIDE the row's transaction (after* and beforeDelete), so a failed
 * movement write leaves the balance untouched and the balance read is not stale (L-20261222-123506-8d5b).
 *
 * Note: field formats/ranges/presence are enforced declaratively by the schema; this
 * plugin only handles the cross-table side-effect of applying movements to stock.
 */
import type { RulePlugin, RuleContext } from '../RuleTypes';
import type { IDynamicTableData } from '../../models/DynamicTable.model';
import { ValidationError } from '../../../../lib/errors';
import { resolveTable, tableMatches } from '../shared/tableFinder';

const SCHEMA_KEYS = {
  PRODUCT_UNITS: 'productUnits',
  MOVEMENTS: 'stockMovements',
};

export const StockMovementsApplyPlugin: RulePlugin = {
  name: 'StockMovementsApplyPlugin',
  supports(ctx) {
    return tableMatches(ctx.table, { categories: ['inventory'], internalNames: [SCHEMA_KEYS.MOVEMENTS], names: ['Stock Movements', 'stockMovements', 'Movimentações de Estoque'] });
  },
  async beforeCreate(ctx) {
    // Basic validation: required fields
    const productId = String(ctx.after?.productId || '');
    const unitId = String(ctx.after?.unitId || '');
    const type = String(ctx.after?.type || '');
    const quantity = Number(ctx.after?.quantity || 0);
    if (!productId) throw new ValidationError('productId é obrigatório para movimentações.');
    if (!unitId) throw new ValidationError('unitId é obrigatório para movimentações.');
    if (!(type === 'In' || type === 'Out')) throw new ValidationError('type inválido para movimentação.');
    if (!(quantity > 0)) throw new ValidationError('quantity deve ser maior que zero.');

    // EV-22 (i): a chave é como o Contas a Pagar e o ajuste sabem que a linha já existe. Uma imitação de `:reversal` faria
    // o estorno de verdade ser pulado, e a linha imitada não poderia mais ser apagada.
    if (ctx.isSystem !== true && isSystemRow(ctx.after)) throw new ValidationError(RESERVED_KEY_MESSAGE);

    // Entradas vindas do Payable de inventário (BE-INCR-PURCHASE-PHYSICAL-SYNC) já nasceram
    // valoradas no razão (D 1.1.6 × C 2.1.2 + receiveStock) e trazem fornecedor via Counterparty.
    // O discriminador é o PREFIXO do detailKey — campo DECLARADO no preset stockMovements: o
    // buildZodSchema do motor REMOVE chaves fora do schema antes do plugin (finding do review
    // independente — um sourceType custom não sobrevive ao strip; detailKey sobrevive).
    // INV F-41.1 (resíduo, dono 10/11: "Exigir isSystem"): o prefixo é forjável num POST genérico; o isSystem não (o motor
    // tira `__isSystem` do payload e só o PhysicalStockSync grava com `{ isSystem: true }`). Sem os dois, é entrada manual.
    const isAccountingPayableRow =
      ctx.isSystem === true && String(ctx.after?.detailKey || '').startsWith('ACCOUNTING_PAYABLE:');

    // INV F-41.1: compra entra pelo Contas a Pagar (título de estoque: custo médio + D Estoques / C Fornecedores), nunca
    // pela movimentação manual — que subiria o estoque sem título, lançamento nem custo médio (venda seguinte sem CMV).
    if (type === 'In' && !isAccountingPayableRow && String(ctx.after?.reason || '') === 'Purchase') {
      throw new ValidationError('Entrada por compra é registrada pelo Contas a Pagar (título de estoque), não pela movimentação manual.');
    }

    // INV F-41.1: compra entra pelo Contas a Pagar (título de estoque: custo médio + D Estoques / C Fornecedores), nunca
    // pela movimentação manual — que subiria o estoque sem título, lançamento nem custo médio (venda seguinte sem CMV).
    if (type === 'In' && !isAccountingPayableRow && String(ctx.after?.reason || '') === 'Purchase') {
      throw new ValidationError('Entrada por compra é registrada pelo Contas a Pagar (título de estoque), não pela movimentação manual.');
    }

    // Regras financeiras para entradas manuais: exigir dados essenciais quando motivo for compra.
    // A validação manual de supplierId/cost não se aplica à linha do Payable; o delta abaixo SIM.
    if (type === 'In' && !isAccountingPayableRow) {
      const reason = String(ctx.after?.reason || '');
      const cost = ctx.after?.cost;
      if (reason === 'Purchase') {
        const supplierId = String(ctx.after?.supplierId || '');
        if (!supplierId) {
          throw new ValidationError('supplierId é obrigatório para entradas com motivo Compra.');
        }
        const n = Number(cost);
        if (!(isFinite(n) && n > 0)) {
          throw new ValidationError('cost (valor total) deve ser informado e maior que zero para entradas de Compra.');
        }
        const paymentStatus = String(ctx.after?.paymentStatus || '');
        if (!paymentStatus) {
          if (ctx.after) ctx.after['paymentStatus'] = 'Pending';
        }
      } else if (typeof cost !== 'undefined') {
        // Normalize custo não negativo quando fornecido
        const n = Number(cost);
        if (!isFinite(n) || n < 0) if (ctx.after) ctx.after['cost'] = 0;
      }
    }

    // EV-22 (ii): a entrada de produto de venda tem custo e lançamento; só o sistema a grava na movimentação.
    if (type === 'In' && ctx.isSystem !== true && (await isSaleProduct(ctx, productId))) {
      throw new ValidationError('Produto de venda não aceita entrada manual. Use o Estoque inicial ou, na compra, o Contas a Pagar.');
    }
  },
  async beforeUpdate(ctx) {
    if (ctx.isSystem === true) return;
    if (isSystemRow(ctx.before) || isSystemRow(ctx.after)) throw new ValidationError(SYSTEM_ROW_MESSAGE);
    // Vale o produto de antes e o de depois: trocar `productId` não leva um movimento para dentro nem para fora da regra.
    const ids = new Set([ctx.before?.productId, ctx.after?.productId].map((v) => String(v || '')).filter(Boolean));
    for (const productId of ids) {
      if (await isSaleProduct(ctx, productId)) throw new ValidationError(SALE_MOVEMENT_MESSAGE);
    }
  },
  async afterCreate(ctx) {
    const productId = String(ctx.after?.productId || '');
    const unitId = String(ctx.after?.unitId || '');
    const type = String(ctx.after?.type || '');
    const quantity = Number(ctx.after?.quantity || 0);

    // Ensure Product Units table exists and resolve the row for (productId, unitId)
    const { productUnitsTableId, productUnitRow } = await findProductUnit(ctx, productId, unitId);
    if (!productUnitsTableId) throw new ValidationError('Tabela de estoque (Product Units) não encontrada.');
    if (!productUnitRow) throw new ValidationError('Produto/unidade não possui registro de estoque.');

    // Compute new stock and validate non-negative
    const currentStock = Number((productUnitRow?.data as Record<string, unknown>)?.stock ?? 0);
    const newStock = type === 'In' ? currentStock + quantity : currentStock - quantity;
    if (newStock < 0) throw new ValidationError('Operação inválida: estoque insuficiente.');
    assertNotBelowReserved(productUnitRow, currentStock, newStock);

    // Update Product Units stock immediately before creating movement
    await ctx.repository.updateData(String(productUnitRow.id), { ...(productUnitRow?.data as Record<string, unknown> || {}), stock: newStock });
  },
  async afterUpdate(ctx) {
    const after = ctx.after ?? {};
    const before = ctx.before ?? {};
    const productId = String(after?.productId || before?.productId || '');
    const unitId = String(after?.unitId || before?.unitId || '');
    const prevType = String(before?.type || '');
    const nextType = String(after?.type || prevType);
    const prevQty = Number(before?.quantity || 0);
    const nextQty = Number(after?.quantity || prevQty);
    if (!productId || !unitId) return;
    // Trocar produto ou unidade muda de linha de saldo: a antiga volta, a nova recebe.
    const prevProductId = String(before?.productId || productId);
    const prevUnitId = String(before?.unitId || unitId);
    const revert = prevType === 'In' ? -prevQty : (prevType === 'Out' ? +prevQty : 0);
    const apply = nextType === 'In' ? +nextQty : (nextType === 'Out' ? -nextQty : 0);
    if (!(nextType === 'In' || nextType === 'Out')) throw new ValidationError('type inválido para movimentação.');
    if (nextQty <= 0) throw new ValidationError('quantity deve ser maior que zero.');
    // Validações financeiras para atualização: se continuar sendo entrada por Compra, mantenha requisitos
    if (nextType === 'In') {
      const reason = String(after?.reason || before?.reason || '');
      if (reason === 'Purchase') {
        const supplierId = String(after?.supplierId || before?.supplierId || '');
        if (!supplierId) throw new ValidationError('supplierId é obrigatório para entradas com motivo Compra.');
        const n = Number((after?.cost ?? before?.cost));
        if (!(isFinite(n) && n > 0)) throw new ValidationError('cost (valor total) deve ser maior que zero para entradas de Compra.');
      }
    }
    if (prevProductId === productId && prevUnitId === unitId) {
      await adjustStock(ctx, productId, unitId, revert + apply);
    } else {
      await adjustStock(ctx, prevProductId, prevUnitId, revert);
      await adjustStock(ctx, productId, unitId, apply);
    }
  },
  async beforeDelete(ctx) {
    const before = ctx.before ?? {};
    const productId = String(before?.productId || '');
    const unitId = String(before?.unitId || '');
    const type = String(before?.type || '');
    const quantity = Number(before?.quantity || 0);
    // O movimento de venda espelha a baixa que o SalesPlugin fez: apagá-lo devolveria o saldo com a venda de pé.
    const reason = String(before?.reason || '');
    if (before?.sourceId && (reason === 'SALE' || reason === 'RETURN')) {
      throw new ValidationError('Movimentação gerada por venda não pode ser apagada: cancele ou devolva a venda.');
    }
    if (ctx.isSystem !== true) {
      if (isSystemRow(before)) throw new ValidationError(SYSTEM_ROW_MESSAGE);
      if (productId && (await isSaleProduct(ctx, productId))) throw new ValidationError(SALE_MOVEMENT_MESSAGE);
    }
    if (!productId || !unitId) return;
    await adjustStock(ctx, productId, unitId, type === 'In' ? -quantity : (type === 'Out' ? +quantity : 0));
  },
};

const SYSTEM_ROW_MESSAGE =
  'Esta movimentação foi gerada pelo Contas a Pagar ou pelo Estoque inicial e não pode ser alterada nem apagada: faça o estorno na origem.';
const RESERVED_KEY_MESSAGE =
  'O detailKey começado por ACCOUNTING_ é reservado às movimentações geradas pelo Contas a Pagar e pelo Estoque inicial.';
const SALE_MOVEMENT_MESSAGE =
  'Movimentação de produto de venda não pode ser editada nem apagada. Para dar entrada, use o Estoque inicial ou, na compra, o Contas a Pagar.';

/** EV-22 (i): linha do Contas a Pagar ou do ajuste de estoque. */
function isSystemRow(row: Record<string, unknown> | null | undefined): boolean {
  return String(row?.detailKey || '').startsWith('ACCOUNTING_');
}

/**
 * Venda é tudo que não é `Internal Use`, inclusive o produto sem `usageType` gravado. A leitura usa o repositório do
 * contexto (a transação, quando há uma). A escrita `isSystem` não chega aqui: o lote do ajuste não lê produto por linha.
 */
async function isSaleProduct(ctx: RuleContext, productId: string): Promise<boolean> {
  const product = await ctx.repository.findDataById(productId);
  if (!product) throw new ValidationError('Produto não encontrado.');
  return (product.data as Record<string, unknown>)?.usageType !== 'Internal Use';
}

/** Soma `delta` ao saldo de (produto, unidade), recusando saldo negativo ou abaixo do reservado. */
async function adjustStock(ctx: RuleContext, productId: string, unitId: string, delta: number): Promise<void> {
  const { productUnitRow } = await findProductUnit(ctx, productId, unitId);
  if (!productUnitRow) throw new ValidationError('Produto/unidade não possui registro de estoque.');
  const currentStock = Number((productUnitRow.data as Record<string, unknown>)?.stock ?? 0);
  const newStock = currentStock + delta;
  if (newStock < 0) throw new ValidationError('Operação inválida: estoque insuficiente.');
  assertNotBelowReserved(productUnitRow, currentStock, newStock);
  await ctx.repository.updateData(String(productUnitRow.id), { ...((productUnitRow.data as Record<string, unknown>) || {}), stock: newStock });
}

/**
 * INV F-26.1 (Q-02, dono 10/11): `reserved <= stock` vale sempre — uma movimentação que baixa o estoque não o deixa
 * abaixo do que as vendas em aberto reservaram.
 */
function assertNotBelowReserved(productUnitRow: IDynamicTableData, currentStock: number, newStock: number): void {
  const reserved = Number((productUnitRow.data as Record<string, unknown>)?.reserved ?? 0) || 0;
  if (newStock < currentStock && newStock < reserved) {
    throw new ValidationError(`Operação inválida: o estoque ficaria em ${newStock}, abaixo do reservado por vendas em aberto (${reserved}).`);
  }
}

/**
 * Resolve Product Units table and the specific (productId, unitId) row.
 */
async function findProductUnit(ctx: RuleContext, productId: string, unitId: string): Promise<{ productUnitsTableId: string | null; productUnitRow: IDynamicTableData | null }> {
  const table = await resolveTable(ctx, {
    internalName: SCHEMA_KEYS.PRODUCT_UNITS,
    category: 'inventory',
    schemaMatch: (fields) => {
      const names = new Set(fields.map(f => f.name));
      return names.has('stock') && names.has('productId') && names.has('unitId');
    },
  });
  if (!table) return { productUnitsTableId: null, productUnitRow: null };
  const rows = await ctx.repository.findRowsByFieldValue(table.id, 'productId', String(productId));
  const productUnitRow = rows.find((e: IDynamicTableData) => String((e.data as Record<string, unknown>)?.unitId || '') === String(unitId)) || null;
  return { productUnitsTableId: table.id, productUnitRow };
}


