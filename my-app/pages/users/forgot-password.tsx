import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import type { GetServerSideProps } from 'next';
import { FiAlertCircle, FiMail } from 'react-icons/fi';
import { AuthSplitLayout } from '../../components/layout/AuthSplitLayout';
import { useForgotPasswordForm } from '../../lib/hooks/usePasswordReset';

export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? 'en', ['common'])),
  },
});

export default function ForgotPasswordPage() {
  const { t } = useTranslation('common');
  const { loginId, setLoginId, error, sending, sent, submit } = useForgotPasswordForm();
  const fieldRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (error) (error.field === 'loginId' ? fieldRef : buttonRef).current?.focus();
  }, [error]);
  useEffect(() => {
    if (sent) titleRef.current?.focus();
  }, [sent]);

  const fieldError = error?.field === 'loginId' ? error.text : null;

  return (
    <AuthSplitLayout title={t('passwordRecovery.forgotTitle')} subtitle={t('passwordRecovery.forgotSubtitle')}>
      {sent ? (
        <div className="space-y-5">
          <h2 ref={titleRef} tabIndex={-1} className="text-xl font-bold text-slate-900 dark:text-white outline-none">
            {t('passwordRecovery.sentTitle')}
          </h2>
          <p className="text-slate-700 dark:text-slate-300">{t('passwordRecovery.sentMessage')}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('passwordRecovery.sentHelp')}</p>
          <Link href="/users/login" className="inline-block font-bold text-blue-600 hover:text-blue-700 transition-colors">
            {t('passwordRecovery.backToLogin')}
          </Link>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={submit} noValidate>
          {error?.field === 'form' && (
            <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 text-red-700 dark:text-red-400 flex items-start gap-3">
              <FiAlertCircle className="mt-1 flex-shrink-0" size={18} />
              <p className="text-sm font-medium">{error.text}</p>
            </div>
          )}
          <div className="group">
            <label htmlFor="loginId" className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 group-focus-within:text-blue-600 transition-colors">
              {t('usernameOrEmailPlaceholder')}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-500 transition-colors">
                <FiMail size={20} />
              </div>
              <input
                ref={fieldRef}
                id="loginId"
                name="loginId"
                type="text"
                autoComplete="username"
                autoFocus
                required
                maxLength={254}
                data-own-style
                aria-invalid={!!fieldError}
                aria-describedby={fieldError ? 'loginId-error' : undefined}
                className="block w-full pl-16 pr-4 py-4 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-slate-900 dark:text-white rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
                placeholder={t('emailInputPlaceholder')}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
              />
            </div>
            {fieldError && (
              <p id="loginId-error" role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {fieldError}
              </p>
            )}
          </div>

          {/* `aria-disabled`: o botão desabilitado de verdade soltaria o foco no body durante o envio. */}
          <button
            ref={buttonRef}
            type="submit"
            aria-disabled={sending}
            className="w-full flex justify-center items-center py-4 px-6 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-base font-bold rounded-2xl hover:bg-slate-800 dark:hover:bg-slate-100 focus:ring-4 focus:ring-blue-500/20 transition-all aria-disabled:opacity-50 shadow-xl shadow-slate-900/10 dark:shadow-none"
          >
            {sending
              ? t('passwordRecovery.sending')
              : t(error?.field === 'form' ? 'passwordRecovery.retry' : 'passwordRecovery.send')}
          </button>

          <div className="pt-8 text-center border-t border-slate-100 dark:border-neutral-900">
            <Link href="/users/login" className="font-bold text-blue-600 hover:text-blue-700 transition-colors">
              {t('passwordRecovery.backToLogin')}
            </Link>
          </div>
        </form>
      )}
    </AuthSplitLayout>
  );
}
