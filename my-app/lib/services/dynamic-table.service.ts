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
  async deleteRecord(tableId: string, recordId: string, options?: { successMessage?: string | null }): Promise<unknown> {
    const result = await apiClient.delete(`/dynamic-tables/${tableId}/data/${recordId}`);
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
  async deleteSystem(): Promise<unknown> {
    return apiClient.delete('/dashboard/system');
  },
  // --- Generic ---
  async getCustomData(url: string): Promise<unknown> {
    return apiClient.get(url);
  }
};

export interface DynamicRow {
  id: string;
  data: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

// The dynamic-tables API caps a page at 200 rows and defaults to 50. Without
// pagination, views silently truncate at 50 records — wrong KPIs/board counts
// once a table has volume. fetchAllRows pulls every page. Single source shared
// by CRM (features/crm) and the dashboard (features/dashboard).
export const PAGE_SIZE = 200;
export const MAX_PAGES = 1000;

/**
 * Fetches ALL rows of a dynamic table, paginating past the API's default/cap page size.
 * A page that fails rejects the whole call (BRD F-73.2): an empty or cut list would look like real data.
 */
export async function fetchAllRows(tableId: string): Promise<DynamicRow[]> {
  const first = await DynamicTableService.getTableData(tableId, `page=1&limit=${PAGE_SIZE}`);
  const rows: DynamicRow[] = Array.isArray(first?.data) ? (first.data as DynamicRow[]) : [];
  const totalPages = Number(first?.totalPages ?? 1);
  const lastPage = Math.min(totalPages, MAX_PAGES);
  for (let page = 2; page <= lastPage; page++) {
    const next = await DynamicTableService.getTableData(tableId, `page=${page}&limit=${PAGE_SIZE}`);
    if (Array.isArray(next?.data)) rows.push(...(next.data as DynamicRow[]));
  }
  return rows;
}
