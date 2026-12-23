import { z } from 'zod';

/**
 * Teto de itens por venda: a venda inteira roda numa transação interativa (5 s por padrão do Prisma). Medido em
 * `SaleCreationService.integration.test.ts` (CA-8); subir o teto pede medir de novo.
 */
export const MAX_SALE_ITEMS = 100;

/**
 * CreateSaleDto — a "Nova venda" inteira numa requisição (L-20261222-123136-84e1). Os CAMPOS de `sale` e `items` são
 * validados pelo schema da tabela do tenant dentro do motor (mesma porta da escrita genérica, sem `isSystem`); aqui
 * só o envelope. `status` e `saleId` recebidos são sobrescritos pelo serviço.
 */
export const CreateSaleSchema = z
  .object({
    /** Código da tentativa, gerado pela tela e repetido no reenvio: o mesmo código grava uma venda só. */
    attemptKey: z.string().min(16).max(128),
    salesTableId: z.string().min(1),
    saleItemsTableId: z.string().min(1),
    sale: z.record(z.string(), z.unknown()),
    items: z
      .array(z.record(z.string(), z.unknown()))
      .min(1, 'A venda precisa de ao menos um item.')
      .max(MAX_SALE_ITEMS, `A venda aceita no máximo ${MAX_SALE_ITEMS} itens; divida em mais de uma venda.`),
    finalize: z.boolean(),
  })
  .strict();

export type CreateSaleInput = z.infer<typeof CreateSaleSchema>;
