import { createHash, randomUUID } from 'node:crypto';
import type { AccountingDataExchangeJob } from 'generated/prisma';
import * as storage from '../../../lib/attachmentStorage';
import type { UserContext } from '../../../lib/authUtils';
import { AppError, CadastroImportError, ForbiddenError, ValidationError } from '../../../lib/errors';
import { parseTypedTable, type SpreadsheetFormat, type TypedTable } from '../../../lib/spreadsheet';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CreateRowInput } from '../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../accounting/public/openingStock';
import { MAX_ADJUSTMENT_LINES } from '../../accounting/public/stockAdjustment.types';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { IDynamicTable } from '../../dynamicTables/public/dynamicTable.types';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import {
  CADASTRO_IMPORT_MAX_ROWS,
  encodeRowIssues,
  type CadastroImportUploadResponse,
  type CreateCadastroImportDto,
} from '../dtos/CadastroImportDto';
import type { CadastroImportPolicy } from '../policies/CadastroImportPolicy';
import { CADASTRO_COLUMNS, isExampleRow, mapHeaders, type HeaderMap } from './cadastroImport/columns';
import type { CadastroImportKind, RecordImportKind, RowWarning, ValidatedRow } from './cadastroImport/contracts';
import { buildExistingIndex, buildUnitIndex, type ExistingIndex, type ExistingRecord } from './cadastroImport/existingIndex';
import { unguardCell } from './cadastroImport/formats';
import type { ICadastroAudit, ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { describeJob, KIND_TABLE } from './cadastroImport/jobResponse';
import { applyOpeningRefusals, validateStockRows } from './cadastroImport/stockRows';
import { validateRows } from './cadastroImport/validateRows';

const MODULE_LABEL = { customers: 'clientes', products: 'produtos', services: 'serviços' } as const;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 5.000 linhas num insert em bloco, com a máquina cheia: folga sobre os 5 s padrão da transação. */
const STAGE_TIMEOUT_MS = 30_000;

export interface UploadedSpreadsheet {
  originalname: string;
  buffer: Buffer;
}

function formatOf({ originalname, buffer }: UploadedSpreadsheet): SpreadsheetFormat {
  if (!/\.(csv|xlsx)$/i.test(originalname)) throw new ValidationError('Envie um arquivo CSV ou XLSX.');
  // XLSX é um ZIP (assinatura PK), mesmo quando renomeado.
  return (buffer[0] === 0x50 && buffer[1] === 0x4b) || /\.xlsx$/i.test(originalname) ? 'xlsx' : 'csv';
}

async function readTable(file: UploadedSpreadsheet, format: SpreadsheetFormat): Promise<TypedTable> {
  try {
    return await parseTypedTable(file.buffer, format);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new ValidationError('Não foi possível ler o arquivo. Salve-o de novo como CSV ou XLSX.');
  }
}

/** A linha de exemplo do modelo, enviada como veio, não vira cadastro. */
function refuseExample(kind: CadastroImportKind, row: ValidatedRow): ValidatedRow {
  const field = CADASTRO_COLUMNS[kind].find((c) => c.required)?.name ?? '';
  const message = 'Apague a linha de exemplo do modelo antes de enviar.';
  return {
    ...row,
    status: 'INVALID',
    action: null,
    targetId: null,
    warnings: [],
    errors: [{ field, code: 'EXAMPLE_ROW', message }],
  };
}

/** Envio da planilha (IP-8, IP-13, IP-14): valida contra o cadastro de agora e guarda a prévia. Não grava cadastro. */
export class CadastroImportUploadService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly tables: Pick<DynamicTableReader, 'tableOf'>,
    private readonly records: Pick<DynamicTableService, 'getAllTableData'>,
    private readonly policy: CadastroImportPolicy,
    private readonly audit: ICadastroAudit,
    private readonly loads: OpeningStockLoads,
  ) {}

  async upload(
    user: UserContext,
    scope: AccountingScope,
    file: UploadedSpreadsheet,
    dto: CreateCadastroImportDto,
  ): Promise<CadastroImportUploadResponse> {
    const { kind } = dto;
    // Quem pode vem antes de abrir o arquivo; no estoque, também o mês aberto.
    const table = await this.writableTable(user, scope, kind);
    if (dto.date) await this.loads.assertOpeningAllowed(scope, dto.date);
    const format = formatOf(file);
    const sheet = await readTable(file, format);
    const max = kind === 'IMPORT_STOCK' ? MAX_ADJUSTMENT_LINES : CADASTRO_IMPORT_MAX_ROWS;
    if (sheet.rows.length > max) {
      throw new CadastroImportError({ code: 'IMPORT_TOO_MANY_ROWS', details: { rows: sheet.rows.length, max } });
    }
    const headers = mapHeaders(kind, sheet.headers);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    if (dto.force !== 'true') await this.refuseRepeated(scope, kind, sha256);

    const validated =
      kind === 'IMPORT_STOCK'
        ? await this.stockRows(user, scope, table, sheet, headers)
        : await this.recordRows(user, scope, kind, dto.mode, table, sheet, headers);
    const rows = validated.rows.map((row, i) =>
      isExampleRow(kind, headers, sheet.rows[i].map((c) => c.text)) ? refuseExample(kind, row) : row,
    );

    const job = await this.stage(scope, dto, sha256, file, format, sheet, rows);
    return { job: await describeJob({ store: this.store, loads: this.loads }, scope, job), warnings: validated.warnings };
  }

  private async recordRows(
    user: UserContext,
    scope: AccountingScope,
    kind: RecordImportKind,
    mode: CreateCadastroImportDto['mode'],
    table: IDynamicTable,
    sheet: TypedTable,
    headers: HeaderMap,
  ): Promise<{ rows: ValidatedRow[]; warnings: RowWarning[] }> {
    const [existing, units, unitFields] = await Promise.all([
      this.existingIndex(user, scope, table, kind, sheet, headers.columns.find((c) => c.column.type === 'code')?.index),
      this.tables.tableOf(scope.ownerUserId, 'units').then((t) => (t ? this.liveRecords(user, t) : [])),
      kind === 'IMPORT_PRODUCTS' ? this.tables.tableOf(scope.ownerUserId, 'productUnits') : null,
    ]);
    return validateRows({
      kind,
      mode,
      table: sheet,
      fields: table.schema.fields,
      unitFields: unitFields?.schema.fields,
      existing,
      units: buildUnitIndex(units),
      sessionUnitId: scope.unitId,
    });
  }

  /** Estoque inicial (EV-25): o produto sai do `sku` ou do código com que ele foi importado; quem diz se ele pode é o contábil. */
  private async stockRows(
    user: UserContext,
    scope: AccountingScope,
    table: IDynamicTable,
    sheet: TypedTable,
    headers: HeaderMap,
  ): Promise<{ rows: ValidatedRow[]; warnings: RowWarning[] }> {
    const productAt = headers.columns.find((c) => c.column.name === 'sku_ou_codigo')?.index;
    const existing = await this.existingIndex(user, scope, table, 'IMPORT_PRODUCTS', sheet, productAt);
    const { rows, warnings } = validateStockRows(sheet, existing);
    const products = rows.flatMap((r) => (r.targetId === null ? [] : [r.targetId]));
    return { rows: applyOpeningRefusals(rows, await this.loads.findOpeningRefusals(scope, products)), warnings };
  }

  /** Os registros vivos da tabela, com os códigos de planilha (os da coluna `codeAt`) já gravados por `codeKind`. */
  private async existingIndex(
    user: UserContext,
    scope: AccountingScope,
    table: IDynamicTable,
    codeKind: RecordImportKind,
    sheet: TypedTable,
    codeAt: number | undefined,
  ): Promise<ExistingIndex> {
    const codes = codeAt === undefined ? [] : sheet.rows.map((r) => unguardCell(r[codeAt]).text).filter(Boolean);
    const [targets, records] = await Promise.all([
      this.store.findExternalCodeTargets(scope.ownerUserId, codeKind, codes),
      this.liveRecords(user, table),
    ]);
    return buildExistingIndex(records, [...targets].flatMap(([externalCode, ids]) => ids.map((targetId) => ({ externalCode, targetId }))));
  }

  private async writableTable(user: UserContext, scope: AccountingScope, kind: CadastroImportKind): Promise<IDynamicTable> {
    const internalName = KIND_TABLE[kind];
    const table = await this.tables.tableOf(scope.ownerUserId, internalName);
    if (!table) {
      const module = MODULE_LABEL[internalName];
      throw new ValidationError(`O módulo de ${module} não está instalado nesta conta. Instale-o antes de importar.`);
    }
    if (!this.policy.canImport(user, table)) throw new ForbiddenError('Sem permissão para importar neste cadastro.');
    return table;
  }

  /** Mesmo arquivo já importado, inteiro ou pela metade (decisão comum 3). */
  private async refuseRepeated(scope: AccountingScope, kind: CadastroImportKind, sha256: string): Promise<void> {
    const prior = await this.store.findPriorCadastroJob(scope, kind, sha256);
    if (!prior) return;
    const { status, remaining } = await describeJob({ store: this.store, loads: this.loads }, scope, prior);
    if (status === 'UNDONE') return; // estoque estornado pela tela dele: o job ainda não sabe
    const importedAt = (prior.committedAt ?? prior.createdAt).toISOString();
    const details = { previousJobId: prior.id, importedAt, remaining };
    throw new CadastroImportError({ code: 'FILE_ALREADY_IMPORTED', details });
  }

  private async liveRecords(user: UserContext, table: IDynamicTable): Promise<ExistingRecord[]> {
    const rows = await this.records.getAllTableData(user, table.id);
    return rows.map((r) => ({ id: r.id, data: r.data as Record<string, unknown> }));
  }

  /** Arquivo, job, linhas e auditoria: ou tudo, ou nada (o arquivo sai se a transação falhar). */
  private async stage(
    scope: AccountingScope,
    { kind, date }: CreateCadastroImportDto,
    sha256: string,
    file: UploadedSpreadsheet,
    format: SpreadsheetFormat,
    sheet: TypedTable,
    rows: ValidatedRow[],
  ): Promise<AccountingDataExchangeJob> {
    const jobId = randomUUID();
    const validRows = rows.filter((r) => r.status === 'VALID').length;
    const counts = { totalRows: rows.length, validRows, invalidRows: rows.length - validRows };
    // O nome que o dono deu ao arquivo não vai para o caminho no disco: pode ter nome de pessoa.
    const { storageKey } = await storage.saveFile(
      scope.ownerUserId, scope.unitId, jobId, `cadastro.${format}`, file.buffer,
    );
    try {
      return await this.store.runTransaction(async (tx) => {
        const job = await this.store.createJob(
          {
            id: jobId,
            userId: scope.ownerUserId,
            unitId: scope.unitId,
            direction: 'IMPORT',
            kind,
            status: 'VALIDATED',
            requestedById: scope.actorUserId,
            originalName: file.originalname,
            mimeType: format === 'xlsx' ? XLSX_MIME : 'text/csv',
            sizeBytes: file.buffer.length,
            sha256,
            storageKey,
            periodStart: date ? new Date(`${date}T00:00:00.000Z`) : null, // o dia do estoque
            ...counts,
          },
          tx,
        );
        await this.store.createRows(rows.map((row, i) => this.stagedRow(scope, jobId, sheet, row, i)), tx);
        await this.audit.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'cadastro_import.uploaded',
          targetType: 'data_exchange_job',
          targetId: jobId,
          payload: {
            jobId,
            kind,
            sha256,
            totalRows: String(counts.totalRows),
            validRows: String(validRows),
            invalidRows: String(counts.invalidRows),
          },
        });
        return job;
      }, { timeout: STAGE_TIMEOUT_MS });
    } catch (error) {
      await storage.deleteFile(storageKey);
      throw error;
    }
  }

  private stagedRow(
    scope: AccountingScope,
    jobId: string,
    sheet: TypedTable,
    row: ValidatedRow,
    index: number,
  ): CreateRowInput {
    const { targetId, unitId, data, unitData } = row;
    return {
      userId: scope.ownerUserId,
      unitId: scope.unitId,
      jobId,
      rowNumber: row.rowNumber,
      // Pares, não objeto: um cabeçalho numérico mudaria a ordem das colunas no arquivo de erros. Número continua número:
      // como texto, `12.345` seria lido como milhar quando o arquivo de erros voltasse.
      rawJson: JSON.stringify(sheet.headers.map((header, col) => {
        const cell = sheet.rows[index][col];
        return [header, cell.kind === 'number' ? cell.number : cell.text];
      })),
      normalizedJson: row.status === 'VALID' ? JSON.stringify({ targetId, unitId, data, unitData }) : null,
      status: row.status,
      action: row.action,
      externalCode: row.externalCode,
      ...encodeRowIssues(row.errors, row.warnings),
    };
  }
}
