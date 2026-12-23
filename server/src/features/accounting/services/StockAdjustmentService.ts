import { createHash } from 'crypto';
import { Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, ValidationError } from '../../../lib/errors';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../models/AccountingScope';
import { centsFromDb } from '../models/money';
import type { StockAdjustmentKind, StockAdjustmentStatus } from '../models/StockAdjustment.model';
import type { CreateStockAdjustmentInput, StockAdjustmentResponse } from '../dtos/StockAdjustmentDto';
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

    await this.postingService.assertPeriodOpenFor(scope, input.occurredOn);
    const facts = await this.readOrigin(scope, input);
    this.assertProductUnits(input, facts);

    try {
      return this.toResponse(await this.writeIntent(scope, input, bodyHash, facts));
    } catch (error) {
      // Lost the race for the key: the transaction undid itself and the winner's row is the answer.
      const winner = this.isUniqueViolation(error) ? await this.adjustmentRepo.findByClientKey(scope, input.clientKey) : null;
      if (winner) return this.replay(winner, bodyHash);
      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Pre-checks (reads only)
  // ---------------------------------------------------------------------------

  private async readOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput): Promise<OriginFacts> {
    const [products, physical] = await Promise.all([
      this.origin.findProducts(scope, input.lines.map((l) => l.productRef)),
      this.origin.physicalByProduct(scope),
    ]);
    return { products, physical };
  }

  private assertProductUnits(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    const missing = input.lines.filter((l) => !facts.physical.has(l.productRef)).map((l) => ({ productRef: l.productRef }));
    if (missing.length > 0) {
      throw this.refusal('PRODUCT_UNIT_MISSING', 'Produto sem linha de estoque nesta unidade', missing, facts);
    }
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
    facts: OriginFacts,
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
