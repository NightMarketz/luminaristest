import { Request, Response } from 'express';
import { getUserContextFromRequest } from '../lib/authUtils';
import { handleApiError } from '../lib/apiUtils';
import { UnauthorizedError, ValidationError } from '../lib/errors';
import { getFactory } from '../lib/factory';
import {
  PostEntrySchema,
  ReverseEntrySchema,
  ReportQuerySchema,
  LedgerQuerySchema,
  ListAccountsQuerySchema,
  ListEntriesQuerySchema,
  CreateAccountSchema,
  DeleteAccountQuerySchema,
  SetAccountRequiresDimensionSchema,
  SeedYearSchema,
  ClosePeriodSchema,
  ReopenPeriodSchema,
  BalanceSheetQuerySchema,
  IncomeStatementQuerySchema,
} from '../features/accounting/dtos/PostingDto';
import { ReceiptRequestSchema } from '../features/accounting/dtos/ReceiptDto';
import { CashFlowStatementQuerySchema } from '../features/accounting/dtos/cashFlowReport.dto';
import { GovernanceOwnerSchema } from '../features/accounting/dtos/AccountantAssignmentDto';
import { PeriodComparisonSchema } from '../features/accounting/dtos/periodComparison.dto';
import { DailyJournalRequestSchema } from '../features/accounting/dtos/dailyJournal.dto';
import { AgingReportQuerySchema } from '../features/accounting/dtos/aging.dto';
import { CashForecastQuerySchema } from '../features/accounting/dtos/cashForecast.dto';
import { TieOutDiagnosticQuerySchema } from '../features/accounting/dtos/tieOutDiagnostic.dto';
import { VerifyAuditChainQuerySchema } from '../features/accounting/dtos/AuditDto';

export const postEntry = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = PostEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getPostingService().postEntry(scope, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const reverseEntry = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ReverseEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getPostingService().reverseEntry(scope, parsed.data);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const getTrialBalance = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory().getAccountingReportService().trialBalance(scope);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const getAccountLedger = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = LedgerQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory()
      .getAccountingReportService()
      .accountLedger(scope, parsed.data.accountCode);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const listAccounts = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ListAccountsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const accounts = await getFactory().getPostingService().listAccounts(scope);
    return res.json({ success: true, data: { accounts } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const listEntries = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ListEntriesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const result = await getFactory().getPostingService().listEntries(scope, {
      page: parsed.data.page,
      limit: parsed.data.limit,
      status: parsed.data.status,
    });
    return res.json({ success: true, data: { entries: result.entries, total: result.total } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/journal-entries/{entryId}/receipt:
 *   get:
 *     summary: Comprovante de lançamento (PDF) for a single journal entry
 *     description: "404: Entry not found in scope"
 *     parameters:
 *       - { in: path, name: entryId, required: true, schema: { type: string } }
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: PDF receipt (application/pdf) }
 *       403: { description: Not authorized to read the ledger }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getEntryReceipt = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ReceiptRequestSchema.safeParse({ unitId: req.query.unitId, entryId: req.params.entryId });
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const { buffer, fileName, mimeType } = await getFactory()
      .getReceiptService()
      .generateEntryReceipt(scope, parsed.data.entryId);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write -- PDF gerado no servidor (application/pdf, attachment); nada do request vai ao corpo. Triagem SAST 01/12 (D-2026-12-01-ADOCAO-REVISAO, 2b).
    return res.send(buffer);
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const createAccount = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = CreateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const account = await getFactory().getPostingService().createAccount(scope, parsed.data);
    return res.status(201).json({ success: true, data: { account } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const deleteAccount = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const { id } = req.params;
    if (typeof id !== 'string' || id.length === 0) {
      throw new ValidationError('id é obrigatório.');
    }
    const parsed = DeleteAccountQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    await getFactory().getPostingService().deleteAccount(scope, id);
    return res.json({ success: true });
  } catch (error) {
    return handleApiError(error, res);
  }
};

// INCR-DIM-COMPLETENESS SEC-B1-4 — toggle an account's mandatory-dimension flag (canManage +
// audited in the service). Body carries unitId + requiresDimension; account id from the route param.
export const setAccountRequiresDimension = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const { id } = req.params;
    if (typeof id !== 'string' || id.length === 0) {
      throw new ValidationError('id é obrigatório.');
    }
    const parsed = SetAccountRequiresDimensionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const account = await getFactory()
      .getPostingService()
      .setAccountRequiresDimension(scope, id, parsed.data.requiresDimension);
    return res.json({ success: true, data: { account } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

// ---------------------------------------------------------------------------
// Financial statements (INCR-4)
// ---------------------------------------------------------------------------

/** @openapi
 * /api/accounting/balance-sheet:
 *   get:
 *     summary: Balanço Patrimonial — snapshot as_of a given date
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: asOf,   required: false, schema: { type: string, format: date }, description: "YYYY-MM-DD — position date (as_of semantics)" }
 *     responses:
 *       200: { description: Balance sheet report }
 *       400: { description: Validation error or FROM_DATE_NOT_SUPPORTED_IN_INCR4 }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getBalanceSheet = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    // from/to are not supported — param-accepted-and-ignored is a silent bug (ADR-INCR4 Q3).
    if (req.query.from !== undefined || req.query.to !== undefined) {
      return res
        .status(400)
        .json({ success: false, error: 'FROM_DATE_NOT_SUPPORTED_IN_INCR4' });
    }
    const parsed = BalanceSheetQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    // asOf is end-of-day UTC so the full day is included in the snapshot. Ausente ⇒ undefined:
    // quem decide "hoje" é o Service, no fuso do escopo (F1(a), GAP-MAP nº 5).
    const asOf = parsed.data.asOf ? new Date(parsed.data.asOf + 'T23:59:59.999Z') : undefined;
    const data = await getFactory().getAccountingReportService().balanceSheet(scope, asOf);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/income-statement:
 *   get:
 *     summary: DRE — year_to_date from 1 Jan of asOf.year through asOf
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: asOf,   required: false, schema: { type: string, format: date }, description: "YYYY-MM-DD — period end date; fromDate is computed as 1 Jan of that year" }
 *     responses:
 *       200: { description: Income statement report }
 *       400: { description: Validation error or FROM_DATE_NOT_SUPPORTED_IN_INCR4 }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getIncomeStatement = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    if (req.query.from !== undefined || req.query.to !== undefined) {
      return res
        .status(400)
        .json({ success: false, error: 'FROM_DATE_NOT_SUPPORTED_IN_INCR4' });
    }
    const parsed = IncomeStatementQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const asOf = parsed.data.asOf ? new Date(parsed.data.asOf + 'T23:59:59.999Z') : undefined;
    const data = await getFactory().getAccountingReportService().incomeStatement(scope, asOf);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/cash-flow:
 *   get:
 *     summary: DFC — Demonstração do Fluxo de Caixa (método indireto), year_to_date
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: asOf,   required: false, schema: { type: string, format: date }, description: "YYYY-MM-DD — inclusive upper bound; window is 1 Jan of that year → asOf" }
 *     responses:
 *       200: { description: Cash-flow statement report }
 *       400: { description: Validation error }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getCashFlow = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = CashFlowStatementQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const asOf = parsed.data.asOf ? new Date(parsed.data.asOf + 'T23:59:59.999Z') : undefined;
    const data = await getFactory().getCashFlowReportService().cashFlowStatement(scope, asOf);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/period-comparison:
 *   get:
 *     summary: Balancete comparativo / variação mensal — two as-of snapshots + delta
 *     parameters:
 *       - { in: query, name: unitId,       required: true, schema: { type: string } }
 *       - { in: query, name: asOfCurrent,  required: true, schema: { type: string, format: date }, description: "YYYY-MM-DD — current period as-of date" }
 *       - { in: query, name: asOfPrevious, required: true, schema: { type: string, format: date }, description: "YYYY-MM-DD — comparison period as-of date" }
 *     responses:
 *       200: { description: Comparative trial balance report }
 *       400: { description: Validation error }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getPeriodComparison = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    // unitId is scope, not part of the (strict) date DTO — read it separately.
    const unitId = req.query.unitId;
    if (typeof unitId !== 'string' || unitId.length === 0) {
      throw new ValidationError('unitId é obrigatório.');
    }
    const parsed = PeriodComparisonSchema.safeParse({
      asOfCurrent: req.query.asOfCurrent,
      asOfPrevious: req.query.asOfPrevious,
    });
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, unitId, { access: 'read' });
    const data = await getFactory()
      .getPeriodComparisonReportService()
      .comparativeTrialBalance(scope, parsed.data.asOfCurrent, parsed.data.asOfPrevious);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/daily-journal:
 *   get:
 *     summary: Livro Diário — chronological journal entries over a date range (read-only)
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: from,   required: true, schema: { type: string, format: date }, description: "YYYY-MM-DD — inclusive lower bound" }
 *       - { in: query, name: to,     required: true, schema: { type: string, format: date }, description: "YYYY-MM-DD — inclusive upper bound" }
 *     responses:
 *       200: { description: Daily journal report }
 *       400: { description: Validation error (includes from > to) }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getDailyJournal = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = DailyJournalRequestSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory()
      .getDailyJournalReportService()
      .dailyJournal(scope, { from: parsed.data.from, to: parsed.data.to });
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/aging:
 *   get:
 *     summary: Aging — posição por contraparte × faixa de vencimento (AP ou AR), read-only
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: kind,   required: true, schema: { type: string, enum: [payable, receivable] }, description: "Subrazão: contas a pagar ou a receber" }
 *       - { in: query, name: asOf,   required: false, schema: { type: string, format: date }, description: "YYYY-MM-DD — data da posição (default hoje)" }
 *     responses:
 *       200: { description: "Aging report (grupos por contraparte com totais por faixa) + bloco tieOut — a prova subledger↔razão: total do aging vs saldo da conta de controle (2.1.2 p/ payable, 1.1.5 p/ receivable) normalizado pela natureza. tieOut é null quando não é emitível (asOf ≠ hoje, ou conta de controle ausente); nesse caso tieOutSkippedReason diz por quê." }
 *       400: { description: Validation error }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getAging = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = AgingReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory()
      .getAgingReportService()
      .aging(scope, { kind: parsed.data.kind, asOf: parsed.data.asOf });
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/cash-forecast:
 *   get:
 *     summary: Fluxo de caixa PROJETADO (read-only) sobre os vencimentos de AP/AR em aberto
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: asOf,   required: false, schema: { type: string, format: date }, description: "YYYY-MM-DD — data-base da projeção (default hoje). Horizonte fixo de 90 dias." }
 *     responses:
 *       200: { description: "Projeção diária de caixa (openingBalanceCents derivado do razão + uma linha por dia, cada uma com inflow/outflow/net/saldo acumulado e o drill de documentos AP/AR que a compõem). NÃO cobre títulos já vencidos (dueDate < asOf) — ver Aging para posição de atraso." }
 *       400: { description: Validation error }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getCashForecast = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = CashForecastQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory()
      .getCashForecastReportService()
      .forecast(scope, { asOf: parsed.data.asOf });
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/reports/tie-out:
 *   get:
 *     summary: "Diagnóstico de tie-out subrazão-razão (AR vs 1.1.5, AP vs 2.1.2, salão+CRM vs 1.1.2), read-only"
 *     parameters:
 *       - { in: query, name: unitId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "Tie-out report (3 checks com differenceCents inteiro exato e status OK/DIVERGENT)" }
 *       400: { description: "Validation error" }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const getTieOutDiagnostic = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = TieOutDiagnosticQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory().getTieOutDiagnosticService().tieOut(scope);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/**
 * GET /api/accounting/audit/verify-chain — BRIEF-W1-A. `@openapi` block lives in
 * `routes/docs/accounting.audit.paths.ts` (não inline, ao contrário de `getTieOutDiagnostic` acima — decisão
 * explícita do BRIEF, item 7).
 *
 * F-A2 (fork decidido pelo orquestrador): `VerifyResult.firstSeq`/`lastSeq`/`failure.seq` são
 * `bigint` — `JSON.stringify` lança `TypeError` em runtime sobre `bigint`, então o controller
 * serializa cada um para `string` (mantendo `null` quando ausente) ANTES do `res.json`.
 */
export const getVerifyAuditChain = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = VerifyAuditChainQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    // I6 (dono, 2026-10-16, "Leitura nas 3"): 'read' — o getOrCreateHead só grava a cabeça da trilha de auditoria,
    // não lançamento; em unidade apagada a verificação segue funcionando.
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const result = await getFactory().getAuditService().verifyAuditChain(scope);
    const data = {
      ok:            result.ok,
      checkedEvents: result.checkedEvents,
      firstSeq:      result.firstSeq === null ? null : result.firstSeq.toString(),
      lastSeq:       result.lastSeq === null ? null : result.lastSeq.toString(),
      headHash:      result.headHash,
      ...(result.failure
        ? { failure: { seq: result.failure.seq.toString(), reason: result.failure.reason } }
        : {}),
    };
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

// ---------------------------------------------------------------------------
// Accounting period management (INCR-1)
// ---------------------------------------------------------------------------

/** @openapi
 * /api/accounting/{unitId}/periods:
 *   get:
 *     summary: List accounting periods for a fiscal year
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: year, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: List of periods }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 */
export const listPeriods = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const unitId = req.params.unitId;
    if (!unitId) throw new ValidationError('unitId é obrigatório.');
    const year = parseInt(req.query.year as string, 10);
    if (!year || isNaN(year)) throw new ValidationError('year é obrigatório e deve ser inteiro.');
    const owner = GovernanceOwnerSchema.safeParse(req.query);
    if (!owner.success) return res.status(400).json({ success: false, error: owner.error.flatten() });
    // GOV-CONTADOR (F-GOV-7 a+): escopo delegado ao contador responsável ativo do par (contador, ownerUserId).
    const scope = await getFactory().getAccountingScopeResolver().resolveGovernance(user, unitId, owner.data.ownerUserId, { access: 'read' });
    const data = await getFactory().getPeriodService().listPeriods(scope, year);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/{unitId}/periods/seed-year:
 *   post:
 *     summary: Seed 12 FUTURE periods for a fiscal year
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/SeedYearInput' }
 *     responses:
 *       201: { description: Periods seeded }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 *       '409': { $ref: '#/components/responses/UnitDeleted' }
 */
export const seedYear = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = SeedYearSchema.safeParse({ ...req.body, unitId: req.params.unitId });
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getPeriodService().seedYear(scope, parsed.data.year);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/periods/{id}/open:
 *   post:
 *     summary: Open a FUTURE or SOFT_CLOSED period
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [unitId], properties: { unitId: { type: string } } }
 *     responses:
 *       200: { description: Period opened }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 *       '409': { $ref: '#/components/responses/UnitDeleted' }
 */
export const openPeriod = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const unitId = req.body?.unitId;
    if (!unitId) throw new ValidationError('unitId é obrigatório.');
    const owner = GovernanceOwnerSchema.safeParse(req.body ?? {});
    if (!owner.success) return res.status(400).json({ success: false, error: owner.error.flatten() });
    // GOV-CONTADOR (F-GOV-7 a+): escopo delegado ao contador responsável ativo do par (contador, ownerUserId).
    const scope = await getFactory().getAccountingScopeResolver().resolveGovernance(user, unitId, owner.data.ownerUserId, { access: 'write' });
    const data = await getFactory().getPeriodService().openPeriod(scope, req.params.id);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/periods/{id}/soft-close:
 *   post:
 *     summary: Soft-close an OPEN period (can be reopened)
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ClosePeriodInput' }
 *     responses:
 *       200: { description: Period soft-closed }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 *       '409': { $ref: '#/components/responses/UnitDeleted' }
 */
export const softClosePeriod = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ClosePeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getPeriodService().softClosePeriod(scope, req.params.id, parsed.data.reason);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/periods/{id}/hard-close:
 *   post:
 *     summary: Permanently close a period (HARD_CLOSED = terminal)
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ClosePeriodInput' }
 *     responses:
 *       200: { description: Period hard-closed }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 *       '409': { $ref: '#/components/responses/UnitDeleted' }
 */
export const hardClosePeriod = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ClosePeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getPeriodService().hardClosePeriod(scope, req.params.id, parsed.data.reason);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** @openapi
 * /api/accounting/periods/{id}/reopen:
 *   post:
 *     summary: Reopen a SOFT_CLOSED period (HARD_CLOSED cannot be reopened)
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReopenPeriodInput' }
 *     responses:
 *       200: { description: Period reopened }
 *       '404': { $ref: '#/components/responses/UnitNotFound' }
 *       '409': { $ref: '#/components/responses/UnitDeleted' }
 */
export const reopenPeriod = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const parsed = ReopenPeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }
    // GOV-CONTADOR (F-GOV-7 a+): escopo delegado ao contador responsável ativo do par (contador, ownerUserId).
    const scope = await getFactory().getAccountingScopeResolver().resolveGovernance(user, parsed.data.unitId, parsed.data.ownerUserId, { access: 'write' });
    const data = await getFactory().getPeriodService().reopenPeriod(scope, req.params.id, parsed.data.reason);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};
