import { z } from 'zod';

/** Contratos das regras de cadastro por planilha (BE-INCR-IMPORTACAO-PLANILHA §5). Os DTOs de rota nascem no PR-2. */
export const CadastroImportKindSchema = z.enum(['IMPORT_CUSTOMERS', 'IMPORT_PRODUCTS', 'IMPORT_SERVICES', 'IMPORT_STOCK']);
export type CadastroImportKind = z.infer<typeof CadastroImportKindSchema>;
/** Os tipos que gravam registro em tabela dinâmica. O estoque inicial vira ajuste contábil, por caminho próprio (`stockRows.ts`). */
export type RecordImportKind = Exclude<CadastroImportKind, 'IMPORT_STOCK'>;

/** Sem sinal de vida há mais que isto, `COMMITTING` pode ser retomado (a limpeza usa o mesmo prazo). */
export const CADASTRO_COMMIT_STALE_MS = 5 * 60 * 1000;

export const CadastroImportModeSchema = z.enum(['CREATE_AND_UPDATE', 'CREATE_ONLY']);
export type CadastroImportMode = z.infer<typeof CadastroImportModeSchema>;

/** O que as regras leem de um campo instalado (um `ISchemaField` serve). */
export interface InstalledField {
  name: string;
  required?: boolean;
  validation?: { minLength?: number; maxLength?: number; minValue?: number; maxValue?: number };
}

export const RowIssueSchema = z.object({ field: z.string(), code: z.string(), message: z.string() }).strict();
export type RowIssue = z.infer<typeof RowIssueSchema>;

export const RowWarningSchema = z.object({ code: z.string(), message: z.string() }).strict();
export type RowWarning = z.infer<typeof RowWarningSchema>;

export const ValidatedRowSchema = z
  .object({
    /** Linha do arquivo, contando o cabeçalho como 1. */
    rowNumber: z.number().int().min(2),
    status: z.enum(['VALID', 'INVALID']),
    action: z.enum(['CREATE', 'UPDATE', 'SKIP']).nullable(),
    targetId: z.string().nullable(),
    externalCode: z.string().nullable(),
    /** Unidade do registro (clientes) ou do preço (produtos). */
    unitId: z.string().nullable(),
    /** Só o que é para gravar, pelo nome do campo da tabela: célula vazia não entra, logo não apaga. */
    data: z.record(z.string(), z.unknown()),
    /** O que vai na linha `productUnits` da unidade. */
    unitData: z.record(z.string(), z.unknown()),
    warnings: z.array(RowWarningSchema),
    errors: z.array(RowIssueSchema),
  })
  .strict();
export type ValidatedRow = z.infer<typeof ValidatedRowSchema>;
