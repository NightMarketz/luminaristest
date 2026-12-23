import { createHash } from 'node:crypto';
import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { AppError, ConflictError, NotFoundError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import type { IDynamicTableData } from '../../dynamicTables/public/dynamicTable.types';
import { maybeSyncSaleFinalized, maybeSyncSalePackageSold } from '../../accounting/public/saleSyncBridges';
import { maybeSyncSaleSettled } from '../../accounting/public/saleSettlementBridge';
import type { CreateSaleInput } from '../dtos/CreateSaleDto';

/** A fatia de `IDynamicTableWriteEffects` que este serviço usa (a feature `integration` não tem `public/`). */
type AfterDataWrite = { afterDataWrite(ownerUserId: string): void };

/** Id no formato dos ids do banco (`c` + 24 em base 36, ~124 bits), sempre o mesmo para as mesmas partes. */
function derivedId(...parts: string[]): string {
  const hash = createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  return 'c' + BigInt('0x' + hash).toString(36).padStart(50, '0').slice(-24);
}

/**
 * Prazo da transação da venda (L-20261223-070117-ea64, L-20261223-165122-1104). O padrão de 5 s não cobre o teto de 100
 * itens com a máquina carregada (medido: até 16 s só a transação). O SQLite tem um escritor só: enquanto a venda grava,
 * as outras gravações esperam a trava por cerca de 5 s e depois desistem; outra venda recebe o mesmo erro claro abaixo.
 */
export const SALE_TRANSACTION_TIMEOUT_MS = 30_000;

/** O banco não concluiu a tempo: prazo da transação, da fila de conexões ou da espera pela trava. */
const DATABASE_TOO_SLOW = new Set(['P1008', 'P2024', 'P2028', 'P2034']);

type RunSaleTransaction = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;

const attemptQueue = new Map<string, Promise<unknown>>();

/**
 * Pedidos simultâneos com o mesmo código entram um de cada vez. Quem garante uma venda só é a chave primária; a fila evita
 * que as repetições disputem a trava do SQLite, espera que em servidor de poucos núcleos segura quem está gravando até o
 * limite da transação e devolve erro. Vale no processo, como a fila por tabela do `DynamicTableService`.
 */
function oneAtATime<T>(saleId: string, fn: () => Promise<T>): Promise<T> {
  const run = (attemptQueue.get(saleId) ?? Promise.resolve()).then(fn);
  // A recusa chega ao chamador por `run`; aqui ela só não pode parar quem vem atrás.
  const settled = run.then(() => undefined, () => undefined).then(() => {
    if (attemptQueue.get(saleId) === settled) attemptQueue.delete(saleId);
  });
  attemptQueue.set(saleId, settled);
  return run;
}

/**
 * SaleCreationService — venda + itens (+ finalização) numa única transação (L-20261222-123136-84e1): ou grava tudo, ou
 * nada, inclusive a reserva de estoque. Sem Repository/Policy próprios, como `RegisterPaymentService`: toda escrita passa
 * pelo `DynamicTableService` (policy, schema e plugins do usuário comum, sem `isSystem`).
 *
 * `serviceInTx` devolve o motor inteiro ligado à tx: o `updateTableData` lê a tabela e a linha pelo repositório do
 * serviço, e a venda recém-criada só existe dentro da transação.
 *
 * Repetição (L-20261223-045508-bf35): o id da venda deriva da tabela + `attemptKey`, então a CHAVE PRIMÁRIA garante uma
 * venda por código, inclusive com pedidos simultâneos. A tabela é de um dono só: o mesmo código em outra conta dá outro
 * id. O id do 1º item deriva da venda + conteúdo do pedido: reenvio que não o encontra trouxe conteúdo diferente.
 *
 * Os efeitos pós-commit são os mesmos de `dynamicTablesController` (criar o cabeçalho e, depois, finalizar), na mesma
 * ordem; criar item não dispara ponte (todas filtram pela tabela `sales`).
 */
export class SaleCreationService {
  constructor(
    private readonly dynamicTableService: DynamicTableService,
    private readonly serviceInTx: (tx: Prisma.TransactionClient) => DynamicTableService,
    private readonly writeEffects: AfterDataWrite,
    private readonly runSaleTransaction: RunSaleTransaction,
  ) {}

  async createSale(user: UserContext, input: CreateSaleInput) {
    // Tabela de outro dono ou trocada no corpo é tratada como inexistente (mesma régua do RegisterPaymentService).
    const tables = await this.dynamicTableService.getTablesForUser(user.userId);
    const sales = tables.find((t) => t.internalName === 'sales');
    const saleItems = tables.find((t) => t.internalName === 'saleItems');
    if (!sales || !saleItems || sales.id !== input.salesTableId || saleItems.id !== input.saleItemsTableId) {
      throw new NotFoundError('Tabela de vendas não encontrada.');
    }

    const saleId = derivedId(sales.id, input.attemptKey);
    return oneAtATime(saleId, () => this.record(user, input, sales, saleItems, saleId));
  }

  private async record(user: UserContext, input: CreateSaleInput, sales: { id: string }, saleItems: { id: string }, saleId: string) {
    const firstItemId = derivedId(saleId, JSON.stringify([input.sale, input.items, input.finalize]));

    let draft: IDynamicTableData;
    try {
      draft = await this.runSaleTransaction(async (tx) => {
        const engine = this.serviceInTx(tx);
        // INV F-40.2 (Q-11): a venda nasce rascunho; finaliza por atualização, depois dos itens.
        const sale = await engine.createTableData(user, sales.id, { data: { ...input.sale, status: 'Draft' } }, { tx, id: saleId });
        // Em série: cada item lê os anteriores (mistura de tipos, reserva de estoque).
        for (const [index, item] of input.items.entries()) {
          await engine.createTableData(user, saleItems.id, { data: { ...item, saleId: sale.id } }, { tx, id: index === 0 ? firstItemId : undefined });
        }
        if (input.finalize) {
          await engine.updateTableData(user, sale.id, { data: { status: 'Finalized' } }, { tx });
        }
        return sale;
      });
    } catch (error) {
      // Código repetido: falha na chave primária, na trava do banco (pedido simultâneo) ou antes, numa validação (ex.: o
      // estoque que a própria venda baixou). Em todos os casos nada deste pedido ficou; se a venda existe, é a resposta.
      const recorded = await this.findRecorded(user, sales.id, saleItems.id, saleId, firstItemId);
      if (recorded) return recorded;
      if (DATABASE_TOO_SLOW.has((error as { code?: string })?.code ?? '')) {
        logger.warn('Venda não gravada: o banco não concluiu a tempo', { error });
        throw new AppError('A venda não foi gravada: o sistema demorou demais para concluir. Espere um instante e grave de novo, sem medo de duplicar.', 503, 'SALE_TIMEOUT');
      }
      throw error;
    }

    this.writeEffects.afterDataWrite(user.userId);

    // POST-COMMIT, não-fatal e idempotente (§2.1: integração acima do motor). Primeiro o que a criação dispara…
    await maybeSyncSaleFinalized(user, sales.id, draft);
    await maybeSyncSalePackageSold(user, sales.id, draft);
    await maybeSyncSaleSettled(user, sales.id, draft);

    // …e, finalizada, o que a atualização dispara — sobre a linha como gravada DEPOIS do afterUpdate (INV F-40.1).
    const [persisted] = await this.dynamicTableService.getTableDataByIds(user, sales.id, [draft.id]);
    const row = persisted ?? draft;
    if (input.finalize) {
      await maybeSyncSaleFinalized(user, sales.id, row);
      await maybeSyncSalePackageSold(user, sales.id, row);
    }
    return row;
  }

  /** A venda já gravada por este código, sem repetir efeito nenhum; `null` se o código ainda não gravou nada. */
  private async findRecorded(user: UserContext, salesTableId: string, saleItemsTableId: string, saleId: string, firstItemId: string) {
    const [sale] = await this.dynamicTableService.getTableDataByIdsWithDeleted(user, salesTableId, [saleId]);
    if (!sale) return null;
    // Antes do conteúdo: a venda excluída não aparece na lista que a mensagem abaixo manda conferir.
    if (sale.deletedAt) {
      throw new ConflictError('Esta venda já foi gravada e depois excluída. Feche e abra "Nova venda" para criar outra.', 'SALE_ATTEMPT_DELETED');
    }
    const [firstItem] = await this.dynamicTableService.getTableDataByIdsWithDeleted(user, saleItemsTableId, [firstItemId]);
    if (!firstItem) {
      throw new ConflictError(
        (sale.data as Record<string, unknown>).status === 'Draft'
          ? 'Esta venda já foi gravada como rascunho, com os dados da primeira tentativa. Confira e finalize pela lista de vendas, sem criar outra.'
          : 'Esta venda já foi gravada com os dados da primeira tentativa. Confira na lista de vendas antes de criar outra.',
        'SALE_ATTEMPT_MISMATCH',
      );
    }
    return sale;
  }
}
