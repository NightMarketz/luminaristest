import type { UserContext } from '../../../types/UserContext';
import type { Prisma } from '@prisma/client';
import { ValidationError } from '../../../lib/errors';
import { systemOwnerContext } from '../../../lib/systemOwnerContext';
import type { StockRowPort, StockRowWriterPort } from '../ports/OriginPorts';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { ADJUSTMENT_PHYSICAL_BATCH, ADJUSTMENT_PHYSICAL_TIMEOUT_MS } from '../models/StockAdjustment.model';
import logger from '../../../lib/logger';
import type { IDynamicTableWriteEffects } from '../../integration/services/IDynamicTableWriteEffects';

/**
 * PhysicalStockSync — BE-INCR-PURCHASE-PHYSICAL-SYNC (LAC-D, F-D2=(b) ratificado).
 *
 * Quando um Payable de INVENTÁRIO é criado, o subrazão valorado sobe via `receiveStock` — mas o
 * estoque FÍSICO (DT `productUnits.stock`, alimentado por linhas em `stockMovements`) não.
 * Este serviço de integração fecha esse elo: cria o movimento físico `In` (o
 * StockMovementsApplyPlugin aplica o delta) e, no cancelamento, o CONTRA-MOVIMENTO `Out`
 * (F-PS1 ratificado: nunca delete — o log físico é história, espelhando o estorno contábil).
 *
 * Fronteira (Contrato §2.1): accounting LÊ/ESCREVE DynamicTable pelo DynamicTableService
 * (escrita `isSystem`, precedente RegisterPaymentService) — nunca o inverso, nunca dentro do motor.
 * Desde KIT-SETOR PR-5 (item 43) entra pelas portas `StockRowPort`/`StockRowWriterPort` do núcleo,
 * montadas em `lib/factory.ts`.
 *
 * Idempotência e discriminação: TUDO pela chave `detailKey` (campo string DECLARADO no módulo;
 * o `sourceId` do preset é RELATION para `sales` e não pode carregar payableId, e um `sourceType`
 * custom NÃO SOBREVIVE ao strip do buildZodSchema do motor — finding do review independente:
 * chave fora do schema é removida antes do plugin). O plugin isenta a validação manual de compra
 * pelo PREFIXO 'ACCOUNTING_PAYABLE:' do detailKey. `unique` de DynamicTable é scan TOCTOU, então
 * o read-first cobre o retry do reconcile.
 * // atalho: corrida residual de dois requests simultâneos pode duplicar o movimento físico —
 * // a passada físico×contábil do job (LAC-E) acusa; chave dura exigiria mover o log p/ Prisma.
 */

/** Prefixo do detailKey — o discriminador que o StockMovementsApplyPlugin reconhece. */
export const PHYSICAL_SYNC_SOURCE_TYPE = 'ACCOUNTING_PAYABLE';

/** Prefixo do detailKey da linha física do ajuste de estoque (ESTOQUE-COM-VALOR EV-8): uma por ajuste × produto. */
export const PHYSICAL_ADJUSTMENT_KEY_PREFIX = 'ACCOUNTING_ADJUST';

const inboundKey = (payableId: string) => `${PHYSICAL_SYNC_SOURCE_TYPE}:${payableId}`;
const reversalKey = (payableId: string) => `${PHYSICAL_SYNC_SOURCE_TYPE}:${payableId}:reversal`;
export const adjustmentInboundKey = (adjustmentId: string, productRef: string) => `${PHYSICAL_ADJUSTMENT_KEY_PREFIX}:${adjustmentId}:${productRef}`;
const adjustmentReversalKey = (adjustmentId: string, productRef: string) => `${adjustmentInboundKey(adjustmentId, productRef)}:R`;

export interface RecordPurchaseInboundParams {
  productRef: string;
  unitId: string;
  qty: number;
  payableId: string;
  occurredAt: Date;
  /** TOTAL da compra em centavos — gravado como `cost` (reais) INFORMATIVO (F-PS2; verdade = razão). */
  totalValueCents: number;
}

export interface ReversePurchaseInboundParams {
  payableId: string;
  reversalDate: Date;
}

export interface RecordAdjustmentInboundsParams {
  adjustmentId: string;
  occurredAt: Date;
  /** `valueCents`: valor TOTAL da linha, gravado como `cost` (reais) INFORMATIVO, como na compra. */
  lines: Array<{ productRef: string; qty: number; valueCents: number }>;
}

export interface RecordAdjustmentReversalsParams {
  adjustmentId: string;
  occurredAt: Date;
  productRefs: string[];
}

/** O que o documento de ajuste usa do físico; à parte, para a ponte da compra continuar estreita. */
export interface IPhysicalStockAdjustmentSync {
  /** `guard` é a 1ª escrita da transação de cada lote: se ele lançar, nem as linhas nem o saldo do lote entram. */
  recordAdjustmentInbounds(
    scope: AccountingScope,
    params: RecordAdjustmentInboundsParams,
    guard: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void>;
  /** Contra-linha `Out` de cada entrada que o ajuste gravou; produto sem linha gravada não tem o que voltar. */
  recordAdjustmentReversals(
    scope: AccountingScope,
    params: RecordAdjustmentReversalsParams,
    guard: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void>;
}

export interface IPhysicalStockSync {
  recordPurchaseInbound(
    scope: AccountingScope,
    params: RecordPurchaseInboundParams,
  ): Promise<'created' | 'already-exists' | 'skipped'>;
  reversePurchaseInbound(
    scope: AccountingScope,
    params: ReversePurchaseInboundParams,
  ): Promise<'reversed' | 'already-reversed' | 'not-found' | 'skipped'>;
}

export class DynamicTablePhysicalStockSync implements IPhysicalStockSync, IPhysicalStockAdjustmentSync {
  constructor(
    private readonly dynamicTableService: StockRowWriterPort,
    private readonly repo: StockRowPort,
    private readonly writeEffects: Pick<IDynamicTableWriteEffects, 'afterDataWrite'>,
  ) {}

  /**
   * Contexto mínimo do DONO para a escrita `isSystem`. Verificado no código (CBM-001):
   * `DynamicTablePolicy.canManageData` consulta apenas `user.userId` × `table.userId`.
   */
  private ownerContext(scope: AccountingScope): UserContext {
    return systemOwnerContext(scope.ownerUserId);
  }

  async recordPurchaseInbound(
    scope: AccountingScope,
    params: RecordPurchaseInboundParams,
  ): Promise<'created' | 'already-exists' | 'skipped'> {
    const movementsTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'stockMovements');
    if (!movementsTable) {
      // Tenant sem módulo de estoque físico instalado — nada a sincronizar (capability desligada).
      logger.warn('PhysicalStockSync: tenant sem tabela stockMovements — inbound físico pulado', {
        payableId: params.payableId,
      });
      return 'skipped';
    }

    // Read-first (idempotência do retry do reconcile).
    const existing = await this.repo.findRowsByFieldValue(
      movementsTable.id,
      'detailKey',
      inboundKey(params.payableId),
    );
    if (existing.length > 0) return 'already-exists';

    await this.ensureProductUnitRow(scope, params.productRef, params.unitId);

    const user = this.ownerContext(scope);
    await this.dynamicTableService.createTableData(
      user,
      movementsTable.id,
      {
        data: {
          productId: params.productRef,
          unitId: params.unitId,
          type: 'In',
          quantity: params.qty,
          date: params.occurredAt.toISOString(),
          reason: 'Purchase',
          // F-PS2: custo TOTAL informativo em reais (a tela de movimentos exibe a coluna);
          // a fonte de verdade do valor segue sendo o razão/subrazão em centavos.
          cost: params.totalValueCents / 100,
          detailKey: inboundKey(params.payableId),
        },
      },
      { isSystem: true },
    );
    this.writeEffects.afterDataWrite(scope.ownerUserId);
    return 'created';
  }

  async reversePurchaseInbound(
    scope: AccountingScope,
    params: ReversePurchaseInboundParams,
  ): Promise<'reversed' | 'already-reversed' | 'not-found' | 'skipped'> {
    const movementsTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'stockMovements');
    if (!movementsTable) return 'skipped';

    const [original] = await this.repo.findRowsByFieldValue(
      movementsTable.id,
      'detailKey',
      inboundKey(params.payableId),
    );
    if (!original) return 'not-found'; // físico nunca foi criado — nada a reverter

    const reversed = await this.repo.findRowsByFieldValue(
      movementsTable.id,
      'detailKey',
      reversalKey(params.payableId),
    );
    if (reversed.length > 0) return 'already-reversed';

    const data = original.data as Record<string, unknown>;
    const user = this.ownerContext(scope);
    // F-PS1: contra-movimento Out (preserva o log físico como história — espelho do estorno
    // contábil, que nunca apaga lançamento). Reason 'Adjustment': 'Return' é semântica de venda.
    await this.dynamicTableService.createTableData(
      user,
      movementsTable.id,
      {
        data: {
          productId: String(data.productId ?? ''),
          unitId: String(data.unitId ?? ''),
          type: 'Out',
          quantity: Number(data.quantity ?? 0),
          date: params.reversalDate.toISOString(),
          reason: 'Adjustment',
          detailKey: reversalKey(params.payableId),
        },
      },
      { isSystem: true },
    );
    this.writeEffects.afterDataWrite(scope.ownerUserId);
    return 'reversed';
  }

  /**
   * Linhas físicas das entradas do ajuste de estoque, em lotes de `ADJUSTMENT_PHYSICAL_BATCH` por transação: com um commit por
   * linha, a carga de 500 leva o dobro do tempo. Lê antes de escrever: a retomada grava só o que falta. Ao contrário da compra,
   * tenant sem a tabela de movimentos é erro: o ajuste não pode terminar sem o físico. A linha e o saldo entram na mesma
   * transação: sem `tx`, o plugin grava o saldo antes da linha, e uma queda entre os dois faria a retomada somar de novo.
   */
  async recordAdjustmentInbounds(
    scope: AccountingScope,
    { adjustmentId, occurredAt, lines }: RecordAdjustmentInboundsParams,
    guard: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    const movementsTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'stockMovements');
    if (!movementsTable) throw new ValidationError('A tabela de movimentos de estoque não está instalada nesta conta.');
    const keyOf = (line: { productRef: string }) => adjustmentInboundKey(adjustmentId, line.productRef);
    const written = await this.adjustmentRowsByKey(movementsTable.id, lines.map(keyOf));
    const missing = lines.filter((line) => !written.has(keyOf(line)));
    await this.ensureProductUnitRows(scope, missing.map((line) => line.productRef));
    const rows = missing.map((line) => ({
      productId: line.productRef,
      unitId: scope.unitId,
      type: 'In',
      quantity: line.qty,
      date: occurredAt.toISOString(),
      reason: 'Adjustment',
      cost: line.valueCents / 100,
      detailKey: keyOf(line),
    }));
    await this.writeAdjustmentRows(scope, movementsTable.id, rows, guard);
  }

  /**
   * Desfaz no físico o que o ajuste gravou, do mesmo jeito (lotes, posse na transação, ler antes de escrever). A quantidade vem da
   * linha gravada, não do documento: é ela que está no saldo. Sem a tabela de movimentos não existe linha para desfazer; o ajuste
   * que parou justamente por falta dela precisa poder terminar a desistência.
   */
  async recordAdjustmentReversals(
    scope: AccountingScope,
    { adjustmentId, occurredAt, productRefs }: RecordAdjustmentReversalsParams,
    guard: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    const movementsTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'stockMovements');
    if (!movementsTable) return;
    const inbounds = await this.adjustmentRowsByKey(movementsTable.id, productRefs.map((ref) => adjustmentInboundKey(adjustmentId, ref)));
    const reversed = await this.adjustmentRowsByKey(movementsTable.id, productRefs.map((ref) => adjustmentReversalKey(adjustmentId, ref)));
    const rows = productRefs.flatMap((productRef) => {
      const inbound = inbounds.get(adjustmentInboundKey(adjustmentId, productRef));
      const detailKey = adjustmentReversalKey(adjustmentId, productRef);
      if (!inbound || reversed.has(detailKey)) return [];
      return [{ productId: productRef, unitId: scope.unitId, type: 'Out', quantity: Number(inbound.quantity ?? 0), date: occurredAt.toISOString(), reason: 'Adjustment', detailKey }];
    });
    await this.writeAdjustmentRows(scope, movementsTable.id, rows, guard);
  }

  private async adjustmentRowsByKey(tableId: string, keys: string[]): Promise<Map<string, Record<string, unknown>>> {
    const rows = (await this.repo.findRowsByFieldValues(tableId, 'detailKey', keys)).map((r) => r.data as Record<string, unknown>);
    return new Map(rows.map((d) => [String(d.detailKey), d]));
  }

  private async writeAdjustmentRows(
    scope: AccountingScope,
    tableId: string,
    rows: Array<Record<string, unknown>>,
    guard: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    for (let i = 0; i < rows.length; i += ADJUSTMENT_PHYSICAL_BATCH) {
      await this.dynamicTableService.runInTransaction(async (tx) => {
        await guard(tx);
        for (const data of rows.slice(i, i + ADJUSTMENT_PHYSICAL_BATCH)) {
          await this.dynamicTableService.createTableData(this.ownerContext(scope), tableId, { data }, { isSystem: true, tx });
        }
      }, { timeout: ADJUSTMENT_PHYSICAL_TIMEOUT_MS });
      this.writeEffects.afterDataWrite(scope.ownerUserId);
    }
  }

  /** `ensureProductUnitRow` para muitos produtos: uma leitura só; quem falta (linha apagada depois da intenção) nasce um a um. */
  private async ensureProductUnitRows(scope: AccountingScope, productRefs: string[]): Promise<void> {
    const puTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'productUnits');
    if (!puTable) return;
    const rows = (await this.repo.findRowsByFieldValues(puTable.id, 'productId', productRefs)).map((r) => r.data as Record<string, unknown>);
    const present = new Set(rows.filter((d) => String(d.unitId ?? '') === scope.unitId).map((d) => d.productId));
    for (const productRef of productRefs) if (!present.has(productRef)) await this.ensureProductUnitRow(scope, productRef, scope.unitId);
  }

  /**
   * Bootstrap da linha `productUnits` (produto nunca movimentado nesta unidade): o
   * StockMovementsApplyPlugin RECUSA movimento sem a linha de estoque — verificado no código
   * (insumo ausente 1 do BRIEF, resolvido aqui: não há auto-provisão no caminho do create).
   */
  private async ensureProductUnitRow(
    scope: AccountingScope,
    productRef: string,
    unitId: string,
  ): Promise<void> {
    const puTable = await this.repo.findTableByInternalName(scope.ownerUserId, 'productUnits');
    if (!puTable) return; // sem tabela o plugin acusa — deixe o erro nomeado dele subir no create
    const rows = await this.repo.findRowsByFieldValue(puTable.id, 'productId', productRef);
    const exists = rows.some(
      (r) => String((r.data as Record<string, unknown>)?.unitId ?? '') === unitId,
    );
    if (exists) return;
    await this.dynamicTableService.createTableData(
      this.ownerContext(scope),
      puTable.id,
      { data: { productId: productRef, unitId, stock: 0 } },
      { isSystem: true },
    );
    this.writeEffects.afterDataWrite(scope.ownerUserId);
  }
}
