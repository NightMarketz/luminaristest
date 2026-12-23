import { useRouter } from 'next/router';
import { getCookie, deleteCookie } from 'cookies-next';
import { useAuth } from '../../lib/context/AuthContext';
import type { IDynamicTable } from '../../features/dashboard/components/shared/dynamic-tables.client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLatestRef } from '../../lib/hooks/useLatestRef';
import { DynamicTableService } from '../../lib/services/dynamic-table.service';
import { DashboardSidebar } from '../../features/dashboard/DashboardSidebar';
import dynamic from 'next/dynamic';
import { isNavigable } from '../../features/dashboard/category-views/shared/utils/presentationUtils';
import DashboardOverview from '../../features/dashboard/components/DashboardOverview';
import { GetServerSideProps } from 'next';
import { useDevSeed } from '../../features/dev/hooks/useDevSeed';
import { notify } from '../../lib/notifications/notify';
import { wasNotified } from '../../lib/notifications/notified';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useTranslation } from 'next-i18next';
import Head from 'next/head';

const subscribeNever = () => () => { };

function readEnableDevSeed(): boolean {
  let enabled = process.env.NEXT_PUBLIC_ENABLE_DEV_SEED === 'true';
  try {
    if (new URL(window.location.href).searchParams.get('devSeed') === '1') enabled = true;
    if (window.localStorage.getItem('enable_dev_seed') === 'true') enabled = true;
  } catch { }
  return enabled;
}

function ViewLoading() {
  const { t } = useTranslation('common');
  return <div className="p-4 text-gray-500 dark:text-gray-400">{t('dashboardViewLoading', 'Carregando...')}</div>;
}

const PeopleView = dynamic(
  () => import('../../features/dashboard/category-views/people/PeopleView').then(m => ({ default: m.PeopleView })),
  { ssr: false, loading: ViewLoading }
);
const PlanningView = dynamic(
  () => import('../../features/dashboard/category-views/planning/PlanningView'),
  { ssr: false, loading: ViewLoading }
);
const KanbanView = dynamic(
  () => import('../../features/dashboard/category-views/kanban/KanbanView'),
  { ssr: false, loading: ViewLoading }
);
const InternalProductsView = dynamic(
  () => import('../../features/dashboard/category-views/products/InternalProductsView'),
  { ssr: false, loading: ViewLoading }
);
const ServicesView = dynamic(
  () => import('../../features/dashboard/category-views/services/ServicesView'),
  { ssr: false, loading: ViewLoading }
);
const InventoryView = dynamic(
  () => import('../../features/dashboard/category-views/inventory/InventoryView'),
  { ssr: false, loading: ViewLoading }
);
const FinanceView = dynamic(
  () => import('../../features/dashboard/category-views/finance/FinanceView'),
  { ssr: false, loading: ViewLoading }
);
// Usar o novo CategoryView (Tabbed) para visualizações genéricas
const GenericTabbedView = dynamic(
  () => import('../../features/dashboard/category-views/shared/GenericTabbedView'),
  { ssr: false, loading: ViewLoading }
);

interface DashboardPageProps {
  allTables: IDynamicTable[];
  /** Status HTTP (>= 400, fora 401/403) da carga SSR das tabelas: mostra o erro com "tentar de novo" em vez de mandar ao login. */
  loadError?: number;
}

function DashboardLoadError() {
  const { t } = useTranslation('common');
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">
        {t('errorLoading', 'Error loading.')}
      </p>
      <button
        type="button"
        onClick={() => void router.replace(router.asPath)}
        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700"
      >
        {t('try_again', 'Try again')}
      </button>
    </div>
  );
}

export default function DashboardPageEntry(props: DashboardPageProps) {
  return props.loadError ? <DashboardLoadError /> : <DashboardPage allTables={props.allTables} />;
}

function DashboardPage({ allTables }: DashboardPageProps) {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const { t } = useTranslation('common');
  const tRef = useLatestRef(t);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // `?category=` escolhe a categoria quando a rota fica pronta ou o parâmetro muda (ajuste no render, sem efeito).
  const categoryFromQuery = router.isReady && typeof router.query.category === 'string' && router.query.category
    ? router.query.category
    : null;
  const [categoryFromQuerySeen, setCategoryFromQuerySeen] = useState<string | null>(null);
  if (categoryFromQuery !== categoryFromQuerySeen) {
    setCategoryFromQuerySeen(categoryFromQuery);
    if (categoryFromQuery !== null) setSelectedCategory(categoryFromQuery);
  }
  const [tables, setTables] = useState<IDynamicTable[]>(allTables || []);
  const [seeding, setSeeding] = useState(false);
  // Decide se o botão de seed deve aparecer sem precisar rebuild. `false` no servidor e na hidratação, o valor lido
  // do ambiente/URL/localStorage depois dela (mesmo instante em que o efeito antigo gravava o estado).
  const runDevSeed = useDevSeed();
  const enableDevSeed = useSyncExternalStore(subscribeNever, readEnableDevSeed, () => false);
  useEffect(function rememberDevSeedFlag() {
    try {
      if (new URL(window.location.href).searchParams.get('devSeed') === '1') {
        window.localStorage.setItem('enable_dev_seed', 'true');
      }
    } catch { }
  }, []);

  // Optional auto-run seed once per session when enabled
  useEffect(() => {
    const autorun = (process.env.NEXT_PUBLIC_ENABLE_DEV_SEED_AUTORUN === 'true') && enableDevSeed;
    if (!autorun || seeding) return;
    if (!user || !tables || tables.length === 0) return;
    if (typeof window === 'undefined') return;
    if (window.sessionStorage.getItem('dev_seed_ran') === '1') return;
    (async () => {
      try {
        setSeeding(true);
        await runDevSeed(tables, () => { });
        window.sessionStorage.setItem('dev_seed_ran', '1');
        const j = await DynamicTableService.getTables().catch(() => null); // falha já notificada pelo apiClient; o painel mantém as tabelas
        if (Array.isArray(j?.data)) setTables(j.data as unknown as IDynamicTable[]);
      } catch (e: unknown) {
        console.error('Seed failed:', e);
        if (!wasNotified(e)) notify(e instanceof Error ? e.message : String(e), 'error', tRef.current('seedFailed'));
      } finally {
        setSeeding(false);
      }
    })();
  }, [user, tables, seeding, enableDevSeed, tRef, runDevSeed]);

  useEffect(() => {
    async function fetchTables() {
      try {
        if (!user) return;
        const body = await DynamicTableService.getTables();
        if (Array.isArray(body?.data)) {
          setTables(body.data as unknown as IDynamicTable[]);
        }
      } catch { }
    }
    fetchTables();
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/users/login');
    }
  }, [user, authLoading, router]);

  // The legacy "leads" category view was replaced by the canonical /crm module.
  // The island was deleted; the sidebar entry now lands on the new CRM.
  useEffect(() => {
    if (selectedCategory?.toLowerCase() === 'leads') {
      router.replace('/crm');
    }
  }, [selectedCategory, router]);

  const filteredTables = selectedCategory
    ? tables.filter(table => table.category === selectedCategory)
    : [];

  function handleSelectCategory(category: string | null) {
    setSelectedCategory(category);
  }

  if (authLoading) {
    return (
      <div className="flex h-[calc(100vh-60px)] items-center justify-center">
        <p className="text-lg text-gray-500 dark:text-gray-400">{t('loading')}...</p>
      </div>
    );
  }

  const renderByCategory = (categoryKey: string, filtered: IDynamicTable[], all: IDynamicTable[]) => {
    switch (categoryKey) {
      case 'people':
        return <PeopleView tables={all} />;
      case 'planning': {
        const planningTables = all.filter(table => table.category === 'planning');
        return <PlanningView tables={planningTables} />;
      }
      case 'kanban':
        return <KanbanView tables={all} />;
      case 'products':
        return <InternalProductsView tables={all} />;
      case 'services':
        return <ServicesView tables={filtered} />;
      case 'inventory':
        return <InventoryView tables={all} />;
      case 'finance':
        return <FinanceView tables={all} />;
      default:
        return null;
    }
  };

  function renderContent() {
    if (!selectedCategory) {
      return <DashboardOverview onSelectCategory={handleSelectCategory} />;
    }

    // 'leads' redirects to /crm (effect above) — show the loader meanwhile.
    if (selectedCategory.toLowerCase() === 'leads') {
      return <ViewLoading />;
    }

    if (selectedCategory && filteredTables.length === 0) {
      return (
        <div className="text-center py-10">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">{t('emptyCategoryTitle')}</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{t('emptyCategoryMessage')}</p>
        </div>
      );
    }

    const rendered = renderByCategory(selectedCategory.toLowerCase(), filteredTables, tables);
    if (rendered) return rendered;

    // Default Fallback: Use Standard Tabbed View for any category not explicitly handled above
    // (Commercial, Marketing, Business, Administrative, etc.)
    // Filter out embedded and system tables — only standalone tables are navigable.
    return (
      <GenericTabbedView
        tables={filteredTables.filter(isNavigable)}
        title={t('tablesInCategory', { category: selectedCategory })}
        description={t('tablesInCategoryDesc')}
      />
    );
  }

  return (
    <>
      <Head>
        <title>{t('appName')} - Dashboard</title>
      </Head>
      <div className="flex h-[calc(100vh-60px)] overflow-hidden bg-neutral-50 dark:bg-neutral-950">
        <DashboardSidebar
          onSelectCategory={handleSelectCategory}
          selectedCategory={selectedCategory}
          enableDevSeed={enableDevSeed}
          seeding={seeding}
          onSeed={async () => {
            try {
              setSeeding(true);
              await runDevSeed(tables, () => { });
              const j = await DynamicTableService.getTables().catch(() => null); // falha já notificada pelo apiClient; o painel mantém as tabelas
              if (Array.isArray(j?.data)) setTables(j.data as unknown as IDynamicTable[]);
            } catch (e: unknown) {
              console.error('Manual seed failed:', e);
              if (!wasNotified(e)) notify(e instanceof Error ? e.message : String(e), 'error', t('seedFailed'));
            } finally {
              setSeeding(false);
            }
          }}
          seedingText={t('seeding')}
          seedDataText={t('seedData')}
        />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {renderContent()}
          </div>
        </div>
      </div>
    </>
  );
}


export const getServerSideProps: GetServerSideProps = async (context) => {
  const { req, res } = context;
  const locale = context.locale || 'pt';

  // Extract token directly from raw cookie header to avoid getCookie returning an object
  let token: string | undefined;
  const cookieHeader = req.headers.cookie || '';
  const cookies = cookieHeader.split(';').map(c => c.trim());
  const authCookie = cookies.find(c => c.startsWith('auth_token='));
  if (authCookie) {
    token = decodeURIComponent(authCookie.split('=')[1] || '').trim();
    // Strip quotes if present
    if (token.startsWith('"') && token.endsWith('"')) {
      token = token.substring(1, token.length - 1);
    }
    if (!token) token = undefined;
  }

  console.log('[Dashboard SSR] Checking auth status...', { hasToken: !!token, tokenLength: token?.length });

  const translations = await serverSideTranslations(locale, [
    'common',
    'database',
    'inventory_view',
    'products_view',
    'finance_view',
    // FE-INCR-DFE PR-2: o detalhe da venda monta a emissão de NFS-e (features/accounting/components/dfe, chaves `dfe.*`)
    'accounting',
    'analytics',
    'chatMessages'
  ]);

  if (!token) {
    console.log('[Dashboard SSR] No token found, redirecting to login');
    return {
      redirect: {
        destination: `/users/login`,
        permanent: false,
      },
    };
  }

  console.log('[Dashboard SSR] Validating token...');

  // Token explícito (o apiClient não lê cookie sem `req`) + Cookie repassado; rede fora do ar continua lançando.
  let body: { data?: unknown[] };
  let status = 200;
  try {
    body = await DynamicTableService.getTablesSsr({ token, cookie: req.headers.cookie || '' });
  } catch (err) {
    const errStatus = (err as { status?: unknown } | null)?.status;
    if (typeof errStatus !== 'number') throw err;
    status = errStatus;
    body = {};
  }

  console.log('[Dashboard SSR] API response status:', status);

  if (status === 401 || status === 403) {
    console.log('[Dashboard SSR] Auth failed (401/403), deleting cookie and redirecting');
    deleteCookie('auth_token', { req, res });
    return {
      redirect: {
        destination: `/users/login`,
        permanent: false,
      },
    };
  }

  if (status >= 400) {
    // Sessão válida + API com erro (5xx, 404...): redirecionar ao login só devolvia o usuário logado para "/" e
    // escondia o erro. A página mostra a falha com "tentar de novo".
    console.log('[Dashboard SSR] API request failed (not ok), rendering error state');
    return {
      props: {
        allTables: [],
        loadError: status,
        ...translations,
      },
    };
  }

  const tables = body.data || [];

  console.log('[Dashboard SSR] Found tables count:', tables.length);

  if (!tables || tables.length === 0) {
    console.log('[Dashboard SSR] No tables, redirecting to setup');
    return {
      redirect: {
        destination: `/dashboard/setup`,
        permanent: false,
      },
    };
  }

  console.log('[Dashboard SSR] Auth success, rendering dashboard');
  return {
    props: {
      allTables: tables,
      ...translations,
    },
  };
};
