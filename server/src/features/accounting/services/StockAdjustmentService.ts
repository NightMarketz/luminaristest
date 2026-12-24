import { createHash } from 'crypto';
import { Prisma } from 'generated/prisma';
import { AppError, ConflictError, ForbiddenError, ValidationError } from '../../../lib/errors';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { centsFromDb } from '../../platform/public/money';
import {
  OPENING_REFUSAL_REASONS,
  type OpeningRefusalReason,
  type StockAdjustmentKind,
  type StockAdjustmentStatus,
} from '../models/StockAdjustment.model';
import type { CreateStockAdjustmentInput, StockAdjustmentResponse } from '../dtos/StockAdjustmentDto';
import type { IInventoryRepository } from '../repositories/IInventoryRepository';
import type { IStockAdjustmentRepository, StockAdjustmentWithLines } from '../repositories/IStockAdjustmentRepository';
import type { IInventoryAdjustmentService } from './IInventoryService';
import type { PostingService } from './PostingService';
import type { OriginProduct, StockOriginReader } from './StockOriginReader';

/** What the pre-checks read from the origin before the transaction. */
interface OriginFacts {
  products: Map<string, OriginProduct>;
  physical: Map<string, number>;
}

/**
 * StockAdjustmentService — stock adjustment document (BE-INCR-ESTOQUE-COM-VALOR; ADR-INCR-INVENTORY-AJUSTE).
 *
 * `create` runs read-only pre-checks and then ONE transaction with the intent (`APPLYING`), its lines and the subledger
 * movement of every line: any refusal undoes all of it. The `(owner, unit, clientKey)` unique index is what stops two
 * simultaneous calls; the read before it only saves the work of a plain repetition.
 */
export class StockAdjustmentService {
  constructor(
    private readonly adjustmentRepo: IStockAdjustmentRepository,
    private readonly inventoryRepo: Pick<IInventoryRepository, 'findProductRefsWithLiveInbound'>,
    private readonly inventoryService: IInventoryAdjustmentService,
    private readonly origin: StockOriginReader,
    private readonly postingService: Pick<PostingService, 'assertPeriodOpenFor'>,
    private readonly policy: IAccountingPolicy,
  ) {}

  /** Applies a stock adjustment. Repeating the call with the same key and body returns the same adjustment. */
  async create(scope: AccountingScope, input: CreateStockAdjustmentInput): Promise<StockAdjustmentResponse> {
    this.assertCanManage(scope);
    const bodyHash = this.hashBody(input);
    const known = await this.adjustmentRepo.findByClientKey(scope, input.clientKey);
    if (known) return this.replay(known, bodyHash);

    try {
      await this.postingService.assertPeriodOpenFor(scope, input.occurredOn);
      await this.assertOrigin(scope, input);
      return this.toResponse(await this.writeIntent(scope, input, bodyHash));
    } catch (error) {
      // Lost the race for the key, at the index or in a rule that already sees the winner's units: the winner's row is the answer.
      const winner = error instanceof AppError || this.isUniqueViolation(error) ? await this.adjustmentRepo.findByClientKey(scope, input.clientKey) : null;
      if (winner) return this.replay(winner, bodyHash);
      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Pre-checks (reads only)
  // ---------------------------------------------------------------------------

  /**
   * The rules on the catalog and the physical stock. Run twice: before the transaction, to refuse early, and inside it, where the
   * answer counts (a sale or a manual movement may land in between).
   */
  private async assertOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput, tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const facts = await this.readOrigin(scope, input, tx);
    this.assertProducts(input, facts);
    if (input.kind === 'OPENING') this.assertNoPhysicalStock(input, facts);
    return facts;
  }

  private async readOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput, tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const [products, physical] = await Promise.all([
      this.origin.findProducts(scope, input.lines.map((l) => l.productRef), tx),
      this.origin.physicalByProduct(scope, tx),
    ]);
    return { products, physical };
  }

  private assertProducts(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    const missing = input.lines.filter((l) => !facts.physical.has(l.productRef)).map((l) => ({ productRef: l.productRef }));
    if (missing.length > 0) {
      throw this.refusal('PRODUCT_UNIT_MISSING', 'Produto sem linha de estoque nesta unidade', missing, facts);
    }
    const notForSale = input.lines.filter((l) => !facts.products.get(l.productRef)?.isForSale).map((l) => ({ productRef: l.productRef }));
    if (notForSale.length > 0) {
      throw this.refusal('NOT_A_SALE_PRODUCT', 'Só produto de venda entra no estoque valorado', notForSale, facts);
    }
  }

  /** The opening load adds to the physical stock: over an existing balance it would count the same units twice. */
  private assertNoPhysicalStock(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    this.refuseOpening(input.lines.filter((l) => facts.physical.get(l.productRef) !== 0).map((l) => l.productRef), 'HAS_PHYSICAL_STOCK', facts);
  }

  private refuseOpening(productRefs: string[], reason: OpeningRefusalReason, facts: OriginFacts): void {
    if (productRefs.length === 0) return;
    throw this.refusal(
      'OPENING_NOT_ALLOWED',
      `Carga inicial recusada, o produto ${OPENING_REFUSAL_REASONS[reason]}`,
      productRefs.map((productRef) => ({ productRef, reason })),
      facts,
    );
  }

  /** 400 with the whole list in `details` and the first names in the message. */
  private refusal(
    errorCode: string,
    message: string,
    offenders: Array<{ productRef: string; reason?: string }>,
    facts: OriginFacts,
  ): ValidationError {
    const products = offenders.map((o) => ({ ...o, name: facts.products.get(o.productRef)?.name ?? o.productRef }));
    const shown = products.slice(0, 5).map((p) => p.name).join(', ');
    const more = products.length > 5 ? ` e mais ${products.length - 5}` : '';
    return new ValidationError(`${message}: ${shown}${more}.`, { products }, errorCode);
  }

  // ---------------------------------------------------------------------------
  // The transaction: intent + lines + subledger
  // ---------------------------------------------------------------------------

  private async writeIntent(
    scope: AccountingScope,
    input: CreateStockAdjustmentInput,
    bodyHash: string,
  ): Promise<StockAdjustmentWithLines> {
    const lines = input.lines.map((l) => ({
      productRef: l.productRef,
      qtyDelta: l.qty,
      valueCents: l.qty * l.unitCostCents,
      unitCostCents: l.unitCostCents,
    }));
    const valueCents = lines.reduce((sum, l) => sum + l.valueCents, 0);
    const occurredAt = new Date(`${input.occurredOn}T00:00:00.000Z`);

    return this.adjustmentRepo.runTransaction(async (tx) => {
      // First statement on purpose: it takes SQLite's write lock, so every read below sees what concurrent calls committed.
      const adjustment = await this.adjustmentRepo.create(
        scope,
        {
          clientKey: input.clientKey,
          bodyHash,
          kind: input.kind,
          status: 'APPLYING',
          occurredOn: input.occurredOn,
          note: input.note ?? null,
          valueCents,
          postCents: valueCents,
          leaseOwner: null,
          leaseUntil: null,
          lines,
        },
        tx,
      );
      const facts = await this.assertOrigin(scope, input, tx);
      if (input.kind === 'OPENING') {
        const live = await this.inventoryRepo.findProductRefsWithLiveInbound(scope, lines.map((l) => l.productRef), tx);
        this.refuseOpening(live, 'HAS_STOCK_MOVEMENT', facts);
      }
      for (const line of lines) {
        await this.inventoryService.applyAdjustmentInTx(scope, tx, {
          productRef: line.productRef,
          qtyDelta: line.qtyDelta,
          valueCents: line.valueCents,
          kind: 'INBOUND',
          sourceId: adjustment.id,
          occurredAt,
          description: facts.products.get(line.productRef)?.name,
        });
      }
      return adjustment;
    });
  }

  // ---------------------------------------------------------------------------
  // Repetition
  // ---------------------------------------------------------------------------

  private replay(adjustment: StockAdjustmentWithLines, bodyHash: string): StockAdjustmentResponse {
    if (adjustment.bodyHash !== bodyHash) {
      throw new ConflictError('Esta chave já foi usada por outro ajuste de estoque nesta unidade.', 'ADJUSTMENT_KEY_REUSED');
    }
    return this.toResponse(adjustment);
  }

  /** The order of the lines does not change the request. */
  private hashBody(input: CreateStockAdjustmentInput): string {
    const lines = input.lines
      .map((l): [string, number, number] => [l.productRef, l.qty, l.unitCostCents])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return createHash('sha256').update(JSON.stringify([input.kind, input.occurredOn, input.note ?? null, lines])).digest('hex');
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private assertCanManage(scope: AccountingScope): void {
    if (!this.policy.canManageInventory(scope)) throw new ForbiddenError('Você não tem permissão para ajustar estoque.');
  }

  private isUniqueViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toResponse(a: StockAdjustmentWithLines): StockAdjustmentResponse {
    return {
      id: a.id,
      kind: a.kind as StockAdjustmentKind,
      status: a.status as StockAdjustmentStatus,
      occurredOn: a.occurredOn,
      valueCents: centsFromDb(a.valueCents),
      coveredCents: centsFromDb(a.coveredCents),
      postCents: centsFromDb(a.postCents),
      entryId: a.entryId,
      reversalEntryId: a.reversalEntryId,
      blockedReason: a.blockedReason,
      lines: a.lines.map((l) => ({ productRef: l.productRef, qtyDelta: l.qtyDelta, valueCents: centsFromDb(l.valueCents) })),
    };
  }
}
