import React, { useEffect, useRef } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import type { GetServerSideProps } from 'next';
import { FiAlertCircle, FiLock } from 'react-icons/fi';
import { AuthSplitLayout } from '../../components/layout/AuthSplitLayout';
import { useResetPasswordForm } from '../../lib/hooks/usePasswordReset';

export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? 'en', ['common'])),
  },
});

const PRIMARY =
  'w-full flex justify-center items-center py-4 px-6 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-base font-bold rounded-2xl hover:bg-slate-800 dark:hover:bg-slate-100 focus:ring-4 focus:ring-blue-500/20 transition-all aria-disabled:opacity-50 shadow-xl shadow-slate-900/10 dark:shadow-none';
const TITLE = 'text-xl font-bold text-slate-900 dark:text-white outline-none';

export default function ResetPasswordPage() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const { link, newPassword, setNewPassword, confirmation, setConfirmation, error, sending, submit } =
    useResetPasswordForm();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (link === 'ready') passwordRef.current?.focus();
    if (link === 'invalid' || link === 'done') titleRef.current?.focus();
  }, [link]);
  useEffect(() => {
    if (!error) return;
    const target = { newPassword: passwordRef, confirmation: confirmationRef, form: buttonRef }[error.field];
    target.current?.focus();
  }, [error]);

  // Carga completa: com uma sessão antiga ainda no contexto, a tela de login mandaria a pessoa para `/`.
  const goToLogin = () => {
    const prefix = router.locale && router.locale !== router.defaultLocale ? `/${router.locale}` : '';
    window.location.assign(`${prefix}/users/login`);
  };

  const field = (
    name: 'newPassword' | 'confirmation',
    ref: React.RefObject<HTMLInputElement | null>,
    value: string,
    onChange: (value: string) => void,
    hintId?: string,
  ) => {
    const text = error?.field === name ? error.text : null;
    const describedBy = [hintId, text ? `${name}-error` : undefined].filter(Boolean).join(' ') || undefined;
    return (
      <div className="group">
        <label htmlFor={name} className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 group-focus-within:text-blue-600 transition-colors">
          {t(`passwordRecovery.${name}Label`)}
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-500 transition-colors">
            <FiLock size={20} />
          </div>
          <input
            ref={ref}
            id={name}
            name={name}
            type="password"
            autoComplete="new-password"
            required
            data-own-style
            aria-invalid={!!text}
            aria-describedby={describedBy}
            className="block w-full pl-16 pr-4 py-4 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-slate-900 dark:text-white rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
            placeholder="••••••••"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
        {hintId && (
          <p id={hintId} className="mt-1.5 text-[11px] text-slate-500 leading-tight">
            {t('passwordRecovery.rule')}
          </p>
        )}
        {text && (
          <p id={`${name}-error`} role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
            {text}
          </p>
        )}
      </div>
    );
  };

  return (
    <AuthSplitLayout title={t('passwordRecovery.resetTitle')} subtitle={t('passwordRecovery.resetSubtitle')}>
      <Head>
        <meta name="referrer" content="no-referrer" />
      </Head>

      {link === 'invalid' && (
        <div className="space-y-5">
          <h2 ref={titleRef} tabIndex={-1} className={TITLE}>{t('passwordRecovery.invalidTitle')}</h2>
          <p className="text-slate-700 dark:text-slate-300">{t('passwordRecovery.invalidMessage')}</p>
          <Link href="/users/forgot-password" className={PRIMARY}>
            {t('passwordRecovery.askAgain')}
          </Link>
        </div>
      )}

      {link === 'done' && (
        <div className="space-y-5">
          <h2 ref={titleRef} tabIndex={-1} className={TITLE}>{t('passwordRecovery.doneTitle')}</h2>
          <p className="text-slate-700 dark:text-slate-300">{t('passwordRecovery.doneMessage')}</p>
          <button type="button" onClick={goToLogin} className={PRIMARY}>
            {t('passwordRecovery.goToLogin')}
          </button>
        </div>
      )}

      {link === 'ready' && (
        <form className="space-y-5" onSubmit={submit} noValidate>
          {error?.field === 'form' && (
            <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 text-red-700 dark:text-red-400 flex items-start gap-3">
              <FiAlertCircle className="mt-1 flex-shrink-0" size={18} />
              <p className="text-sm font-medium">{error.text}</p>
            </div>
          )}
          {field('newPassword', passwordRef, newPassword, setNewPassword, 'newPassword-rule')}
          {field('confirmation', confirmationRef, confirmation, setConfirmation)}
          {/* `aria-disabled`: o botão desabilitado de verdade soltaria o foco no body durante o envio. */}
          <button ref={buttonRef} type="submit" aria-disabled={sending} className={PRIMARY}>
            {sending
              ? t('passwordRecovery.saving')
              : t(error?.field === 'form' ? 'passwordRecovery.retry' : 'passwordRecovery.save')}
          </button>
        </form>
      )}
    </AuthSplitLayout>
  );
}
