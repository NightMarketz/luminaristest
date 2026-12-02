import { DynamicTableService } from './services/dynamic-table.service';

export interface DashboardTablesSsr {
  /** 200 quando a API respondeu; senão, o status HTTP da falha. */
  status: number;
  body: { data?: unknown[] };
}

/**
 * Carga de tabelas do `getServerSideProps` do painel (`pages/dashboard/index.tsx`). Hook não roda no servidor, então
 * a página fala com o serviço por este carregador (dono, chat, 02/12/2026: "Carregador em lib/").
 *
 * Token explícito (o apiClient não lê cookie sem `req`) + Cookie repassado. Falha com status HTTP vira `status` e
 * `body` vazio; falha sem status (rede fora do ar) continua lançando. Redirect, cookie e log ficam na página.
 */
export async function loadDashboardTablesSsr(auth: { token: string; cookie: string }): Promise<DashboardTablesSsr> {
  let body: { data?: unknown[] };
  let status = 200;
  try {
    body = await DynamicTableService.getTablesSsr(auth);
  } catch (err) {
    const errStatus = (err as { status?: unknown } | null)?.status;
    if (typeof errStatus !== 'number') throw err;
    status = errStatus;
    body = {};
  }
  return { status, body };
}
