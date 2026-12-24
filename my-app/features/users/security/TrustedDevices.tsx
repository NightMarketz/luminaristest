import React, { useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { SECONDARY } from './FieldsForm';
import { secondFactorErrorMessage } from './secondFactorErrors';
import { useTrustedDevices } from './useTrustedDevices';

/** Perfil → Segurança: os aparelhos que entram sem o código (BRIEF, item 39). */
export function TrustedDevices() {
  const { t } = useTranslation('common');
  const { locale } = useRouter();
  const { state, busy, error, retry, revoke, revokeAll } = useTrustedDevices();
  const heading = useRef<HTMLHeadingElement>(null);
  const wasBusy = useRef(false);

  // O botão revogado some com a linha: o foco volta ao título, senão cai no início da página.
  useEffect(() => {
    if (!busy && wasBusy.current) heading.current?.focus();
    wasBusy.current = busy;
  }, [busy]);

  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);

  const body = () => {
    if (state.phase === 'loading') return <p className="text-sm text-gray-500">{t('secondFactor.loading')}</p>;
    if (state.phase === 'error') {
      return (
        <div className="space-y-2">
          <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
            {secondFactorErrorMessage(state.error, t)}
          </p>
          <button type="button" className={SECONDARY} onClick={retry}>
            {t('secondFactor.retry')}
          </button>
        </div>
      );
    }
    if (!state.devices.length) return <p className="text-sm text-gray-500">{t('secondFactor.devicesEmpty')}</p>;
    return (
      <>
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
          {state.devices.map((device) => (
            <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div id={`device-${device.id}`} className="min-w-0 text-sm text-gray-700 dark:text-gray-300">
                <p className="font-bold break-words">
                  {device.label || t('secondFactor.deviceUnknown')}
                  {device.current && (
                    <span className="ml-2 font-medium text-emerald-700 dark:text-emerald-400">
                      {t('secondFactor.deviceCurrent')}
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-500">
                  {t('secondFactor.deviceDates', { since: date(device.createdAt), until: date(device.expiresAt) })}
                </p>
              </div>
              <button
                type="button"
                className={SECONDARY}
                disabled={busy}
                aria-describedby={`device-${device.id}`}
                onClick={() => void revoke(device.id)}
              >
                {t('secondFactor.revokeDevice')}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={SECONDARY} disabled={busy} onClick={() => void revokeAll()}>
          {t('secondFactor.revokeAllDevices')}
        </button>
      </>
    );
  };

  return (
    <div className="space-y-3 border-t border-gray-200 dark:border-gray-800 pt-4">
      <div>
        <h4 ref={heading} tabIndex={-1} className="text-sm font-bold text-gray-900 dark:text-white">
          {t('secondFactor.devicesTitle')}
        </h4>
        <p className="text-xs text-gray-500 mt-0.5">{t('secondFactor.devicesHint')}</p>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {secondFactorErrorMessage(error, t)}
        </p>
      ) : null}
      {body()}
    </div>
  );
}
