import React, { createContext, useState, useContext, useEffect, ReactNode, useCallback, useRef } from 'react';
import { deleteCookie } from 'cookies-next';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import type { SessionRole } from '../../types/Role';
import { SESSION_EXPIRED_EVENT, sessionRenewalSettled } from '../api/sessionExpired';
import { apiFetch } from '../api/session-fetch';
import { notify } from '../notifications/notify';

// Type for the user object stored in context
interface AuthUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: SessionRole;
  locale: string;
  currency: string;
}

// Type for the context value
interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean; // To handle initial auth state check
  login: (userData: AuthUser) => void;
  logout: () => void;
}

// Create the context with a default value
const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOGOUT_FAILED_MESSAGE =
  'Não foi possível sair: o servidor não confirmou e sua sessão continua aberta neste aparelho. Tente de novo.';

// Create the provider component
interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Quem é a sessão do cookie, segundo o servidor; `null` = ninguém (401). O navegador manda o cookie sozinho; a tela não
 * sabe o token. Qualquer outra resposta não diz nada sobre a sessão e lança, como a falta de resposta.
 */
async function requestAuthState(signal: AbortSignal): Promise<AuthUser | null> {
  const response = await apiFetch('/auth/me', { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { data: userData } = await response.json();
  return {
    id: userData.id,
    username: userData.username,
    email: userData.email,
    name: userData.name || '',
    role: userData.role,
    locale: userData.locale || 'en',
    currency: userData.currency || 'BRL',
  };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true); // Start loading
  const router = useRouter();
  const { t } = useTranslation('common');
  const isMountedRef = useRef(true);
  const localeSyncedRef = useRef(false);
  const legacyCookieClearedRef = useRef(false);

  // Check initial auth state (e.g., by calling a /api/me endpoint)
  // This ensures the state is correct even after a page refresh.
  // Cadeia de promises: o estado só é gravado depois da resposta. `isLoading` já nasce ligado para a
  // checagem da montagem, e as revalidações `silent` (troca de rota) nunca mexem nele.
  const checkAuthState = useCallback((options?: { silent?: boolean }) => {
    // `silent` re-validations (on route change) must NOT toggle the global
    // loading gate — otherwise every navigation flashes "Authenticating…" and,
    // combined with the locale-sync redirect, can keep the spinner up forever.
    const silent = options?.silent ?? false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    // Com a troca da própria senha em voo, o cookie novo ainda não chegou: perguntar antes daria 401 à toa.
    return sessionRenewalSettled()
      .then(() => {
        // Backstop: a hung/blocked request must never leave the UI stuck on
        // "Authenticating…". Abort after 8s so `finally` always resolves isLoading.
        const controller = new AbortController();
        timeout = setTimeout(() => controller.abort(), 8000);
        return requestAuthState(controller.signal);
      })
      .then((next) => {
        if (!isMountedRef.current) return;
        setUser(next);
        // Limpeza do cookie antigo, legível por script (sai no PR-5). Só depois do 200: quem chegou só com ele recebeu o
        // cookie novo no `Set-Cookie` desta resposta, que o navegador já gravou.
        if (next && !legacyCookieClearedRef.current) {
          legacyCookieClearedRef.current = true;
          deleteCookie('auth_token', { path: '/' });
        }
      })
      .catch((error: unknown) => {
        // Sem resposta sobre a sessão, nada muda: quem estava dentro continua, e na montagem o usuário já nasce vazio.
        console.error("Failed to fetch auth state:", error);
      })
      .finally(() => {
        clearTimeout(timeout);
        // Unconditional: the initial check MUST resolve or the UI sticks on
        // "Authenticating…". Silent re-checks never touched isLoading, so leave it.
        if (!silent) setIsLoading(false);
      });
  }, []);

  // Verificar o estado de autenticação ao montar o componente
  useEffect(() => {
    isMountedRef.current = true;
    checkAuthState();
    return () => {
      isMountedRef.current = false;
    };
  }, [checkAuthState]);

  // 401 numa chamada do apiClient: confirma uma vez no `/auth/me` antes de declarar a sessão expirada, porque o 401 de um
  // pedido em voo pode ser do cookie de antes da troca de senha. Vários 401 juntos dão uma confirmação só; o 401 do
  // próprio `/auth/me` não passa pelo apiClient, então não há laço. Sem resposta do servidor, nada muda.
  useEffect(() => {
    let confirming = false;
    const handleSessionExpired = async () => {
      if (confirming) return;
      confirming = true;
      try {
        await sessionRenewalSettled();
        const response = await apiFetch('/auth/me', { signal: AbortSignal.timeout(8000) });
        if (response.status === 401 && isMountedRef.current) setUser(null);
      } catch (error) {
        console.error('Failed to confirm the session:', error);
      } finally {
        confirming = false;
      }
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  // Sync Next.js locale with the user's saved preference.
  // Guarded so it attempts the replace ONCE per mismatch — `router.replace` with a
  // locale that doesn't actually switch (no-op) would otherwise loop forever
  // (replace → routeChangeComplete → re-render → replace → …), keeping the UI busy.
  useEffect(() => {
    if (!user?.locale || user.locale === router.locale) {
      localeSyncedRef.current = false;
      return;
    }
    if (localeSyncedRef.current) return;
    localeSyncedRef.current = true;
    router.replace(router.asPath, router.asPath, { locale: user.locale });
  }, [user?.locale, router]);

  // Verificar o estado de autenticação quando a rota mudar
  useEffect(() => {
    const handleRouteChange = () => {
      // Re-validate silently — never re-trigger the global "Authenticating…" gate
      // on navigation (that, plus locale-sync, was the perpetual-spinner bug).
      checkAuthState({ silent: true });
    };

    router.events.on('routeChangeComplete', handleRouteChange);
    return () => {
      router.events.off('routeChangeComplete', handleRouteChange);
    };
  }, [router.events, checkAuthState]);

  const login = (userData: AuthUser) => {
    setUser(userData);
    // Redirect is handled by the login page itself after calling this
  };

  // Só o servidor apaga o cookie de sessão (o script não o alcança). Sem a confirmação dele a sessão pode continuar
  // aberta, então a tela avisa e não finge que saiu. 401 só vale como sessão encerrada
  // depois de o `/auth/me` confirmar, como no aviso de sessão expirada.
  const logout = async () => {
    try {
      const response = await apiFetch('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(8000) });
      if (!response.ok && response.status !== 401) throw new Error(`HTTP ${response.status}`);
      if (response.status === 401) {
        await sessionRenewalSettled();
        if (await requestAuthState(AbortSignal.timeout(8000))) throw new Error('HTTP 401 com a sessão ainda aberta');
      }
    } catch (error) {
      console.error('Logout API call failed:', error);
      notify(t('logoutFailedMessage', { defaultValue: LOGOUT_FAILED_MESSAGE }), 'error');
      return;
    }
    setUser(null);
    // Redirect to login after state is updated
    router.push('/users/login');
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Custom hook to use the auth context
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
} 