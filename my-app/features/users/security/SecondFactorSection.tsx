import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import type { RecoveryPhraseChangeResponseInput } from '../../../types/contracts/users/SecondFactorDto.gen';
import { EnableFlow } from './EnableFlow';
import { FieldsForm, PRIMARY, SECONDARY, type Field } from './FieldsForm';
import { PhraseSteps } from './PhraseSteps';
import { errorCodeOf, secondFactorErrorMessage } from './secondFactorErrors';
import { TrustedDevices } from './TrustedDevices';
import { useSecondFactorSection } from './useSecondFactorSection';

type Flow = 'enable' | 'disable' | 'phrase' | 'phone';
type Notice = 'enabledNotice' | 'disabledNotice' | 'phraseChangedNotice' | 'phoneChangedNotice';

/** Perfil → Segurança: o segundo fator da própria conta (BRIEF, itens 30 e 32). */
export function SecondFactorSection() {
  const { t } = useTranslation('common');
  const { locale } = useRouter();
  const { state, reload, retry, actions } = useSecondFactorSection();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [newPhrase, setNewPhrase] = useState<RecoveryPhraseChangeResponseInput | null>(null);
  const [phraseError, setPhraseError] = useState<unknown>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasOpen = useRef(false);

  // Ao fechar um fluxo o foco volta à seção, senão cai no início da página.
  useEffect(() => {
    if (!flow && wasOpen.current) heading.current?.focus();
    wasOpen.current = flow !== null;
  }, [flow]);

  const open = (next: Flow) => {
    setNotice(null);
    setFlow(next);
  };
  const close = () => {
    setNewPhrase(null);
    setPhraseError(null);
    setFlow(null);
  };
  const done = async (message: Notice) => {
    await reload();
    close();
    setNotice(message);
  };
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale) : '');

  const body = () => {
    if (state.phase === 'loading') return <p role="status" className="text-sm text-gray-500">{t('secondFactor.loading')}</p>;
    if (state.phase === 'error') {
      const forbidden = (state.error as { status?: number }).status === 403;
      return (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {forbidden ? t('secondFactor.forbidden') : secondFactorErrorMessage(state.error, t)}
          </p>
          {!forbidden && (
            <button type="button" className={SECONDARY} onClick={retry}>
              {t('secondFactor.retry')}
            </button>
          )}
        </div>
      );
    }

    const { status, isMember } = state;
    const password: Field = { name: 'currentPassword', label: t('secondFactor.passwordLabel'), type: 'password' };
    const code: Field = { name: 'code', label: t('secondFactor.codeLabel'), type: 'code' };

    if (flow === 'enable') {
      return (
        <EnableFlow
          actions={actions}
          askPhone={!isMember && !status.phoneLast4}
          onCancel={close}
          onDone={() => void done('enabledNotice')}
        />
      );
    }
    if (flow === 'disable') {
      return (
        <FieldsForm
          key="disable"
          fields={[password]}
          submitLabel={t('secondFactor.disable')}
          onCancel={close}
          onSubmit={async (values) => {
            await actions.disable({ currentPassword: values.currentPassword });
            await done('disabledNotice');
          }}
        >
          <p className="text-sm text-gray-500">{t('secondFactor.disableHint')}</p>
        </FieldsForm>
      );
    }
    if (flow === 'phrase') {
      return newPhrase ? (
        <PhraseSteps
          phrase={newPhrase}
          onCancel={close}
          onConfirm={async (words) => {
            try {
              await actions.confirmPhrase({ words });
            } catch (error) {
              if (errorCodeOf(error) !== 'RECOVERY_PHRASE_EXPIRED') throw error;
              setPhraseError(error);
              setNewPhrase(null);
              return;
            }
            await done('phraseChangedNotice');
          }}
        />
      ) : (
        <FieldsForm
          key="phrase"
          fields={[password, code]}
          initialError={phraseError}
          submitLabel={t('secondFactor.continue')}
          onCancel={close}
          onSubmit={async (values) => {
            setNewPhrase(await actions.changePhrase({ currentPassword: values.currentPassword, code: values.code }));
          }}
        />
      );
    }
    if (flow === 'phone') {
      return (
        <FieldsForm
          key="phone"
          fields={[{ name: 'phone', label: t('secondFactor.newPhoneLabel'), type: 'tel' }, status.enabled ? code : password]}
          submitLabel={t('secondFactor.confirm')}
          onCancel={close}
          onSubmit={async (values) => {
            const { phone, code: typed, currentPassword } = values;
            await actions.changePhone(status.enabled ? { phone, code: typed } : { phone, currentPassword });
            await done('phoneChangedNotice');
          }}
        />
      );
    }

    return (
      <div className="space-y-4">
        {status.enabled ? (
          <div className="text-sm text-gray-700 dark:text-gray-300">
            <p className="font-bold">{t('secondFactor.enabledSince', { date: date(status.enabledAt) })}</p>
            <p>{t('secondFactor.phraseCreated', { date: date(status.recoveryPhraseCreatedAt) })}</p>
          </div>
        ) : (
          <p className="text-sm text-gray-500">{t('secondFactor.off')}</p>
        )}
        {!isMember && status.phoneLast4 && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-gray-700 dark:text-gray-300">{t('secondFactor.phoneEndsIn', { last4: status.phoneLast4 })}</p>
            <button type="button" className={SECONDARY} onClick={() => open('phone')}>
              {t('secondFactor.changePhone')}
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {status.enabled ? (
            <>
              <button type="button" className={SECONDARY} onClick={() => open('phrase')}>
                {t('secondFactor.changePhrase')}
              </button>
              <button type="button" className={SECONDARY} onClick={() => open('disable')}>
                {t('secondFactor.disable')}
              </button>
            </>
          ) : (
            <button type="button" className={PRIMARY} onClick={() => open('enable')}>
              {t('secondFactor.enable')}
            </button>
          )}
        </div>
        {status.enabled && <TrustedDevices />}
      </div>
    );
  };

  return (
    <section
      aria-labelledby="secondFactorHeading"
      className="min-w-0 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-gray-800 rounded-lg shadow-sm p-4 sm:p-6 space-y-4"
    >
      <div>
        <h3 id="secondFactorHeading" ref={heading} tabIndex={-1} className="text-sm font-bold text-gray-900 dark:text-white">
          {t('secondFactor.sectionTitle')}
        </h3>
        <p className="text-xs text-gray-500 mt-0.5">{t('secondFactor.sectionDescription')}</p>
      </div>
      {notice && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t(`secondFactor.${notice}`)}</p>}
      {body()}
    </section>
  );
}
