import { z } from 'zod';
import { queryBoolean } from './queryPrimitives';

/**
 * BE-INCR-RECONCILE-PENDING (nó C7) — DTOs Zod para a tabela de pendências do reconcile.
 *
 * Autorização: CEDULA-DECISAO-2026-09-03-modulos.md, linha F-W2F-3/F-W2F-5 (RATIFICADO b);
 * forks de implementação (2, 3, 4, 5) e o residual 1-R ratificados por delegação em
 * CEDULA-DECISAO-2026-09-07-forks-sdd.md ("Ratifico as recomendações de todos os forks, segue").
 *
 * `.strict()` em toda entrada (checklist item 8): campo extra no corpo é REJEITADO (400), nunca
 * silenciosamente ignorado (classe `param-aceito-e-ignorado-e-bug`).
 */

/** Razão de pendência — poison (nunca resolve sozinho) vs transitório (resolve com tempo/ação). */
export const ReconcilePendingReasonCode = z.enum([
  'FAILED', // erro isolado não classificado (ex.: sale sem unitId)
  'ACCOUNTING_PERIOD_NOT_OPEN', // transitório — resolve quando o período reabre
  'MAX_CENTS_EXCEEDED', // poison — nunca resolve sem corrigir o dado de origem (Fork 1-R: RATIFICADO incluir)
  // C7r (cédula 2026-09-10 §2 resposta 23 → a): os 2 "blocked" que não tinham código passam a entrar.
  'OPENING_ENTRY_MISSING', // transitório — ordering-gate do settlement: resolve quando a abertura da venda postar
  'MISSING_PAID_WITH_PACKAGE_ID', // poison — consumo de pacote sem paidWithPackageId persistido; nunca inferido
  // BE-INCR-PACOTE-VALIDADE (item 15 + §5.2 item 9.5) — guardas do passe de vencimento, código próprio cada uma.
  // sem mapper para (unidade, evento) — transitório: unidade sem binding Active (ativar + recarga + rescan) ou binding
  // que não cobre o evento (recompilar). F-I5-1 a (nome) + F-I5-3 a (todo miss) — BE-INCR-ONBOARDING-ACTIVATION item 4.
  'NO_MAPPER_FOR_UNIT',
  'PACKAGE_CONSUMPTION_PENDING', // transitório — resolve quando o débito do consumo aplicar
  'PACKAGE_ORIGIN_REVERSED', // poison — resolve só com a correção do E-1
  'PACKAGE_EXPIRY_NFSE_PENDING', // transitório — falta dado para a NFS-e do vencido; o vencimento e o lançamento ficam
  'UNKNOWN_EVENT_KEY', // poison até corrigir quem emite — nenhum kit declara o evento (KIT-SETOR PR-6 item 47); skip-listado por decisão do dono (D-2026-10-14-I4-I5-LACUNAS-EXECUCAO L-2)
  // BE-INCR-CANCELAMENTO-CANCELLING PR-0 (item 0.10; cédula D-2026-11-25-FORKS-DRENAGEM-DA-CAIXA, "BLOCKED persistido com alerta", 9d3e):
  // o BLOCKED determinístico do cancelamento/estorno deixa de ser só log e vira pendência. Poison = não resolve sem ação do operador.
  'PAYMENT_REVERSAL_INVARIANT_VIOLATED', // poison — razão do pagamento já estornado e o saldo do título não comporta o estorno (AP)
  'RECEIPT_REVERSAL_INVARIANT_VIOLATED', // poison — idem para o recebimento (AR, F-AR-1 a)
  'IMPOSTO_JA_RECOLHIDO', // poison — o título de imposto da retenção já tem baixa: estornar o DARF antes
  'JCP_JA_PAGO', // poison — JCP com baixa lançada entre o estorno e a conclusão (PR-1): estornar a baixa e repetir o cancelamento
  'CANCEL_REDRIVE_FAILED', // transitório — estorno/estoque que falhou por causa que pode sumir (estoque, erro isolado); o job de re-drive (PR-2) repete
  'STOCK_NOT_VALUED', // transitório — venda com produto sem valor no estoque contábil; resolve quando o produto for valorado (BE-INCR-ESTOQUE-COM-VALOR EV-3)
  // EV-13: ajuste de estoque parado por uma regra (mês fechado usa o código do razão); a passada do reconcile repete, e a pessoa pode desistir.
  'PHYSICAL_BLOCKED',
  'LEDGER_BLOCKED',
]);
export type ReconcilePendingReasonCodeValue = z.infer<typeof ReconcilePendingReasonCode>;

/** CANCELLING PR-2 (2.3) — os transitórios da lista acima: só eles o job de re-drive tenta de novo; o resto é poison e espera o operador. */
export const RECONCILE_PENDING_TRANSIENT_CODES: readonly ReconcilePendingReasonCodeValue[] = [
  'FAILED',
  'ACCOUNTING_PERIOD_NOT_OPEN',
  'OPENING_ENTRY_MISSING',
  'NO_MAPPER_FOR_UNIT',
  'PACKAGE_CONSUMPTION_PENDING',
  'PACKAGE_EXPIRY_NFSE_PENDING',
  'CANCEL_REDRIVE_FAILED',
];

/**
 * Query da listagem de pendências (GET /api/reconcile-pending, Fork 3-b).
 *
 * `includeResolved` usa `queryBoolean()` (memória `zod-coerce-boolean-inverte-query-string`) —
 * NUNCA `z.coerce.boolean()` cru: em query-string todo valor chega string e
 * `Boolean('false') === true` ligaria o filtro por engano.
 *
 * `cursor` (LACUNA DE SPEC assumida, registrada no relatório): o esboço do BRIEF só fixa a forma
 * (`z.string().optional()`), não a semântica. Assumido keyset por `id` crescente (cuid) — o
 * cursor é o `id` do último item da página anterior; a query seguinte pede `id > cursor`. Baixo
 * custo de estar errado (endpoint sem tela consumidora nesta fatia — Fork 3, tela fora).
 */
export const ListReconcilePendingQueryDto = z
  .object({
    unitId: z.string().min(1),
    reasonCode: ReconcilePendingReasonCode.optional(),
    includeResolved: queryBoolean(),
    cursor: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();
export type ListReconcilePendingQueryInput = z.infer<typeof ListReconcilePendingQueryDto>;

/**
 * Corpo do comando de re-varredura (POST /api/reconcile-pending/rescan, Fork 3-b). Sem
 * parâmetro livre. `ids` vazio/ausente = re-varre todas as pendências não resolvidas do escopo;
 * ids explícitos = subconjunto (checklist item 6).
 */
export const RescanReconcilePendingDto = z
  .object({
    unitId: z.string().min(1),
    ids: z.array(z.string().min(1)).max(500).optional(),
  })
  .strict();
export type RescanReconcilePendingInput = z.infer<typeof RescanReconcilePendingDto>;

/** Forma de saída de UM item pendente — nunca formato livre. */
export const ReconcilePendingItemViewDto = z
  .object({
    id: z.string(),
    sourceType: z.string(),
    sourceId: z.string(),
    reasonCode: ReconcilePendingReasonCode,
    reasonDetail: z.string(),
    firstSeenAt: z.string(), // ISO
    lastSeenAt: z.string(), // ISO
    resolvedAt: z.string().nullable(),
    attempts: z.number().int().nonnegative(),
  })
  .strict();
export type ReconcilePendingItemView = z.infer<typeof ReconcilePendingItemViewDto>;

/** Forma de saída da listagem paginada. */
export const ReconcilePendingListViewDto = z
  .object({
    items: z.array(ReconcilePendingItemViewDto),
    nextCursor: z.string().nullable(),
  })
  .strict();
export type ReconcilePendingListView = z.infer<typeof ReconcilePendingListViewDto>;

/** Forma de saída do comando de re-varredura. */
export const RescanReconcilePendingResultDto = z
  .object({
    attempted: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
    stillPending: z.number().int().nonnegative(),
  })
  .strict();
export type RescanReconcilePendingResult = z.infer<typeof RescanReconcilePendingResultDto>;
