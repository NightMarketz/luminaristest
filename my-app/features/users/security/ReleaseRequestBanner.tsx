import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { useAuth } from '../../../lib/context/AuthContext';
import { FieldsForm, SECONDARY } from './FieldsForm';
import { errorCodeOf } from './secondFactorErrors';
import { useReleaseRequest, type ReleaseKind } from './useReleaseRequest';

/** Faixas da conta logada, uma por tipo de pedido. A chave pela conta zera o que era da anterior. */
export function ReleaseRequestBanners() {
  const { user } = useAuth();
  return user ? (
    <React.Fragment key={user.id}>
      <ReleaseRequestBanner kind="secondFactor" userId={user.id} />
      <ReleaseRequestBanner kind="password" userId={user.id} />
    </React.Fragment>
  ) : null;
}

/** Aviso de um pedido de liberação aberto, com o cancelamento por senha (SEGUNDO-FATOR 52 e RECUPERAR-SENHA 45). */
export function ReleaseRequestBanner({ kind, userId }: { kind: ReleaseKind; userId: string }) {
  const { t } = useTranslation('common');
  const { locale, asPath } = useRouter();
  const { request, clear, config } = useReleaseRequest(kind, userId);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  /** O que aconteceu com o cancelamento; vale só na tela em que foi pedido. */
  const [outcome, setOutcome] = useState<{ key: string; path: string } | null>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const wasOpen = useRef(false);

  // O formulário some com o foco dentro: ele volta ao botão, ou vai para a confirmação.
  useEffect(() => {
    if (!open && wasOpen.current) (openButton.current ?? notice.current)?.focus();
    wasOpen.current = open;
  }, [open]);

  const close = () => {
    setOpen(false);
    setFailed(false);
  };

  const cancel = async (currentPassword: string) => {
    let key = config.text.cancelled;
    try {
      await config.cancel(currentPassword);
    } catch (error) {
      if (errorCodeOf(error) !== config.notFoundCode) {
        setFailed(errorCodeOf(error) !== 'CURRENT_PASSWORD_INVALID');
        throw error;
      }
      key = config.text.gone;
    }
    clear();
    close();
    setOutcome({ key, path: asPath });
  };

  if (!request) {
    if (outcome?.path !== asPath) return null;
    return (
      <p ref={notice} role="status" tabIndex={-1} className="px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-200">
        {t(outcome.key)}
      </p>
    );
  }

  const date = new Date(request.availableAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });
  return (
    <section
      aria-label={t(config.text.label)}
      className="space-y-3 border-b border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 px-4 py-3 break-words"
    >
      <p role="alert" className="text-sm font-bold text-amber-900 dark:text-amber-100">
        {t(config.text.message, { date })}
      </p>
      {open ? (
        <FieldsForm
          idPrefix={`release-${kind}`}
          fields={[{ name: 'currentPassword', label: t('secondFactor.passwordLabel'), type: 'password' }]}
          submitLabel={t(failed ? 'secondFactor.retry' : 'secondFactor.releaseCancel')}
          cancelLabel={t('secondFactor.back')}
          onCancel={close}
          onSubmit={(values) => cancel(values.currentPassword)}
        />
      ) : (
        <button ref={openButton} type="button" className={SECONDARY} onClick={() => setOpen(true)}>
          {t('secondFactor.releaseCancel')}
        </button>
      )}
    </section>
  );
}
