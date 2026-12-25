import { z } from 'zod';
import { MAX_CENTS } from '../../platform/public/money';
import { isValidDateOnly } from '../../platform/public/dates';

/**
 * PostingDto — double-entry posting engine inputs (Phase 2).
 *
 * Money is INTEGER CENTS (Contract §2.1): debitCents/creditCents are non-negative
 * integers. The balance invariant (Σdébito === Σcrédito) is enforced in the service
 * with EXACT integer equality (no float/epsilon), not here — the DTO only guarantees
 * each line is well-formed (exactly one side positive).
 */

/** @openapi
 * components:
 *   schemas:
 *     PostEntryLine:
 *       type: object
 *       required: [accountCode, debitCents, creditCents]
 *       properties:
 *         accountCode: { type: string, description: "Code of a leaf account (acceptsEntries=true)" }
 *         debitCents:  { type: integer, minimum: 0, maximum: 8796093022207, description: "Integer cents. POLICY ceiling (not a persistence limit — the column is BigInt since BE-INCR-MONEY-BIGINT): above this the API returns 400. Guards against a fat-finger/order-of-magnitude typo, not a storage constraint." }
 *         creditCents: { type: integer, minimum: 0, maximum: 8796093022207, description: "Integer cents. Same POLICY ceiling as debitCents (see above)." }
 *         dimensions:
 *           type: array
 *           description: "Optional dimension VALUE ids tagging this leg (INCR-DIM). At most one value per axis (the axis is derived from the value; a second value of the same axis is rejected). Metadata only — does NOT affect Σdébito=Σcrédito (ACC-024)."
 *           items: { type: string }
 *     PostEntryInput:
 *       type: object
 *       required: [date, description, lines]
 *       properties:
 *         date:        { type: string, description: "Date-only string YYYY-MM-DD (parsed as UTC midnight — no time component)" }
 *         description: { type: string }
 *         sourceType:  { type: string, enum: [manual], default: manual, description: "Só 'manual' pela rota; as demais origens nascem no serviço dono" }
 *         sourceId:    { type: string }
 *         sourceDocument:
 *           type: object
 *           description: "Optional origin descriptor (BE-INCR-8). When present, postEntry records a SourceDocument + JournalEntrySource in the same tx. Absent for manual/reversal. Does NOT affect idempotency (sourceId) — externalRef is the human document reference, separate from the dedup key (D6)."
 *           properties:
 *             externalRef:  { type: string, description: "Human document reference (NF nº X, boleto nº Y) — separate from sourceId/idempotency" }
 *             documentDate: { type: string, description: "Date-only YYYY-MM-DD of the source document, when distinct from the posting date" }
 *             description:  { type: string }
 *             attachmentId: { type: string, description: "DocumentAttachment id of the raw file (INCR-5), when any" }
 *             rawJson:      { type: string, description: "Optional JSON snapshot of the origin" }
 *         extemporaneousReason: { type: string, description: "Razão do registro extemporâneo (ITG 2000, item 36) — exigida quando a data cai num período já fechado e reaberto" }
 *         lines:
 *           type: array
 *           minItems: 2
 *           items: { $ref: '#/components/schemas/PostEntryLine' }
 */
export const PostEntryLineSchema = z
  .object({
    accountCode: z.string().min(1),
    // Cap at MAX_CENTS — a POLICY ceiling since BE-INCR-MONEY-BIGINT (F-W2B-1/F-W2B-2a):
    // Posting.debitCents/creditCents are now `BigInt` (no storage-side width limit left), but the
    // choke-point still rejects anything above this business ceiling as a clear 400 BEFORE
    // PostingService is called — the same protection the import preview got (ACC-INCR6-J-001,
    // now closed). The value stays `number` end to end here (Prisma's generated Create/Update
    // input types accept `number | bigint` for a BigInt column, so no bigint conversion is needed
    // in this DTO — see `models/money.ts` `centsFromDb` for the read-side bigint->number bridge).
    // This bound also stays well under 2^53-1, so the Σdébito===Σcrédito integer sum keeps exact
    // precision (Contract §2.1).
    debitCents: z.number().int().min(0).max(MAX_CENTS, { message: `debitCents excede o limite suportado (máx ${MAX_CENTS}).` }),
    creditCents: z.number().int().min(0).max(MAX_CENTS, { message: `creditCents excede o limite suportado (máx ${MAX_CENTS}).` }),
    // INCR-DIM: optional dimension VALUE ids tagging this leg. Metadata only — never enters the
    // balance sum (ACC-024). The axis is derived from each value in PostingService; at most one value
    // per axis per leg (enforced pre-tx for a clear error + @@unique([postingId,definitionId]) in-tx).
    dimensions: z.array(z.string().min(1)).optional(),
  })
  .superRefine((line, ctx) => {
    // Each leg moves exactly one side: a debit OR a credit, never both, never neither.
    const debited = line.debitCents > 0;
    const credited = line.creditCents > 0;
    if (debited === credited) {
      ctx.addIssue({
        code: 'custom',
        message: 'Cada partida deve ter exatamente um lado positivo (débito OU crédito).',
      });
    }
  });

export const PostEntrySchema = z.object({
  // unitId is the second tenancy axis (Contract §2): the security boundary is userId
  // (from auth), unitId is a user-owned sub-partition supplied by the request.
  unitId: z.string().min(1),
  // Date-only, no time component: fiscalYearOf (models/dates) / extractYearMonth (PostingService) both
  // parse this as UTC midnight — a datetime string would let the local calendar date and
  // the UTC calendar date disagree, reintroducing the fiscal-year boundary bug this format
  // was tightened to close.
  // isValidDateOnly = regex + round-trip: JS Date rolls '2026-02-30' to 03-02, which
  // would silently shift the fiscal date (class-fix, see models/dates.ts).
  date: z.string().refine(isValidDateOnly, 'date deve ser uma data real YYYY-MM-DD'),
  description: z.string().min(1),
  sourceType: z.string().default('manual'),
  sourceId: z.string().optional(),
  // BE-INCR-8: optional origin descriptor. When present, postEntry creates a SourceDocument +
  // JournalEntrySource in the SAME tx (D5). Absent ⇒ no origin (manual/reversal). `.strict()`
  // rejects unknown descriptor keys so a typo'd field fails loud instead of being silently
  // dropped. externalRef is the human document reference, kept SEPARATE from sourceId (the
  // idempotency key) — this is the whole point of the seam (D6). documentDate is date-only.
  sourceDocument: z
    .object({
      externalRef: z.string().min(1).optional(),
      documentDate: z.string().refine(isValidDateOnly, 'documentDate deve ser uma data real YYYY-MM-DD').optional(),
      description: z.string().min(1).optional(),
      attachmentId: z.string().min(1).optional(),
      rawJson: z.string().optional(),
    })
    .strict()
    .optional(),
  // ITG 2000 (R1) item 36: razão do registro extemporâneo — o PostingService a exige quando a data cai num período
  // já fechado e reaberto.
  extemporaneousReason: z.string().trim().min(1).optional(),
  lines: z.array(PostEntryLineSchema).min(2),
});

/**
 * Lacuna 9882: corpo da rota POST /accounting/entries. `sourceType` aqui só aceita 'manual' (o default): com valor livre o
 * cliente postava 'ar.*'/'ap.*', que nenhum título possui e a rota de estorno recusa, ou forjava 'closing', que sai do DRE.
 * As demais origens nascem no serviço dono, que chama o PostingService direto com `PostEntryInput`.
 */
export const PostManualEntrySchema = PostEntrySchema.extend({
  sourceType: z.literal('manual', "sourceType aceita só 'manual' nesta rota").default('manual'),
});

/** @openapi
 * components:
 *   schemas:
 *     ReverseEntryInput:
 *       type: object
 *       required: [lancamentoId, reversalPostingDate, reason]
 *       properties:
 *         lancamentoId:        { type: string }
 *         reversalPostingDate: { type: string, description: "Date-only string YYYY-MM-DD for the reversal entry (and period gate)" }
 *         reason:              { type: string, description: "Motivo da retificação (ITG 2000, item 32) — obrigatório" }
 *         extemporaneousReason: { type: string, description: "Razão do registro extemporâneo (ITG 2000, item 36) — exigida quando a data do estorno cai num período já fechado e reaberto" }
 */
export const ReverseEntrySchema = z.object({
  unitId: z.string().min(1),
  lancamentoId: z.string().min(1),
  reversalPostingDate: z.string().refine(isValidDateOnly, 'reversalPostingDate deve ser uma data real YYYY-MM-DD'),
  // ITG 2000 (R1) item 32: o histórico do estorno precisa o motivo da retificação.
  reason: z.string().trim().min(1, 'Informe o motivo do estorno'),
  // ITG 2000 (R1) item 36: razão do registro extemporâneo quando a data do estorno cai num período fechado e reaberto.
  extemporaneousReason: z.string().trim().min(1).optional(),
});

/** @openapi
 * components:
 *   schemas:
 *     ReportQueryInput:
 *       type: object
 *       required: [unitId]
 *       properties:
 *         unitId: { type: string }
 *         from:   { type: string, description: "ISO date string — inclusive lower bound" }
 *         to:     { type: string, description: "ISO date string — inclusive upper bound" }
 */
export const ReportQuerySchema = z.object({
  unitId: z.string().min(1),
  from: z.string().optional(),
  to: z.string().optional(),
});

/**
 * Query de `GET /ledger` — o escopo do relatório MAIS `accountCode`, que é OBRIGATÓRIO.
 *
 * `accountCode` já era exigido pela rota e publicado como `required: true` no contrato, mas
 * era lido direto de `req.query` DEPOIS do parse, fora do DTO, validado por um `if` solto:
 * a fronteira declarava um contrato e a rota exigia outro. Declarado aqui, o parâmetro
 * obrigatório passa a fazer parte do DTO que o `dtoShapeSnapshot` versiona.
 */
export const LedgerQuerySchema = ReportQuerySchema.extend({
  accountCode: z.string().min(1, 'accountCode é obrigatório.'),
});
export type LedgerQueryInput = z.infer<typeof LedgerQuerySchema>;

/** Query DTO for list-accounts and list-entries endpoints — unitId required. */
export const ListAccountsQuerySchema = z.object({
  unitId: z.string().min(1),
});

/** Paginated query DTO for list-entries endpoint. */
export const ListEntriesQuerySchema = z.object({
  unitId: z.string().min(1),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/**
 * DTO for creating a user-defined account (chart-of-accounts management).
 * `nature` matches the AccountNature union from the fixture/schema (string column).
 */
/** @openapi
 * components:
 *   schemas:
 *     CreateAccountInput:
 *       type: object
 *       required: [code, name, nature, unitId]
 *       properties:
 *         code:           { type: string }
 *         name:           { type: string }
 *         nature:         { type: string, enum: [Asset, Liability, Equity, Revenue, Expense] }
 *         acceptsEntries: { type: boolean, default: true }
 *         unitId:         { type: string }
 */
export const CreateAccountSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  nature: z.enum(['Asset', 'Liability', 'Equity', 'Revenue', 'Expense']),
  acceptsEntries: z.boolean().optional().default(true),
  unitId: z.string().min(1),
});

/**
 * Query DTO for delete-account. unitId is REQUIRED so the delete is unit-scoped like
 * every other accounting endpoint (Contract §2 tenancy): the account is looked up by
 * (ownerUserId + unitId + id), closing the cross-unit-by-id deletion gap.
 */
export const DeleteAccountQuerySchema = z.object({
  unitId: z.string().min(1),
});

/**
 * DTO for toggling an account's `requiresDimension` flag (INCR-DIM-COMPLETENESS SEC-B1-4).
 * `.strict()` so a typo'd field fails loud. unitId is the tenancy axis; the account id comes from
 * the route param. Behind `canManage` + every flip emits an AuditEvent (enforced in the service).
 */
/** @openapi
 * components:
 *   schemas:
 *     SetAccountRequiresDimensionInput:
 *       type: object
 *       required: [unitId, requiresDimension]
 *       properties:
 *         unitId:            { type: string }
 *         requiresDimension: { type: boolean, description: "When true, every leg to this account must carry ≥1 dimension tag (MVP = any axis). Prospective — never retro-rejects history (SEC-B1-5)." }
 */
export const SetAccountRequiresDimensionSchema = z
  .object({
    unitId: z.string().min(1),
    requiresDimension: z.boolean(),
  })
  .strict();

export type PostEntryInput = z.infer<typeof PostEntrySchema> & {
  /**
   * INTERNO — NÃO é campo da fronteira HTTP (TRIAGEM-AUDIT-2026-08-15 A2(b)). Descrição
   * PII-sanitizada usada SOMENTE no payload imutável de `entry.posted`; a row do JournalEntry
   * (e tudo que a lê, ex. o HIST do I250 da ECD) fica com `description`. Ausente ⇒ o payload cai
   * em `description` (post manual não tem o que sanitizar). Subrazões cuja descrição embute nome
   * de fornecedor/cliente (PayableService, ReceivableService) DEVEM passar este campo. Fica fora
   * do PostEntrySchema de propósito: o parse do controller descarta a chave se um cliente a
   * enviar — só código de serviço consegue setá-la, o cliente não descola trilha do lançamento.
   */
  auditDescription?: string;
  /**
   * INTERNO — BE-INCR-KIT-SETOR PR-6 (item 50): o binding que interpretou o evento, gravado no `JournalEntry` para o
   * rastro evento → fato → lançamento. Só o `InterpretedEventMapper` seta; fora do `PostEntrySchema` pelo mesmo motivo
   * do `auditDescription` (o parse do controller descarta a chave).
   */
  bindingRef?: { bindingId: string; bindingVersion: number };
  /**
   * INTERNO — ITG 2000 (R1) item 36: gravador automático (bridge, subrazão, apuração, job). Em período fechado e
   * reaberto, sem `extemporaneousReason`, o `PostingService` consigna a razão automática em vez de recusar. Fora do
   * `PostEntrySchema` pelo mesmo motivo do `auditDescription`: o parse do controller descarta a chave, então pelo HTTP a
   * razão é sempre exigida, qualquer que seja o `sourceType` (D-2026-11-02-DELEGACAO-DONO §3.6).
   */
  automaticWriter?: boolean;
};
export type ReverseEntryInput = z.infer<typeof ReverseEntrySchema> & {
  /** INTERNO — o mesmo marcador de `PostEntryInput.automaticWriter`, para o estorno de um gravador interno. */
  automaticWriter?: boolean;
};
export type ReportQueryInput = z.infer<typeof ReportQuerySchema>;
export type ListAccountsQueryInput = z.infer<typeof ListAccountsQuerySchema>;
export type ListEntriesQueryInput = z.infer<typeof ListEntriesQuerySchema>;
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;
export type DeleteAccountQueryInput = z.infer<typeof DeleteAccountQuerySchema>;
export type SetAccountRequiresDimensionInput = z.infer<typeof SetAccountRequiresDimensionSchema>;

/** Type guard for PostEntryInput. */
export function isPostEntryInput(obj: unknown): obj is PostEntryInput {
  return PostEntrySchema.safeParse(obj).success;
}

/** Type guard for ReverseEntryInput. */
export function isReverseEntryInput(obj: unknown): obj is ReverseEntryInput {
  return ReverseEntrySchema.safeParse(obj).success;
}

// ---------------------------------------------------------------------------
// Period management DTOs (INCR-1)
// ---------------------------------------------------------------------------

export const PeriodStatusEnum = z.enum(['FUTURE', 'OPEN', 'SOFT_CLOSED', 'HARD_CLOSED']);

/** @openapi
 * components:
 *   schemas:
 *     SeedYearInput:
 *       type: object
 *       required: [unitId, year]
 *       properties:
 *         unitId: { type: string }
 *         year:   { type: integer, minimum: 2000, maximum: 2100 }
 */
export const SeedYearSchema = z
  .object({
    unitId: z.string().min(1),
    year: z.number().int().min(2000).max(2100),
  })
  .strict();

/** @openapi
 * components:
 *   schemas:
 *     ClosePeriodInput:
 *       type: object
 *       required: [unitId, year, month]
 *       properties:
 *         unitId: { type: string }
 *         year:   { type: integer }
 *         month:  { type: integer, minimum: 1, maximum: 12 }
 *         reason: { type: string }
 */
export const ClosePeriodSchema = z
  .object({
    unitId: z.string().min(1),
    reason: z.string().optional(),
  })
  .strict();

/** @openapi
 * components:
 *   schemas:
 *     ReopenPeriodInput:
 *       type: object
 *       required: [unitId, periodId]
 *       properties:
 *         unitId:   { type: string }
 *         periodId: { type: string }
 *         reason:   { type: string }
 *         ownerUserId: { type: string, description: "GOV-CONTADOR: dono que o contador responsável atende; ausente = escopo do próprio usuário" }
 */
export const ReopenPeriodSchema = z
  .object({
    unitId: z.string().min(1),
    periodId: z.string().min(1),
    reason: z.string().optional(),
    ownerUserId: z.string().min(1).optional(), // GOV-CONTADOR: o dono que o contador atende (par contador×dono)
  })
  .strict();

export type SeedYearInput = z.infer<typeof SeedYearSchema>;
export type ClosePeriodInput = z.infer<typeof ClosePeriodSchema>;
export type ReopenPeriodInput = z.infer<typeof ReopenPeriodSchema>;

// ---------------------------------------------------------------------------
// Financial statement DTOs (INCR-4)
// ---------------------------------------------------------------------------

/**
 * Query DTO for GET /balance-sheet?unitId=&asOf=YYYY-MM-DD
 *
 * `asOf` é OPCIONAL: omitido ⇒ o Service usa hoje no fuso do ESCOPO (`scopeToday`) — nunca um
 * default aqui no DTO, que congelaria o dia no parse. Espelha o contrato do aging (aging.dto.ts) e
 * fecha a classe date-only-utc-shift: o cliente derivava o default com `toISOString()` e entre
 * 21h-00h BRT pedia a posição de AMANHÃ (GAP-MAP nº 5, fork F1(a) ratificado 2026-09-02).
 */
export const BalanceSheetQuerySchema = z.object({
  unitId: z.string().min(1),
  asOf: z.string().refine(isValidDateOnly, 'asOf deve ser uma data real YYYY-MM-DD').optional(),
});

/** Query DTO for GET /income-statement?unitId=&asOf=YYYY-MM-DD — `asOf` opcional, ver acima. */
export const IncomeStatementQuerySchema = z.object({
  unitId: z.string().min(1),
  asOf: z.string().refine(isValidDateOnly, 'asOf deve ser uma data real YYYY-MM-DD').optional(),
});

export type BalanceSheetQueryInput = z.infer<typeof BalanceSheetQuerySchema>;
export type IncomeStatementQueryInput = z.infer<typeof IncomeStatementQuerySchema>;
