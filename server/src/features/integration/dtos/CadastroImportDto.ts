/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-20 — contrato da importação de cadastro (clientes, produtos, serviços) e do estoque inicial
 * (BE-INCR-ESTOQUE-COM-VALOR EV-25). BRIEF §5 mais as
 * decisões comuns (lista de importações, linhas paginadas, códigos de erro). Nenhuma resposta leva nome, CPF, e-mail ou
 * telefone.
 */
import { z } from 'zod';
import {
  CADASTRO_IMPORT_KINDS,
  CADASTRO_JOB_STATUSES,
  CADASTRO_ROW_ACTIONS,
  CADASTRO_ROW_STATUSES,
} from '../../accounting/public/dataExchange.types';
import { STOCK_ADJUSTMENT_STATUSES } from '../../accounting/public/stockAdjustment.types';
import { isValidDateOnly } from '../../platform/public/dates';

export const CADASTRO_IMPORT_MAX_ROWS = 5000;
export const CADASTRO_IMPORT_COMMIT_BATCH = 500;
/** Prazo (dias, a partir do envio) para confirmar pelas linhas da prévia; depois os dados pessoais saem (IP-18). */
export const CADASTRO_IMPORT_PREVIEW_DAYS = 30;

export const CadastroImportKindSchema = z.enum(CADASTRO_IMPORT_KINDS);

const dateOnly = z.string().refine(isValidDateOnly, 'Use uma data real, no formato AAAA-MM-DD.');

/** `POST /cadastro-imports/:unitId` — multipart: campo `file` mais estes. */
export const CreateCadastroImportSchema = z
  .object({
    kind: CadastroImportKindSchema,
    mode: z.enum(['CREATE_AND_UPDATE', 'CREATE_ONLY']).default('CREATE_AND_UPDATE'),
    force: z.enum(['true', 'false']).default('false'), // texto: z.coerce.boolean() inverteria "false"
    /** Dia do estoque: obrigatório no `IMPORT_STOCK`, recusado nos outros. O estoque só cria: `mode` não muda nada nele. */
    date: dateOnly.optional(),
  })
  .strict()
  .superRefine(({ kind, date }, ctx) => {
    if ((kind === 'IMPORT_STOCK') === (date !== undefined)) return;
    const message = date === undefined ? 'Informe a data do estoque.' : 'A data só vale para a planilha de estoque.';
    ctx.addIssue({ code: 'custom', path: ['date'], message });
  });

/** `POST …/jobs/:jobId/undo`. A data do estorno contábil: obrigatória para desfazer estoque lançado, recusada nos outros tipos. */
export const UndoCadastroImportSchema = z.object({ reversalDate: dateOnly.optional() }).strict();

const page = z.coerce.number().int().min(1).default(1);

export const ListCadastroImportJobsQuerySchema = z
  .object({ kind: CadastroImportKindSchema.optional(), page, limit: z.coerce.number().int().min(1).max(50).default(20) })
  .strict();

export const ListCadastroImportRowsQuerySchema = z
  .object({ status: z.enum(CADASTRO_ROW_STATUSES).optional(), page, limit: z.coerce.number().int().min(1).max(200).default(100) })
  .strict();

/** `GET …/templates/:kind` e `GET …/jobs/:jobId/errors`. */
export const CadastroImportFileQuerySchema = z.object({ format: z.enum(['csv', 'xlsx']).default('xlsx') }).strict();

const count = z.number().int().min(0);

/** O estoque inicial da planilha e o ajuste que ele criou. Dinheiro em centavos inteiros. */
export const CadastroImportStockSchema = z.object({
  date: z.string(),
  /** Antes de confirmar, a soma das linhas válidas; depois, o valor do ajuste. `null` na lista, antes de confirmar, e quando os dados já saíram. */
  totalCents: count.nullable(),
  adjustmentId: z.string().nullable(),
  /** `APPLYING` e `REVERSING` com `blockedReason`: parou no meio; retomar ou desistir é na tela de estoque. */
  adjustmentStatus: z.enum(STOCK_ADJUSTMENT_STATUSES).nullable(),
  blockedReason: z.string().nullable(),
});

export const CadastroImportJobResponseSchema = z.object({
  id: z.string(),
  kind: CadastroImportKindSchema,
  status: z.enum(CADASTRO_JOB_STATUSES),
  totalRows: count,
  validRows: count,
  invalidRows: count,
  toCreate: count,
  toUpdate: count,
  toSkip: count,
  committedRows: count,
  failedRows: count,
  remaining: count,
  originalName: z.string().nullable(),
  createdAt: z.string(), // ISO
  committedAt: z.string().nullable(),
  undoneRows: count,
  keptRows: count,
  previewExpiresAt: z.string(),
  personalDataPurged: z.boolean(),
  stock: CadastroImportStockSchema.nullable(), // só no `IMPORT_STOCK`
});

export const CadastroImportJobListResponseSchema = z.object({
  items: z.array(CadastroImportJobResponseSchema),
  total: count,
  page: count,
  limit: count,
});

/** `field` é o nome da coluna da planilha; a mensagem é em português e não repete o valor digitado. */
export const CadastroImportRowErrorSchema = z.object({ field: z.string(), code: z.string(), message: z.string() });
export const CadastroImportRowWarningSchema = z.object({ code: z.string(), message: z.string() });

export const CadastroImportRowResponseSchema = z.object({
  rowNumber: z.number().int(), // linha do arquivo, contando o cabeçalho como 1
  status: z.enum(CADASTRO_ROW_STATUSES),
  action: z.enum(CADASTRO_ROW_ACTIONS).nullable(),
  externalCode: z.string().nullable(),
  warnings: z.array(CadastroImportRowWarningSchema),
  errors: z.array(CadastroImportRowErrorSchema),
});

export const CadastroImportRowListResponseSchema = z.object({
  items: z.array(CadastroImportRowResponseSchema),
  total: count,
  page: count,
  limit: count,
});

/** `POST /cadastro-imports/:unitId`: o job e os avisos do arquivo inteiro (ex.: coluna desconhecida ignorada). */
export const CadastroImportUploadResponseSchema = z.object({
  job: CadastroImportJobResponseSchema,
  warnings: z.array(CadastroImportRowWarningSchema),
});

/** Erros de negócio: `code` → `details`. A classe é `CadastroImportError` (`lib/errors.ts`). */
export const CadastroImportErrorSchema = z.discriminatedUnion('code', [
  z.object({
    code: z.literal('FILE_ALREADY_IMPORTED'),
    details: z.object({ previousJobId: z.string(), importedAt: z.string(), remaining: count }),
  }),
  z.object({ code: z.literal('JOB_BUSY'), details: z.object({ jobId: z.string() }) }),
  z.object({ code: z.literal('INVALID_STATE'), details: z.object({ status: z.enum(CADASTRO_JOB_STATUSES) }) }),
  z.object({ code: z.literal('PREVIEW_EXPIRED'), details: z.object({ previewExpiresAt: z.string() }) }),
  z.object({ code: z.literal('IMPORT_TOO_MANY_ROWS'), details: z.object({ rows: count, max: count }) }),
]);

export type CreateCadastroImportDto = z.infer<typeof CreateCadastroImportSchema>;
export type UndoCadastroImportDto = z.infer<typeof UndoCadastroImportSchema>;
export type ListCadastroImportJobsQuery = z.infer<typeof ListCadastroImportJobsQuerySchema>;
export type ListCadastroImportRowsQuery = z.infer<typeof ListCadastroImportRowsQuerySchema>;
export type CadastroImportFileQuery = z.infer<typeof CadastroImportFileQuerySchema>;
export type CadastroImportStock = z.infer<typeof CadastroImportStockSchema>;
export type CadastroImportJobResponse = z.infer<typeof CadastroImportJobResponseSchema>;
export type CadastroImportJobListResponse = z.infer<typeof CadastroImportJobListResponseSchema>;
export type CadastroImportRowError = z.infer<typeof CadastroImportRowErrorSchema>;
export type CadastroImportRowWarning = z.infer<typeof CadastroImportRowWarningSchema>;
export type CadastroImportRowResponse = z.infer<typeof CadastroImportRowResponseSchema>;
export type CadastroImportRowListResponse = z.infer<typeof CadastroImportRowListResponseSchema>;
export type CadastroImportUploadResponse = z.infer<typeof CadastroImportUploadResponseSchema>;
export type CadastroImportErrorBody = z.infer<typeof CadastroImportErrorSchema>;

/**
 * Como erros e avisos moram nas colunas da linha do job: `errorCode` e `field` são os do primeiro erro (sobrevivem à
 * limpeza de 30 dias junto com `errorMessage`) e `errorMessage` guarda o JSON de todos. Quem grava e quem lê usam estas duas.
 */
export function encodeRowIssues(errors: CadastroImportRowError[], warnings: CadastroImportRowWarning[] = []) {
  return {
    errorCode: errors[0]?.code ?? null,
    field: errors[0]?.field ?? null,
    errorMessage: errors.length || warnings.length ? JSON.stringify({ errors, warnings }) : null,
  };
}

const RowIssuesSchema = z.object({
  errors: z.array(CadastroImportRowErrorSchema),
  warnings: z.array(CadastroImportRowWarningSchema),
});

export function decodeRowIssues(errorMessage: string | null): z.infer<typeof RowIssuesSchema> {
  return errorMessage ? RowIssuesSchema.parse(JSON.parse(errorMessage)) : { errors: [], warnings: [] };
}
