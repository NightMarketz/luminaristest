import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { AuthService } from '../services/auth.service';
import { useLatestRef } from './useLatestRef';

/**
 * Telas públicas da recuperação de senha (BE-INCR-RECUPERAR-SENHA, itens 26 a 30): pedir o link e escolher a senha
 * nova. O segredo do link vive só na memória desta tela: nunca em estado do roteador, storage ou log.
 */

/** A regra do `PasswordSchema` do servidor; o servidor continua sendo quem decide. */
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/;

type ApiFailure = { status?: number; code?: string; error?: { fieldErrors?: Record<string, string[] | undefined> } };

/** Falha que não é de um campo. Sem `status` = não houve resposta. */
function formFailure(status: number | undefined): 'network' | 'tooMany' | 'failed' {
  if (status === undefined) return 'network';
  return status === 429 ? 'tooMany' : 'failed';
}

export type ForgotPasswordError = { field: 'loginId' | 'form'; text: string };

export function useForgotPasswordForm() {
  const { t } = useTranslation('common');
  const [loginId, setLoginId] = useState('');
  const [error, setError] = useState<ForgotPasswordError | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);

  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (inFlight.current) return;
    const typed = loginId.trim();
    if (!typed) return setError({ field: 'loginId', text: t('passwordRecovery.loginIdRequired') });
    inFlight.current = true;
    setSending(true);
    setError(null);
    try {
      await AuthService.requestPasswordReset({ loginId: typed });
      setSent(true);
    } catch (err) {
      const { status } = err as ApiFailure;
      setError(
        status === 400
          ? { field: 'loginId', text: t('passwordRecovery.loginIdInvalid') }
          : { field: 'form', text: t(`passwordRecovery.${formFailure(status)}`) },
      );
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const change = (value: string) => {
    setLoginId(value);
    setError(null);
  };

  return { loginId, setLoginId: change, error, sending, sent, submit };
}

export type ResetPasswordError = { field: 'newPassword' | 'confirmation' | 'form'; text: string };
export type ResetLinkState = 'reading' | 'ready' | 'invalid' | 'done';

/** Lê o `#t=` e o tira da barra na hora. `null` = o endereço não trazia segredo. */
function takeSecretFromAddress(): string | null {
  const { hash, pathname, search } = window.location;
  if (!hash) return null;
  window.history.replaceState(window.history.state, '', pathname + search);
  return new URLSearchParams(hash.slice(1)).get('t');
}

export function useResetPasswordForm() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const routerRef = useLatestRef(router);
  const secret = useRef<string | null>(null);
  const [link, setLink] = useState<ResetLinkState>('reading');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<ResetPasswordError | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const read = () => {
      const found = takeSecretFromAddress();
      if (found) secret.current = found;
      // A segunda montagem do modo estrito já não acha o `#`: vale o que foi guardado.
      setLink(secret.current ? 'ready' : 'invalid');
    };
    read();
    // Outro link colado na mesma aba muda só o `#`: a página não recarrega.
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  // O roteador guarda o endereço com o `#`, e o seletor de idioma o poria de volta na barra.
  useEffect(() => {
    if (!router.isReady || !router.asPath.includes('#')) return;
    void routerRef.current.replace(routerRef.current.pathname, undefined, { shallow: true, scroll: false });
  }, [router.isReady, router.asPath, routerRef]);

  const dropLink = (state: 'invalid' | 'done') => {
    secret.current = null;
    setNewPassword('');
    setConfirmation('');
    setLink(state);
  };

  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const token = secret.current;
    if (inFlight.current || !token) return;
    if (!PASSWORD_RULE.test(newPassword)) {
      const key = newPassword.length < 6 ? 'passwordTooShort' : 'passwordComplexity';
      return setError({ field: 'newPassword', text: t(key) });
    }
    if (newPassword !== confirmation) {
      return setError({ field: 'confirmation', text: t('passwordRecovery.mismatch') });
    }
    inFlight.current = true;
    setSending(true);
    setError(null);
    try {
      await AuthService.confirmPasswordReset({ token, newPassword });
      dropLink('done');
    } catch (err) {
      const { status, code, error: body } = err as ApiFailure;
      // Link que não vale vem com código; senha recusada vem como erro de campo, sem código.
      if (code === 'password_reset_invalid' || body?.fieldErrors?.token) dropLink('invalid');
      else if (body?.fieldErrors?.newPassword) {
        setError({ field: 'newPassword', text: t('passwordComplexity') });
      } else setError({ field: 'form', text: t(`passwordRecovery.${formFailure(status)}`) });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setError(null);
  };

  return {
    link,
    newPassword,
    setNewPassword: change(setNewPassword),
    confirmation,
    setConfirmation: change(setConfirmation),
    error,
    sending,
    submit,
  };
}
