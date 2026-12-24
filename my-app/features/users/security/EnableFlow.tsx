import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import type { SecondFactorSetupResponseInput } from '../../../types/contracts/users/SecondFactorDto.gen';
import { FieldsForm, type Field } from './FieldsForm';
import { PhraseSteps, ReadingStep } from './PhraseSteps';
import { QrCode } from './QrCode';
import { errorCodeOf } from './secondFactorErrors';
import type { SecondFactorActions } from './useSecondFactorSection';

interface Props {
  actions: SecondFactorActions;
  askPhone: boolean;
  onDone: () => void;
  onCancel: () => void;
}

type Step =
  | { name: 'proof'; error?: unknown }
  | { name: 'qr'; setup: SecondFactorSetupResponseInput }
  | { name: 'phrase'; setup: Pick<SecondFactorSetupResponseInput, 'recoveryPhrase' | 'confirmPositions'> };

/** Ligar: senha (e telefone), QR, frase, 3 palavras e código. */
export function EnableFlow({ actions, askPhone, onDone, onCancel }: Props) {
  const { t } = useTranslation('common');
  const [step, setStep] = useState<Step>({ name: 'proof' });

  if (step.name === 'qr') {
    const { secret, otpauthUri, recoveryPhrase, confirmPositions } = step.setup;
    return (
      <ReadingStep
        title={t('secondFactor.qrTitle')}
        next={t('secondFactor.continue')}
        onCancel={onCancel}
        // O segredo do aparelho sai da memória junto com o QR.
        onNext={() => setStep({ name: 'phrase', setup: { recoveryPhrase, confirmPositions } })}
      >
        <p className="text-sm text-gray-500">{t('secondFactor.qrHint')}</p>
        <QrCode value={otpauthUri} label={t('secondFactor.qrAlt')} />
        <p className="text-xs font-bold text-gray-500">{t('secondFactor.secretLabel')}</p>
        <p className="font-mono text-sm break-all text-gray-900 dark:text-white">{secret}</p>
      </ReadingStep>
    );
  }

  if (step.name === 'phrase') {
    return (
      <PhraseSteps
        phrase={step.setup}
        withCode
        onCancel={onCancel}
        onConfirm={async (words, code) => {
          try {
            await actions.confirm({ code, words });
          } catch (error) {
            if (errorCodeOf(error) !== 'SECOND_FACTOR_SETUP_EXPIRED') throw error;
            setStep({ name: 'proof', error });
            return;
          }
          onDone();
        }}
      />
    );
  }

  const fields: Field[] = [{ name: 'currentPassword', label: t('secondFactor.passwordLabel'), type: 'password' }];
  if (askPhone) {
    fields.push({ name: 'phone', label: t('secondFactor.phoneLabel'), type: 'tel', hint: t('secondFactor.phoneHint') });
  }
  return (
    <FieldsForm
      fields={fields}
      initialError={step.error}
      submitLabel={t('secondFactor.continue')}
      onCancel={onCancel}
      onSubmit={async (values) => {
        const setup = await actions.setup({ currentPassword: values.currentPassword, phone: values.phone });
        setStep({ name: 'qr', setup });
      }}
    />
  );
}
