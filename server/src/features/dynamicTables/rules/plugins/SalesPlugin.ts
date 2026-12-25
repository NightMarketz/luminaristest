/**
 * SalesPlugin
 *
 * Thin orchestrator for the Sales subsystem. Wires the lifecycle hooks to the focused
 * modules under ./sales/. Validation that can be expressed declaratively (field formats,
 * ranges, immutability, status transitions) lives in the schema, not here — this plugin
 * only coordinates side-effects and cross-table business rules that cannot.
 *
 * Modules:
 * - sales/saleItems     — item validation (XOR, no-mix), loading, parent-finalized guard
 * - sales/stockSync     — reservations, stock deltas and inventory movements
 * - sales/appointmentSync — appointment coherence / auto-create / cancellation
 * - sales/commissions   — commission materialization and reversal
 * - sales/customerMetrics — customer revenue aggregates and new/loyal flags
 */
import type { RulePlugin } from '../RuleTypes';
import { ValidationError } from '../../../../lib/errors';
import { saleTotalsCents } from '../../../../lib/saleLine';
import { tableMatches } from '../shared/tableFinder';
import { SALE_KEYS } from './sales/shared';
import {
  loadSaleItems,
  assertProductSellable,
  validateSaleItemXor,
  validateNoMixedItemTypesOnInsert,
  assertParentSaleNotFinalized,
  deleteSaleIfFirstItem,
} from './sales/saleItems';
import { assertProductNotExpired } from './sales/expiryGuard';
import {
  hasInventorySystem,
  readProductUnit,
  ensureReservationAvailability,
  resolveProductUnitId,
  missingStockError,
  ensureSufficientStock,
  adjustReservationForItemChange,
  moveSaleReservations,
  NO_STOCK_ROW_MESSAGE,
  processSaleStockUpdate,
  createMovementsForItems,
} from './sales/stockSync';
import { findSaleById, CLOSED_SALE_STATUSES } from './sales/shared';
import { assertCostSnapshotNotYetRecorded, assertSaleDiscountItemization, isCostSnapshotOnlyWrite } from './sales/discountGuard';
import { applyCustomerRevenueSideEffects } from './sales/customerMetrics';
import { materializeCommissions, cancelCommissionsForSale } from './sales/commissions';
import {
  assertServiceAppointmentsReady,
  validateServiceAppointmentCoherence,
  cancelLinkedAppointmentsIfScheduled,
  autoCreateAppointmentForServiceItem,
} from './sales/appointmentSync';

import type { RuleContext } from '../RuleTypes';

// Sale-subsystem table keys used by hook branch detection.
const SCHEMA_KEYS = SALE_KEYS;

/** True when the current table is the Sale Items table (intra-plugin branch). */
const isSaleItemsTable = (ctx: RuleContext) =>
  tableMatches(ctx.table, { internalNames: [SCHEMA_KEYS.ITEMS], names: ['Sale Items', 'Itens da Venda'] });

/** True when the current table is the Sale header table (intra-plugin branch). */
const isSaleHeaderTable = (ctx: RuleContext) =>
  tableMatches(ctx.table, { internalNames: [SCHEMA_KEYS.SALES], names: ['Sales', 'sales', 'Vendas'] });

/**
 * Venda que já estava num destes status mantém o total gravado: é o valor que foi ao razão. Recalcular mudaria 1 centavo
 * em venda antiga com fração de centavo, sem ajuste contábil (CENTAVOS-EXATOS PR-4; dono, 2026-12-17).
 */
const TOTAL_CONGELADO = CLOSED_SALE_STATUSES;

export const SalesPlugin: RulePlugin = {
  name: 'SalesPlugin',
  supports(ctx) {
    return tableMatches(ctx.table, {
      categories: ['sales', 'finance'],
      internalNames: [SCHEMA_KEYS.SALES, SCHEMA_KEYS.ITEMS],
      names: ['Sales', 'sales', 'Sale Items', 'Vendas', 'Itens da Venda'],
    });
  },
  async beforeUpdate(ctx) {
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      // EFICIENCIA-FISCAL PR-1 item 6: o SaleFiscalGuardService grava `custoSnapshotCents` (isSystem) depois do finalize —
      // a única escrita em item de venda finalizada, e só dessa coluna.
      if (ctx.isSystem && isCostSnapshotOnlyWrite(ctx.before, ctx.after)) {
        assertCostSnapshotNotYetRecorded(ctx.before);
        return;
      }
      await assertParentSaleNotFinalized(ctx);
      await validateSaleItemXor(ctx, ctx.after ?? {});
      const productChanged = ctx.after?.productId !== ctx.before?.productId;
      if (productChanged) await assertProductSellable(ctx, ctx.after ?? {});
      if (ctx.after?.productId && (productChanged || Number(ctx.after.quantity || 0) > Number(ctx.before?.quantity || 0))) {
        const parent = await findSaleById(ctx, String(ctx.after.saleId || ctx.before?.saleId || ''));
        await assertProductNotExpired(ctx, ctx.after.productId, (parent?.data as Record<string, unknown> | undefined)?.unitId);
      }
      // Validação adicional para itens de serviço em edição: coerência do agendamento com serviço/responsável/unidade
      const after = ctx.after ?? {};
      const isService = !!after?.serviceId || (after?.type && String(after.type) === 'Service');
      if (isService) {
        const saleId = String(after?.saleId || ctx.before?.saleId || '');
        const sale = await findSaleById(ctx, saleId);
        const saleUnitId = String((sale?.data as Record<string, unknown>)?.unitId || '');
        await validateServiceAppointmentCoherence(ctx, after, saleUnitId);
      }
      return;
    }
    const prevStatus = String(ctx.before?.status || 'Draft');
    let nextStatus = String(ctx.after?.status || prevStatus);
    const prevPayment = String(ctx.before?.paymentStatus || 'Pending');
    const nextPayment = String(ctx.after?.paymentStatus || prevPayment);

    // Detect deltas
    let statusChanging = prevStatus !== nextStatus;
    const paymentChanging = prevPayment !== nextPayment;

    // If payment is moving to Paid, force status to Finalized first, avoiding false-positive blocks
    if (paymentChanging && nextPayment === 'Paid' && nextStatus !== 'Finalized') {
      if (ctx.after) ctx.after['status'] = 'Finalized';
      nextStatus = 'Finalized';
      statusChanging = prevStatus !== nextStatus;
    }

    // Block status changes when paid, except to keep or become Finalized, and the return of a paid Finalized sale:
    // the value stays as customer credit in 1.1.2 until the refund (dono, 17/12/2026; D2-Q5/D2-Q5a). Cancel stays blocked.
    // Package sales, package-balance payments and card money not yet received stay blocked in SalesCancellationService
    // (accounting/public/saleReturnGuard: the plugin cannot read items or the ledger, §2.1).
    const paidReturn = prevStatus === 'Finalized' && prevPayment === 'Paid' && nextStatus === 'Returned';
    if (statusChanging && (prevPayment === 'Paid' || nextPayment === 'Paid') && nextStatus !== 'Finalized' && !paidReturn) {
      throw new ValidationError('Venda paga não permite alteração de status (exceto finalizar).');
    }

    // Restringe transições a partir de Finalized
    if (statusChanging && prevStatus === 'Finalized' && nextStatus !== 'Finalized' && !(nextStatus === 'Cancelled' || nextStatus === 'Returned')) {
      throw new ValidationError('Transição inválida: vendas finalizadas só podem ir para Cancelled ou Returned.');
    }

    // Devolver exige entrega: um rascunho não se devolve, se cancela.
    if (statusChanging && nextStatus === 'Returned' && prevStatus !== 'Finalized') {
      throw new ValidationError(`Apenas uma venda Finalizada pode ser devolvida (estado atual: ${prevStatus}).`);
    }

    // Bloqueia cancelamento quando já está pago (ou sendo marcado como pago nesta mudança)
    if (statusChanging && (prevPayment === 'Paid' || nextPayment === 'Paid') && nextStatus === 'Cancelled') {
      throw new ValidationError('Não é possível cancelar uma venda já paga.');
    }

    // Se marcar como pago e ainda não finalizada, finalize automaticamente
    if (paymentChanging && nextPayment === 'Paid' && nextStatus !== 'Finalized') {
      if (ctx.after) ctx.after['status'] = 'Finalized';
    }

    // Trocar a unidade do rascunho com serviço agendado: a mesma recusa da inclusão do item. Cancelar não é travado.
    const newUnitId = String(ctx.after?.unitId || '');
    const unitChanging = !!newUnitId && newUnitId !== String(ctx.before?.unitId || '');
    if (unitChanging && !CLOSED_SALE_STATUSES.has(prevStatus) && nextStatus !== 'Cancelled' && nextStatus !== 'Returned') {
      const { items } = await loadSaleItems(ctx);
      for (const { data } of items) {
        const isService = data?.type ? String(data.type) === 'Service' : !!data?.serviceId;
        if (isService && data.appointmentId) await validateServiceAppointmentCoherence(ctx, data, newUnitId);
      }
    }

    // Recalculate dueDate when paymentTermDays or date changes
    const afterBeforeUpdate = ctx.after ?? {};
    const before = ctx.before ?? {};
    const newTermDays = Number(afterBeforeUpdate?.paymentTermDays ?? before?.paymentTermDays ?? 0);
    const newDate = afterBeforeUpdate?.date || before?.date;
    const termChanged = afterBeforeUpdate?.paymentTermDays !== undefined && afterBeforeUpdate?.paymentTermDays !== before?.paymentTermDays;
    const dateChanged = afterBeforeUpdate?.date !== undefined && afterBeforeUpdate?.date !== before?.date;
    if ((termChanged || dateChanged) && newTermDays > 0 && newDate) {
      const baseDate = new Date(String(newDate));
      baseDate.setDate(baseDate.getDate() + newTermDays);
      if (ctx.after) ctx.after['dueDate'] = baseDate.toISOString().split('T')[0];
    }

    if (String(ctx.after?.status || nextStatus) === 'Finalized' && (statusChanging || (paymentChanging && nextPayment === 'Paid'))) {
      // Must have items and totals consistent
      const { items } = await loadSaleItems(ctx);
      if (items.length === 0) {
        throw new ValidationError('Não é possível finalizar uma venda sem itens.');
      }
      // Validate discount <= subtotal
      const currentData = ctx.after ?? ctx.before ?? {};
      // Toda linha conta a quantidade (VP-1 pacote; VP-1b serviço, D-2026-11-04-VENDA-QUANTIDADE-SERVICO-E-PV-A).
      const { subtotalCents, discountCents } = saleTotalsCents(items.map((it) => it.data), currentData?.discountAmount);
      if (discountCents > subtotalCents) {
        throw new ValidationError('Desconto não pode ser maior que o subtotal.');
      }
      // EFICIENCIA-FISCAL PR-1 item 2: desconto itemizado, tipo do desconto e preço = catálogo (I-1, I-4).
      assertSaleDiscountItemization(currentData, items);
      // Customer requirement
      const simple = Boolean(ctx.after?.simpleCustomer || ctx.before?.simpleCustomer);
      const simpleName = String(ctx.after?.simpleCustomerName || ctx.before?.simpleCustomerName || '').trim();
      const custId = String(ctx.after?.customerId || ctx.before?.customerId || '').trim();
      if (!simple && !custId) {
        throw new ValidationError('Informe um cliente (relacional) ou habilite "cliente simples" com um nome.');
      }
      if (simple && !simpleName) {
        throw new ValidationError('Nome do "cliente simples" é obrigatório quando habilitado.');
      }
      // INV F-14.2: venda só de pacote credita saldo ao cliente — sem `customerId` a ponte lança o passivo e pula o crédito.
      const isPackageOnly = items.every((it) => (it.data?.type ? String(it.data.type) === 'Package' : !!it.data?.packageId));
      if (isPackageOnly && !custId) {
        throw new ValidationError('Venda de pacote exige cliente cadastrado (o saldo do pacote é do cliente).');
      }

      // Serviços precisam ter agendamento pronto antes de finalizar
      await assertServiceAppointmentsReady(ctx, items);

      // Stock checks
      // If inventory system exists, enforce stock presence and sufficiency
      const hasInventory = await hasInventorySystem(ctx);
      for (const it of items) {
        const isProduct = (it.data?.type ? String(it.data.type) === 'Product' : !!it.data?.productId);
        if (!isProduct) continue;
        if (hasInventory) {
          const productId = String(it.data?.productId || '');
          const saleUnit = String(ctx.after?.unitId || ctx.before?.unitId || '');
          // Só na passagem a Finalized: venda já finalizada que recebe o pagamento não é recusada por validade.
          if (prevStatus !== 'Finalized') await assertProductNotExpired(ctx, productId, saleUnit);
          const productUnitId = await resolveProductUnitId(ctx, productId, saleUnit);
          if (!productUnitId) throw await missingStockError(ctx, productId, saleUnit);
          await ensureSufficientStock(ctx, productUnitId, Number(it.data.quantity || 0));
        }
      }
    }
  },
  async beforeCreate(ctx) {
    const isSalesTable = isSaleHeaderTable(ctx);
    if (isSalesTable) {
      const afterCreate = ctx.after ?? {};

      // Validate unitId is required
      const unitId = String(afterCreate?.unitId || '').trim();
      if (!unitId) {
        throw new ValidationError('Unidade de negócio é obrigatória para criar uma venda.');
      }

      // INV F-40.2 (Q-11, dono 10/11): de fora do sistema a venda nasce rascunho; finalizar é por atualização (com as guardas).
      if (!ctx.isSystem && String(afterCreate?.status || '') === 'Finalized') {
        throw new ValidationError('A venda é criada como rascunho; finalize-a depois de incluir os itens.');
      }

      // INV F-40.1 (Q-11, dono 10/11): o total na criação não é o do navegador — grava 0; o afterUpdate recalcula dos itens.
      if (!ctx.isSystem && ctx.after) {
        ctx.after['subtotal'] = 0;
        ctx.after['totalAmount'] = 0;
      }

      // Auto-fill date with today if not provided
      if (!afterCreate?.date) {
        if (ctx.after) ctx.after['date'] = new Date().toISOString().split('T')[0];
      }

      // Calculate dueDate from paymentTermDays if provided
      const paymentTermDays = Number(afterCreate?.paymentTermDays || 0);
      if (paymentTermDays > 0) {
        const baseDate = new Date(String(afterCreate?.date || new Date()));
        baseDate.setDate(baseDate.getDate() + paymentTermDays);
        if (ctx.after) ctx.after['dueDate'] = baseDate.toISOString().split('T')[0];
      }

      return;
    }
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      // EFICIENCIA-FISCAL PR-1 item 1: o custo na venda só o SaleFiscalGuardService grava (I-4b) — a criação não o aceita.
      if (!ctx.isSystem && ctx.after && 'custoSnapshotCents' in ctx.after) delete ctx.after['custoSnapshotCents'];
      await assertParentSaleNotFinalized(ctx);
      await validateSaleItemXor(ctx, ctx.after ?? {});
      // Enforce homogeneous sale: cannot mix product and service items in the same sale
      await validateNoMixedItemTypesOnInsert(ctx, ctx.after ?? {});

      // Validate stock/reservation / appointment BEFORE creating the item.
      // If it fails and the sale has no other items, delete the sale (server-side rollback for first-item failure).
      const afterItem = ctx.after ?? {};
      const isProduct = !!afterItem?.productId || (afterItem?.type && String(afterItem.type) === 'Product');
      const isService = !!afterItem?.serviceId || (afterItem?.type && String(afterItem.type) === 'Service');
      if (isService) {
        const saleId = String(afterItem?.saleId || '');
        const sale = await findSaleById(ctx, saleId);
        const saleUnitId = String((sale?.data as Record<string, unknown>)?.unitId || '');
        const requiresAppointment = Boolean(afterItem?.requiresAppointment);
        let apptId = String(afterItem?.appointmentId || '');

        try {
          // Se o item exigir agendamento e ainda não houver appointmentId, cria automaticamente
          if (requiresAppointment && !apptId) {
            apptId = await autoCreateAppointmentForServiceItem(ctx, afterItem, saleUnitId, sale);
            if (ctx.after) ctx.after['appointmentId'] = apptId;
          }
          // Quando houver appointmentId (manual ou automático), valida coerência com serviço/responsável/unidade
          if (apptId) {
            await validateServiceAppointmentCoherence(ctx, { ...afterItem, appointmentId: apptId }, saleUnitId);
          }
        } catch (err) {
          // Se falhar na primeira criação de item, remove a venda para evitar draft órfão
          await deleteSaleIfFirstItem(ctx, saleId);
          throw err;
        }
        return;
      }
      if (!isProduct) return;

      const saleId = String(afterItem?.saleId || '');
      if (!saleId) return;

      const sale = await findSaleById(ctx, saleId);
      const unitId = String((sale?.data as Record<string, unknown>)?.unitId || '');

      try {
        await assertProductSellable(ctx, afterItem);
        if (!(await hasInventorySystem(ctx))) return;
        await assertProductNotExpired(ctx, afterItem?.productId, unitId);
        const pid = String(afterItem?.productId || '');
        const qty = Number(afterItem?.quantity || 0);
        const { entry } = await readProductUnit(ctx, pid, unitId);
        if (!entry) {
          throw new ValidationError(NO_STOCK_ROW_MESSAGE);
        }
        if (qty > 0) {
          await ensureReservationAvailability(ctx, pid, unitId, qty);
        }
      } catch (err) {
        // If this is the first item being added (no other items yet), delete the just-created sale to avoid orphan draft
        await deleteSaleIfFirstItem(ctx, saleId);
        throw err;
      }
    }
  },
  async afterCreate(ctx) {
    // Reserva estoque ao adicionar item de produto em venda não finalizada
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      await adjustReservationForItemChange(ctx, null, ctx.after ?? null);
    }
  },
  async afterDelete(ctx) {
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      await adjustReservationForItemChange(ctx, ctx.before ?? null, null);
      // Cancel linked appointment if it was still Scheduled
      const before = ctx.before ?? {};
      const isService = !!before?.serviceId || (before?.type && String(before.type) === 'Service');
      if (isService && before?.appointmentId) {
        await cancelLinkedAppointmentsIfScheduled(ctx, [{ id: String(before?.id || ''), data: before }]);
      }
    }
  },
  async beforeDelete(ctx) {
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      await assertParentSaleNotFinalized(ctx);
    }
  },
  async afterUpdate(ctx) {
    const isItemsTable = isSaleItemsTable(ctx);
    if (isItemsTable) {
      await adjustReservationForItemChange(ctx, ctx.before ?? null, ctx.after ?? null);
      return;
    }
    const prevStatus = String(ctx.before?.status || 'Draft');
    const nextStatus = String(ctx.after?.status || prevStatus);

    // Recalcula os totais dos itens atuais, menos quando a venda já tinha saído do rascunho (ver TOTAL_CONGELADO)
    const { items, saleUnitId } = await loadSaleItems(ctx);
    // Merge values without clobbering unrelated data
    const currentData = ctx.after ?? ctx.before ?? {};
    // Centavos inteiros, arredondados por linha e somados (CENTAVOS-EXATOS PR-4, F-CE-3 a); grava reais com 2 casas.
    const { subtotalCents, totalCents } = saleTotalsCents(items.map((it) => it.data), currentData?.discountAmount);
    const totais = TOTAL_CONGELADO.has(prevStatus)
      ? { subtotal: ctx.before?.subtotal, totalAmount: ctx.before?.totalAmount }
      : { subtotal: subtotalCents / 100, totalAmount: totalCents / 100 };
    const merged: Record<string, unknown> = { ...currentData, ...totais };

    // Atualiza métricas agregadas do cliente e flags de receita nova/recorrente na venda
    await applyCustomerRevenueSideEffects(ctx, ctx.before ?? {}, merged, prevStatus, nextStatus);

    await ctx.repository.updateData(String(ctx.after?.id || ctx.before?.id), merged);

    // Trocar a unidade do rascunho leva a reserva dos itens; antes da baixa/soltura abaixo, que já olha a unidade nova.
    const prevUnitId = String(ctx.before?.unitId || '');
    if (!CLOSED_SALE_STATUSES.has(prevStatus) && saleUnitId && saleUnitId !== prevUnitId) {
      await moveSaleReservations(ctx, items, prevUnitId, saleUnitId, nextStatus);
    }

    // Se status não mudou mas pagamento mudou para Paid, já tratamos auto-finalização em beforeUpdate.
    if (prevStatus === nextStatus) {
      return;
    }

    if (nextStatus === 'Finalized') {
      await assertServiceAppointmentsReady(ctx, items);
      // Libera reservas e aplica o estoque em uma única operação atômica
      await processSaleStockUpdate(ctx, items, saleUnitId, prevStatus, nextStatus);
      await createMovementsForItems(ctx, items, saleUnitId, 'Out');
      // Materializa comissões para os itens com responsável e taxa definidos
      await materializeCommissions(ctx, items, prevStatus, nextStatus);
    }
    if (nextStatus === 'Cancelled' || nextStatus === 'Returned') {
      // Libera reservas e retorna o estoque se necessário, de forma atômica
      await processSaleStockUpdate(ctx, items, saleUnitId, prevStatus, nextStatus);
      // Só há o que dar entrada se a mercadoria saiu: rascunho cancelado não gera movimento (L-20261223-040738-89ea).
      if (prevStatus === 'Finalized') await createMovementsForItems(ctx, items, saleUnitId, 'In');
      // Propagar cancelamento para agendamentos ainda Scheduled
      await cancelLinkedAppointmentsIfScheduled(ctx, items);
      // Cancelar comissões pendentes/aprovadas geradas por esta venda
      await cancelCommissionsForSale(ctx, prevStatus, nextStatus);
    }
  },
};
