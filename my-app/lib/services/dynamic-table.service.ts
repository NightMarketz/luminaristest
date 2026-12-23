import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';

interface TableMeta { id: string; name?: string; columns?: unknown[]; [key: string]: unknown }
interface TableListResponse { data: TableMeta[]; success?: boolean; [key: string]: unknown }
interface TableDataResponse { data?: unknown[]; total?: number; page?: number; [key: string]: unknown }
interface RecordResponse { id?: string; [key: string]: unknown }
interface LookupSpec { targetTableId: string; displayField?: string; keys: string[] }
interface LookupResponse { results?: unknown[]; [key: string]: unknown }
interface SidebarResponse { tables?: unknown[]; [key: string]: unknown }

export const DynamicTableService = {
  // --- Table Meta ---
  async getTables(): Promise<TableListResponse> {
    return apiClient.get('/dynamic-tables');
  },
  /**
   * GET /dynamic-tables from `getServerSideProps`: the token parsed from `req.headers.cookie` goes as Bearer
   * and the raw cookie header is forwarded; no toast (there is no window). Rejects with apiClient's
   * `{ ...body, status }` — or the native error when no response arrived.
   */
  async getTablesSsr(auth: { token: string; cookie: string }): Promise<Partial<TableListResponse>> {
    return apiClient.get('/dynamic-tables', { token: auth.token, headers: { Cookie: auth.cookie }, silent: true });
  },
  async getTableById(tableId: string): Promise<TableMeta> {
    return apiClient.get(`/dynamic-tables/${tableId}`);
  },
  async getSubTables(parentId: string): Promise<TableListResponse> {
    return apiClient.get(`/dynamic-tables?parentTableId=${parentId}`);
  },

  // --- Table Data (Records) ---
  async getTableData(tableId: string, queryParams: string = '', options?: { silent?: boolean }): Promise<TableDataResponse> {
    const url = queryParams ? `/dynamic-tables/${tableId}/data?${queryParams}` : `/dynamic-tables/${tableId}/data`;
    return apiClient.get(url, { silent: options?.silent });
  },
  async createRecord(tableId: string, payload: Record<string, unknown>, options?: { successMessage?: string | null; silent?: boolean }): Promise<RecordResponse> {
    const result = await apiClient.post<RecordResponse>(`/dynamic-tables/${tableId}/data`, payload, { silent: options?.silent });
    const msg = options?.successMessage !== undefined
      ? options.successMessage
      : 'Registro criado com sucesso.';
    if (msg) notify(msg, 'success', 'Sucesso');
    return result;
  },
  async updateRecord(tableId: string, recordId: string, payload: Record<string, unknown>, options?: { successMessage?: string | null; silent?: boolean }): Promise<RecordResponse> {
    const result = await apiClient.put<RecordResponse>(`/dynamic-tables/${tableId}/data/${recordId}`, payload, { silent: options?.silent });
    const msg = options?.successMessage !== undefined
      ? options.successMessage
      : 'Registro atualizado com sucesso.';
    if (msg) notify(msg, 'success', 'Sucesso');
    return result;
  },
  async deleteRecord(tableId: string, recordId: string, options?: { successMessage?: string | null; silent?: boolean }): Promise<unknown> {
    const result = await apiClient.delete(`/dynamic-tables/${tableId}/data/${recordId}`, { silent: options?.silent });
    const msg = options?.successMessage !== undefined
      ? options.successMessage
      : 'Registro excluído com sucesso.';
    if (msg) notify(msg, 'success', 'Sucesso');
    return result;
  },
  async deleteRecordsBatch(tableId: string, ids: string[], options?: { successMessage?: string | null }): Promise<{ deleted: number }> {
    const result = await apiClient.post<{ success?: boolean; data?: { deleted?: number } }>(
      `/dynamic-tables/${tableId}/data/batch-delete`,
      { ids },
    );
    const deleted = Number(result?.data?.deleted ?? 0);
    const msg = options?.successMessage !== undefined
      ? options.successMessage
      : `${deleted} registro(s) excluído(s) com sucesso.`;
    if (msg) notify(msg, 'success', 'Sucesso');
    return { deleted };
  },
  // Corpo no contrato do ResolveRelationsDto do servidor: `{ lookups: [{ tableId, recordIds, displayField }] }`.
  async performLookup(payload: LookupSpec | LookupSpec[]): Promise<LookupResponse> {
    const lookups = (Array.isArray(payload) ? payload : [payload]).map((l) => ({
      tableId: l.targetTableId,
      recordIds: l.keys,
      displayField: l.displayField,
    }));
    return apiClient.post('/dynamic-tables/lookup', { lookups });
  },

  // --- Dashboard Specific Layouts ---
  async getSidebar(): Promise<SidebarResponse> {
    return apiClient.get('/dashboard/sidebar');
  },
  /** Reset do sistema: o servidor só roda com a confirmação digitada ("RESETAR"); sem ela responde 400. */
  async deleteSystem(confirm: 'RESETAR'): Promise<unknown> {
    return apiClient.delete('/dashboard/system', { body: JSON.stringify({ confirm }) });
  },
  // --- Generic ---
  async getCustomData(url: string): Promise<unknown> {
    return apiClient.get(url);
  }
};
