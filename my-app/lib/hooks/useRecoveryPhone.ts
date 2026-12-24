import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { AuthService } from '../services/auth.service';
import { resolveErrorMessage } from '../utils/error-handler';
import { useLatestRef } from './useLatestRef';

/**
 * Telefone de recuperação de quem já tem conta (BE-INCR-RECUPERAR-SENHA, item 36): o portão que o `withAuth` usa e o
 * formulário da página que pede o número. Quem é perguntado é decisão do servidor (funcionário nunca).
 */
export const RECOVERY_PHONE_PATH = '/users/recovery-phone';
const STATE_TIMEOUT_MS = 8000;
/** Contas que o servidor já disse não precisar de telefone: número registrado não volta a faltar. Só memória. */
const phoneNotRequired = new Set<string>();

/**
 * Leva à página quem precisa informar o telefone. A tela abre sem esperar a resposta: consulta que falha ou demora não
 * prende ninguém. `userId` ausente = esta tela não pergunta.
 */
export function useRecoveryPhoneGate(userId: string | undefined): void {
  const router = useRouter();
  const routerRef = useLatestRef(router);

  useEffect(() => {
    if (!userId || phoneNotRequired.has(userId) || routerRef.current.pathname === RECOVERY_PHONE_PATH) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), STATE_TIMEOUT_MS);
    let left = false;
    const ask = async () => {
      try {
        const state = await AuthService.getRecoveryState(controller.signal);
        if (left) return;
        if (!state.phoneRequired) phoneNotRequired.add(userId);
        else routerRef.current.replace({ pathname: RECOVERY_PHONE_PATH, query: { next: routerRef.current.asPath } });
      } catch {
        // sem resposta, a pessoa fica onde está
      } finally {
        clearTimeout(timeout);
      }
    };
    void ask();
    return () => {
      left = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [userId, router.pathname, routerRef]);
}

/** Só caminho desta aplicação. Barra invertida e caractere de controle o navegador transforma em outro endereço. */
function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !/^\/(?!\/)[^\\\u0000-\u001f]*$/.test(next)) return '/';
  return next.split('?')[0] === RECOVERY_PHONE_PATH ? '/' : next;
}

export type RecoveryPhoneField = 'phone' | 'currentPassword' | 'form';

export function useRecoveryPhoneForm() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const next = safeNext(router.query.next);
  const [status, setStatus] = useState<'loading' | 'loadError' | 'form'>('loading');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState<{ field: RecoveryPhoneField; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const routerRef = useLatestRef(router);
  const leave = useCallback(() => void routerRef.current.replace(next), [next, routerRef]);

  const load = useCallback(() => {
    AuthService.getRecoveryState()
      .then((state) => (state.phoneRequired ? setStatus('form') : leave()))
      .catch(() => setStatus('loadError'));
  }, [leave]);

  // `isReady`: antes dele o `next` da URL ainda não chegou.
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, load]);

  const retry = () => {
    setStatus('loading');
    load();
  };

  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    setError(null);
    try {
      await AuthService.registerRecoveryPhone({ phone, currentPassword });
      leave();
      return; // fica travado até a página sair
    } catch (err) {
      const { code } = err as { code?: string };
      if (code === 'PHONE_ALREADY_SET') {
        leave();
        return;
      }
      if (code === 'PHONE_INVALID') setError({ field: 'phone', text: t('recoveryPhone.invalid') });
      else if (code === 'CURRENT_PASSWORD_INVALID') {
        setError({ field: 'currentPassword', text: t('recoveryPhone.wrongPassword') });
      } else setError({ field: 'form', text: resolveErrorMessage(err, t) });
    }
    sending.current = false;
    setSaving(false);
  };

  return { status, retry, phone, setPhone, currentPassword, setCurrentPassword, error, saving, submit };
}
