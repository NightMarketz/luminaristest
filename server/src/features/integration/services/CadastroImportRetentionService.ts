/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-18 (F-IP-3 a) — guarda da importação de cadastro. O arquivo bruto sai ao fim da
 * confirmação e, sem ela, 7 dias depois do envio; com 30 dias as linhas perdem os dados pessoais (`rawJson`,
 * `normalizedJson` e todo texto de erro que possa repetir o que foi digitado). Ficam número da linha, campo, código,
 * `targetId`, `externalCode` e versões, que é o que o desfazer (sem prazo) e o arquivo de erros usam.
 *
 * `personalDataPurged` do contrato é derivado, sem coluna: `!listCadastroJobIdsWithPersonalData(scope, ids).has(id)`.
 *
 * atomicUntil: cada passo (apagar o arquivo, limpar a chave, limpar um grupo de linhas) é um commit próprio. Sem "mesma
 * tx". Reconcile = rodar de novo: o que sobrou continua sendo selecionado.
 */
import logger, { type EventLogger } from '../../../lib/logger';
import { CADASTRO_IMPORT_PREVIEW_DAYS, decodeRowIssues, encodeRowIssues } from '../dtos/CadastroImportDto';

export const CADASTRO_IMPORT_FILE_DAYS = 7;
/** `COMMITTING` sem sinal de vida há mais que isto está parado e pode ser limpo. */
export const CADASTRO_IMPORT_COMMIT_STALE_MS = 5 * 60 * 1000;

const DAY_MS = 86_400_000;
const ROWS_PER_PASS = 500;
const JOB = 'cadastro_import_retention';
/** Estados em que a confirmação acabou: o arquivo não serve a mais ninguém. */
const FINISHED = new Set(['COMMITTED', 'PARTIAL', 'FAILED', 'UNDONE']);
/**
 * Códigos cuja mensagem só cita coluna, número de linha, limite ou nome de tabela (`cadastroImport/validateRows.ts`). Qualquer
 * outro pode repetir o que foi digitado (recusa da tabela, nome de unidade) e perde o texto.
 */
const VALUE_FREE_CODES = new Set([
  'REQUIRED', 'INVALID_VALUE', 'FORMULA_ERROR', 'DUPLICATE_IN_FILE', 'AMBIGUOUS_KEY', 'KEY_CONFLICT',
  'PHONE_FORMAT', 'COLUMN_NOT_IN_TABLE', 'EXAMPLE_ROW',
  // Recusas da confirmação e do desfazer: texto próprio, nunca a mensagem do motor (`rowRefusal.ts`, `rowUndo.ts`).
  'DUPLICATE_VALUE', 'ALREADY_EXISTS', 'TARGET_DELETED', 'PRICE_NOT_WRITTEN', 'WRITE_REFUSED', 'EDITED_AFTER', 'IN_USE',
  'TAX_ID_CHANGED', 'TAX_ID_PADDED', 'NAME_ALREADY_EXISTS', 'BARCODE_PADDED', 'PRODUCT_IN_SERVICE',
  // Estoque inicial: os textos daqui e os do contábil (`StockAdjustment.model.ts`), que falam do produto sem nomeá-lo.
  'PRODUCT_NOT_FOUND', 'PRODUCT_INACTIVE', 'PRODUCT_UNIT_MISSING', 'NOT_A_SALE_PRODUCT', 'HAS_PHYSICAL_STOCK', 'HAS_STOCK_MOVEMENT',
  'HAS_SALES_WITHOUT_COST', 'OTHER_ROW_REFUSED', 'ACCOUNTING_PERIOD_NOT_OPEN',
]);
const ERASED = 'O detalhe desta mensagem foi apagado com os dados pessoais da planilha.';

export interface CadastroRetentionJob {
  id: string;
  status: string;
  storageKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CadastroRetentionRow {
  id: string;
  errorCode: string | null;
  field: string | null;
  errorMessage: string | null;
}

/** Porta de persistência (o `lib/factory.ts` injeta o `DataExchangeRepository`). `aliveSince` ausente = nada é poupado. */
export interface ICadastroRetentionStore {
  listCadastroRetentionJobs(cut: { fileBefore: Date; rowsBefore: Date; aliveSince: Date }): Promise<CadastroRetentionJob[]>;
  listCadastroJobsOfOwner(ownerUserId: string): Promise<CadastroRetentionJob[]>;
  listCadastroRowsWithPersonalData(jobId: string, take: number, aliveSince?: Date): Promise<CadastroRetentionRow[]>;
  purgeCadastroRows(ids: string[], errorMessage: string | null, aliveSince?: Date): Promise<number>;
  clearCadastroStorageKey(job: CadastroRetentionJob): Promise<void>;
  deleteCadastroJob(ownerUserId: string, jobId: string): Promise<void>;
}

export interface CadastroRetentionSummary {
  files: number;
  rows: number;
  failedJobIds: string[];
}

export interface ICadastroImportRetentionService {
  run(now?: Date): Promise<CadastroRetentionSummary>;
  releaseFile(job: CadastroRetentionJob): Promise<void>;
  purgeByOwner(ownerUserId: string): Promise<void>;
}

function withoutPersonalData(row: CadastroRetentionRow): string | null {
  if (!row.errorMessage) return null;
  let issues: ReturnType<typeof decodeRowIssues>;
  try {
    issues = decodeRowIssues(row.errorMessage);
  } catch {
    const errors = row.errorCode ? [{ field: row.field ?? '', code: row.errorCode, message: ERASED }] : [];
    return encodeRowIssues(errors).errorMessage;
  }
  const scrub = <T extends { code: string; message: string }>(issue: T): T =>
    VALUE_FREE_CODES.has(issue.code) ? issue : { ...issue, message: ERASED };
  return encodeRowIssues(issues.errors.map(scrub), issues.warnings.map(scrub)).errorMessage;
}

export class CadastroImportRetentionService implements ICadastroImportRetentionService {
  constructor(
    private readonly store: ICadastroRetentionStore,
    private readonly storage: { deleteFile(storageKey: string): Promise<void> },
    private readonly log: EventLogger = logger,
  ) {}

  async run(now: Date = new Date()): Promise<CadastroRetentionSummary> {
    const fileBefore = new Date(now.getTime() - CADASTRO_IMPORT_FILE_DAYS * DAY_MS);
    const rowsBefore = new Date(now.getTime() - CADASTRO_IMPORT_PREVIEW_DAYS * DAY_MS);
    const aliveSince = new Date(now.getTime() - CADASTRO_IMPORT_COMMIT_STALE_MS);
    const summary: CadastroRetentionSummary = { files: 0, rows: 0, failedJobIds: [] };

    for (const job of await this.store.listCadastroRetentionJobs({ fileBefore, rowsBefore, aliveSince })) {
      let failed = false;
      // Arquivo e linhas falham separados: um arquivo preso no disco não segura o dado pessoal no banco.
      if (job.storageKey && (job.createdAt < fileBefore || FINISHED.has(job.status))) {
        try {
          await this.removeFile(job);
          summary.files += 1;
        } catch (error) {
          failed = this.report(job.id, error);
        }
      }
      if (job.createdAt < rowsBefore) {
        try {
          summary.rows += await this.purgeRows(job.id, aliveSince);
        } catch (error) {
          failed = this.report(job.id, error);
        }
      }
      if (failed) summary.failedJobIds.push(job.id);
    }
    return summary;
  }

  /**
   * "Resetar sistema": as tabelas vão embora, então não há o que confirmar nem desfazer — o job de cadastro sai inteiro
   * (linhas em cascata). Se o arquivo não sair do disco, o job fica só com a chave, sem dado pessoal, para a rotina.
   */
  async purgeByOwner(ownerUserId: string): Promise<void> {
    for (const job of await this.store.listCadastroJobsOfOwner(ownerUserId)) {
      try {
        if (job.storageKey) await this.storage.deleteFile(job.storageKey);
      } catch (error) {
        this.report(job.id, error);
        await this.purgeRows(job.id);
        continue;
      }
      await this.store.deleteCadastroJob(ownerUserId, job.id);
    }
  }

  /** Fim da confirmação: o arquivo sai já. Se não sair, a confirmação vale do mesmo jeito e a rotina tenta de novo. */
  async releaseFile(job: CadastroRetentionJob): Promise<void> {
    if (!job.storageKey || !FINISHED.has(job.status)) return;
    try {
      await this.removeFile(job);
    } catch (error) {
      this.report(job.id, error);
    }
  }

  /** O arquivo sai antes de a chave ser limpa: queda no meio deixa a chave, e apagar de novo não é erro. */
  private async removeFile(job: CadastroRetentionJob): Promise<void> {
    await this.storage.deleteFile(job.storageKey as string);
    await this.store.clearCadastroStorageKey(job);
  }

  private async purgeRows(jobId: string, aliveSince?: Date): Promise<number> {
    let total = 0;
    for (;;) {
      const rows = await this.store.listCadastroRowsWithPersonalData(jobId, ROWS_PER_PASS, aliveSince);
      const byMessage = new Map<string | null, string[]>();
      for (const row of rows) {
        const message = withoutPersonalData(row);
        byMessage.set(message, [...(byMessage.get(message) ?? []), row.id]);
      }
      let purged = 0;
      for (const [message, ids] of byMessage) purged += await this.store.purgeCadastroRows(ids, message, aliveSince);
      total += purged;
      if (purged === 0) return total;
    }
  }

  /** Só ids e a mensagem do erro: nome, conteúdo e valores do arquivo nunca vão para o log. */
  private report(jobId: string, error: unknown): true {
    const message = error instanceof Error ? error.message : String(error);
    this.log.event('warn', 'job.failed', JOB, { job: JOB, jobIds: [jobId], error: message });
    return true;
  }
}
