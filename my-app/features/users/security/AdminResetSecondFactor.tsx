import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { FieldsForm, SECONDARY } from './FieldsForm';
import { useAdminResetSecondFactor } from './useAdminResetSecondFactor';

/** Usuários → editar (só ADMIN, item 31). `allowed` é o que o servidor disse: o alvo é funcionário ativo. */
export function AdminResetSecondFactor({ userId, allowed }: { userId: string; allowed: boolean }) {
  const { t } = useTranslation('common');
  const reset = useAdminResetSecondFactor(userId);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open && wasOpen.current) button.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <section
      aria-labelledby="adminResetHeading"
      className="mt-6 bg-white dark:bg-neutral-900 border border-gray-200/60 dark:border-gray-800/60 rounded-md p-4 sm:p-6 space-y-3"
    >
      <h2 id="adminResetHeading" className="text-sm font-bold text-gray-900 dark:text-white">
        {t('secondFactor.sectionTitle')}
      </h2>
      {done && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t('secondFactor.adminDone')}</p>}
      {!allowed ? (
        <p className="text-sm text-gray-500">{t('secondFactor.askTeam')}</p>
      ) : open ? (
        <FieldsForm
          fields={[{ name: 'currentPassword', label: t('secondFactor.adminPasswordLabel'), type: 'password' }]}
          submitLabel={t('secondFactor.confirm')}
          onCancel={() => setOpen(false)}
          onSubmit={async (values) => {
            await reset(values.currentPassword);
            setDone(true);
            setOpen(false);
          }}
        >
          <p className="text-sm text-gray-500">{t('secondFactor.adminConfirmHint')}</p>
        </FieldsForm>
      ) : (
        <button
          ref={button}
          type="button"
          className={SECONDARY}
          onClick={() => {
            setDone(false);
            setOpen(true);
          }}
        >
          {t('secondFactor.adminReset')}
        </button>
      )}
    </section>
  );
}
