/**
 * Importação de clientes, produtos e serviços por planilha (`/cadastro-imports/:unitId`). Toda chamada é `silent`: quem
 * mostra o erro é o assistente, dentro dele (nada de aviso global, que sairia do contexto da linha).
 */
import { apiClient } from '../api/api-client';
import { multipartStreamDownload, postMultipart } from './multipart';
import type {
  CadastroImportFormat, CadastroImportJob, CadastroImportKind, CadastroImportMode, CadastroImportPage,
  CadastroImportRow, CadastroImportRowStatus, CadastroImportUploadResult,
} from './cadastroImport.types';
import type { UndoCadastroImportInput } from '../../types/contracts/integration/CadastroImportDto.gen';

interface Envelope<T> {
  success: boolean;
  data: T;
}

export const CADASTRO_HISTORY_LIMIT = 20;
export const CADASTRO_ROWS_LIMIT = 200;

const base = (unitId: string) => `/cadastro-imports/${encodeURIComponent(unitId)}`;
const jobPath = (unitId: string, jobId: string) => `${base(unitId)}/jobs/${encodeURIComponent(jobId)}`;
const SILENT = { silent: true };

export const cadastroImportService = {
  downloadTemplate(unitId: string, kind: CadastroImportKind, format: CadastroImportFormat, fileName: string) {
    return multipartStreamDownload(`${base(unitId)}/templates/${kind}?format=${format}`, fileName);
  },

  upload(unitId: string, file: File, kind: CadastroImportKind, mode: CadastroImportMode, force: boolean, date?: string) {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('mode', mode);
    form.append('force', String(force));
    // Dia do estoque: só o `IMPORT_STOCK` manda (os outros tipos recusam o campo).
    if (date) form.append('date', date);
    return postMultipart<CadastroImportUploadResult>(base(unitId), form);
  },

  async listJobs(unitId: string, kind: CadastroImportKind, page: number) {
    const res = await apiClient.get<Envelope<CadastroImportPage<CadastroImportJob>>>(
      `${base(unitId)}/jobs?kind=${kind}&page=${page}&limit=${CADASTRO_HISTORY_LIMIT}`, SILENT);
    return res.data;
  },

  async getJob(unitId: string, jobId: string) {
    return (await apiClient.get<Envelope<CadastroImportJob>>(jobPath(unitId, jobId), SILENT)).data;
  },

  /** Todas as linhas, página a página: o filtro "só avisos" não existe no servidor. */
  async listAllRows(unitId: string, jobId: string, status?: CadastroImportRowStatus): Promise<CadastroImportRow[]> {
    const rows: CadastroImportRow[] = [];
    for (let page = 1; ; page += 1) {
      const query = `${status ? `status=${status}&` : ''}page=${page}&limit=${CADASTRO_ROWS_LIMIT}`;
      const res = await apiClient.get<Envelope<CadastroImportPage<CadastroImportRow>>>(
        `${jobPath(unitId, jobId)}/rows?${query}`, SILENT);
      rows.push(...res.data.items);
      if (res.data.items.length === 0 || rows.length >= res.data.total) return rows;
    }
  },

  downloadErrors(unitId: string, jobId: string, format: CadastroImportFormat, fileName: string) {
    return multipartStreamDownload(`${jobPath(unitId, jobId)}/errors?format=${format}`, fileName);
  },

  /** Grava o próximo lote; chamar até `remaining` zerar. */
  async commit(unitId: string, jobId: string) {
    return (await apiClient.post<Envelope<CadastroImportJob>>(`${jobPath(unitId, jobId)}/commit`, {}, SILENT)).data;
  },

  /** `reversalDate`: dia do estorno, quando há ajuste de estoque a estornar. */
  async undo(unitId: string, jobId: string, reversalDate?: string) {
    const body: UndoCadastroImportInput = reversalDate ? { reversalDate } : {};
    return (await apiClient.post<Envelope<CadastroImportJob>>(`${jobPath(unitId, jobId)}/undo`, body, SILENT)).data;
  },
};
