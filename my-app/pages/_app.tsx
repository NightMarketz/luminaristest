import "@/styles/globals.css";
import { Navbar } from '../components/layout/Navbar';
import { AuthProvider } from '../lib/context/AuthContext';
import { CurrencyProvider } from '../lib/context/CurrencyContext';
import { DashboardDataProvider } from '../lib/context/DashboardDataContext';
import { appWithTranslation } from 'next-i18next';
import nextI18NextConfig from '../next-i18next.config.js';
import type { AppProps as NextAppProps } from 'next/app';
import ErrorBoundary from '../components/error-boundaries/ErrorBoundary';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { FloatingChatContainer } from '../components/floating-chat';
import { SkipLink } from '../components/layout/SkipLink';
import { ToastProvider } from '../lib/context/ToastContext';
import { ReleaseRequestBanners } from '../features/users/security/ReleaseRequestBanner';

declare global {
  interface Window {
    next?: {
      router?: {
        events?: {
          off: (event: string, handler: () => void) => void;
        };
      };
    };
  }
}

const SESSIONLESS_PAGES = ['/users/login', '/users/signup', '/users/forgot-password', '/users/reset-password'];

// Usando type ao invés de interface vazia
type MyAppProps = NextAppProps;

function MyApp({ Component, pageProps }: MyAppProps) {
  const router = useRouter();

  // Páginas sem sessão: sem barra do topo nem faixas.
  const isAuthPage = SESSIONLESS_PAGES.includes(router.pathname);

  useEffect(() => {
    // No global error suppression — errors must be observable in production
    // via the browser console and monitoring tools.
    // React render errors are handled by ErrorBoundary via componentDidCatch.
  }, []);

  // Check if current route is in the dashboard (CRM/ERP area)
  const isDashboardPage = router.pathname.startsWith('/dashboard');

  return (
    <ToastProvider>
      <ErrorBoundary>
        <AuthProvider>
          <CurrencyProvider>
            <DashboardDataProvider>
              <div className="flex flex-col min-h-screen bg-lumi-light-100 dark:bg-lumi-dark-500 transition-colors duration-300">
                {!isAuthPage && <SkipLink />}
                {!isAuthPage && <Navbar />}
                <main id="main-content" className={!isAuthPage ? 'pt-[64px]' : ''}>
                  {!isAuthPage && <ReleaseRequestBanners />}
                  <Component {...pageProps} />
                </main>
              </div>
              {/* Floating Chat - aparece APENAS no dashboard (CRM/ERP) */}
              {isDashboardPage && <FloatingChatContainer />}
            </DashboardDataProvider>
          </CurrencyProvider>
        </AuthProvider>
      </ErrorBoundary>
    </ToastProvider>
  );
}

export default appWithTranslation(MyApp, nextI18NextConfig);
