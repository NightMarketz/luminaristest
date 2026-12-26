import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import type { GetServerSideProps } from 'next';
import withAuth from '../../lib/hoc/withAuth';
import { useRecoveryPhoneForm, type RecoveryPhoneField } from '../../lib/hooks/useRecoveryPhone';

export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? 'en', ['common'])),
  },
});

const INPUT =
  'block w-full px-4 py-3 rounded-xl bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 text-gray-900 dark:text-white outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10';
const LABEL = 'block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5';
const BUTTON =
  'w-full py-3 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold focus:ring-4 focus:ring-blue-500/20 disabled:opacity-50';

function RecoveryPhonePage() {
  const { t } = useTranslation('common');
  const { status, retry, phone, setPhone, currentPassword, setCurrentPassword, error, saving, submit } =
    useRecoveryPhoneForm();

  // O botão desabilitado (envio) ou removido (tentar de novo) solta o foco no body: ele volta para onde a pessoa age.
  const retried = useRef(false);
  useEffect(() => {
    if (error) document.getElementById(error.field === 'form' ? 'recovery-submit' : error.field)?.focus();
  }, [error]);
  useEffect(() => {
    if (retried.current) document.getElementById(status === 'form' ? 'phone' : 'recovery-retry')?.focus();
  }, [status]);

  const fieldError = (field: RecoveryPhoneField) =>
    error?.field === field && (
      <p id={`${field}-error`} role="alert" className="mt-1.5 text-sm text-rose-600 dark:text-rose-400">
        {error.text}
      </p>
    );
  const errorProps = (field: RecoveryPhoneField, ...extra: string[]) => ({
    'aria-invalid': error?.field === field,
    'aria-describedby': [...extra, ...(error?.field === field ? [`${field}-error`] : [])].join(' ') || undefined,
  });

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 p-5 sm:p-8 shadow-sm">
        <h1 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">{t('recoveryPhone.title')}</h1>
        <p className="mt-2 mb-6 text-sm text-gray-500 dark:text-gray-400">{t('recoveryPhone.intro')}</p>

        {status === 'loading' && (
          <p role="status" className="text-sm font-semibold text-gray-500 dark:text-gray-400">
            {t('recoveryPhone.loading')}
          </p>
        )}

        {status === 'loadError' && (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {t('recoveryPhone.loadError')}
            </p>
            <button
              id="recovery-retry"
              type="button"
              className={BUTTON}
              onClick={() => {
                retried.current = true;
                retry();
              }}
            >
              {t('recoveryPhone.retry')}
            </button>
          </div>
        )}

        {status === 'form' && (
          <form className="space-y-4" onSubmit={submit}>
            <div>
              <label htmlFor="phone" className={LABEL}>
                {t('recoveryPhone.label')}
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel-national"
                required
                data-own-style
                className={INPUT}
                placeholder={t('recoveryPhone.placeholder')}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                {...errorProps('phone', 'phone-hint')}
              />
              <p id="phone-hint" className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                {t('recoveryPhone.hint')}
              </p>
              {fieldError('phone')}
            </div>
            <div>
              <label htmlFor="currentPassword" className={LABEL}>
                {t('recoveryPhone.passwordLabel')}
              </label>
              <input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                data-own-style
                className={INPUT}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                {...errorProps('currentPassword')}
              />
              {fieldError('currentPassword')}
            </div>
            {fieldError('form')}
            <button id="recovery-submit" type="submit" disabled={saving} className={BUTTON}>
              {saving ? t('recoveryPhone.saving') : t('recoveryPhone.submit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default withAuth(RecoveryPhonePage);
