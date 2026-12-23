import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { NotFoundError } from '../../../lib/errors';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import { maybeSyncSaleFinalized, maybeSyncSalePackageSold } from '../../accounting/public/saleSyncBridges';
import { maybeSyncSaleSettled } from '../../accounting/public/saleSettlementBridge';
import type { CreateSaleInput } from '../dtos/CreateSaleDto';

/** A fatia de `IDynamicTableWriteEffects` que este serviço usa (a feature `integration` não tem `public/`). */
type AfterDataWrite = { afterDataWrite(ownerUserId: string): void };

/**
 * SaleCreationService — venda + itens (+ finalização) numa única transação (L-20261222-123136-84e1): ou grava tudo, ou
 * nada, inclusive a reserva de estoque. Sem Repository/Policy próprios, como `RegisterPaymentService`: toda escrita passa
 * pelo `DynamicTableService` (policy, schema e plugins do usuário comum, sem `isSystem`).
 *
 * `serviceInTx` devolve o motor inteiro ligado à tx: o `updateTableData` lê a tabela e a linha pelo repositório do
 * serviço, e a venda recém-criada só existe dentro da transação.
 *
 * Os efeitos pós-commit são os mesmos de `dynamicTablesController` (criar o cabeçalho e, depois, finalizar), na mesma
 * ordem; criar item não dispara ponte (todas filtram pela tabela `sales`).
 */
export class SaleCreationService {
  constructor(
    private readonly dynamicTableService: DynamicTableService,
    private readonly serviceInTx: (tx: Prisma.TransactionClient) => DynamicTableService,
    private readonly writeEffects: AfterDataWrite,
  ) {}

  async createSale(user: UserContext, input: CreateSaleInput) {
    // Tabela de outro dono ou trocada no corpo é tratada como inexistente (mesma régua do RegisterPaymentService).
    const tables = await this.dynamicTableService.getTablesForUser(user.userId);
    const sales = tables.find((t) => t.internalName === 'sales');
    const saleItems = tables.find((t) => t.internalName === 'saleItems');
    if (!sales || !saleItems || sales.id !== input.salesTableId || saleItems.id !== input.saleItemsTableId) {
      throw new NotFoundError('Tabela de vendas não encontrada.');
    }

    const draft = await this.dynamicTableService.runInTransaction(async (tx) => {
      const engine = this.serviceInTx(tx);
      // INV F-40.2 (Q-11): a venda nasce rascunho; finaliza por atualização, depois dos itens.
      const sale = await engine.createTableData(user, sales.id, { data: { ...input.sale, status: 'Draft' } }, { tx });
      // Em série: cada item lê os anteriores (mistura de tipos, reserva de estoque).
      for (const item of input.items) {
        await engine.createTableData(user, saleItems.id, { data: { ...item, saleId: sale.id } }, { tx });
      }
      if (input.finalize) {
        await engine.updateTableData(user, sale.id, { data: { status: 'Finalized' } }, { tx });
      }
      return sale;
    });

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
}
