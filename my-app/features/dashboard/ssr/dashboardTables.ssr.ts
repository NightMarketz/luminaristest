import type { GetServerSidePropsContext } from 'next';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

/**
 * Carregador de servidor do painel (Contrato §3, emenda de 02/12/2026; BRIEF FE-VIEW-VIA-HOOK §5.4, item F1-4;
 * dono, chat, 02/12/2026: "Ratifico o F-VH-8").
 *
 * Só o `getServerSideProps` de `pages/dashboard/index.tsx` chama. Recebe o `req` (que não existe no navegador),
 * lê o `auth_token` do cabeçalho `cookie`, pergunta as tabelas ao serviço e devolve o desfecho. Redirecionar,
 * apagar o cookie e montar as `props` continuam na página.
 */
export type DashboardTablesSsr =
  | { kind: 'no-token' } // sem cookie auth_token (ou vazio)
  | { kind: 'unauthorized' } // serviço respondeu 401 ou 403
  | { kind: 'error'; status: number } // outro status >= 400
  | { kind: 'empty' } // sem tabelas
  | { kind: 'ok'; tables: unknown[] }; // o mesmo valor que vai em `allTables`

export async function loadDashboardTables(req: GetServerSidePropsContext['req']): Promise<DashboardTablesSsr> {
  // Extract token directly from raw cookie header to avoid getCookie returning an object
  let token: string | undefined;
  const cookieHeader = req.headers.cookie || '';
  const cookies = cookieHeader.split(';').map((c) => c.trim());
  const authCookie = cookies.find((c) => c.startsWith('auth_token='));
  if (authCookie) {
    token = decodeURIComponent(authCookie.split('=')[1] || '').trim();
    // Strip quotes if present
    if (token.startsWith('"') && token.endsWith('"')) {
      token = token.substring(1, token.length - 1);
    }
    if (!token) token = undefined;
  }

  console.log('[Dashboard SSR] Checking auth status...', { hasToken: !!token, tokenLength: token?.length });

  if (!token) return { kind: 'no-token' };

  console.log('[Dashboard SSR] Validating token...');

  // Token explícito (o apiClient não lê cookie sem `req`) + Cookie repassado; rede fora do ar continua lançando.
  let body: { data?: unknown[] };
  let status = 200;
  try {
    body = await DynamicTableService.getTablesSsr({ token, cookie: cookieHeader });
  } catch (err) {
    const errStatus = (err as { status?: unknown } | null)?.status;
    if (typeof errStatus !== 'number') throw err;
    status = errStatus;
    body = {};
  }

  console.log('[Dashboard SSR] API response status:', status);

  if (status === 401 || status === 403) return { kind: 'unauthorized' };
  if (status >= 400) return { kind: 'error', status };

  const tables = body.data || [];

  console.log('[Dashboard SSR] Found tables count:', tables.length);

  if (tables.length === 0) return { kind: 'empty' };
  return { kind: 'ok', tables };
}
