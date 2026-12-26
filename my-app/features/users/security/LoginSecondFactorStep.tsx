import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import type { LoginSecondFactorResponseInput } from '../../../types/contracts/users/SecondFactorDto.gen';
import { secondFactorErrorMessage } from './secondFactorErrors';
import { useLoginSecondFactor } from './useLoginSecondFactor';

interface Props {
  onSuccess: (result: LoginSecondFactorResponseInput) => void;
  onExpired: () => void;
  onBack: () => void;
}

const FIELD =
  'block w-full min-w-0 px-4 py-4 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-slate-900 dark:text-white rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none';
const LINK = 'text-sm font-bold text-blue-600 hover:text-blue-700 rounded focus:outline-none focus:ring-4 focus:ring-blue-500/20';

/** Segundo passo do login: o código do aplicativo ou a frase de recuperação. */
export function LoginSecondFactorStep({ onSuccess, onExpired, onBack }: Props) {
  const { t } = useTranslation('common');
  const [usePhrase, setUsePhrase] = useState(false);
  const [value, setValue] = useState('');
  const [remember, setRemember] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { submit, loading, error, clearError } = useLoginSecondFactor({ onSuccess, onExpired });

  useEffect(() => {
    inputRef.current?.focus();
  }, [usePhrase]);

  // Código recusado não serve de novo: limpa. A frase fica, para corrigir uma palavra sem redigitar as doze.
  const [errorSeen, setErrorSeen] = useState<unknown>(null);
  if (error !== errorSeen) {
    setErrorSeen(error);
    if (error && !usePhrase) setValue('');
  }

  const ready = usePhrase ? value.trim() !== '' : value.length === 6;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    inputRef.current?.focus();
    // A frase desliga o fator: não há aparelho a lembrar, e o servidor recusa o campo junto dela.
    if (usePhrase) void submit({ recoveryPhrase: value.trim() });
    else void submit(remember ? { code: value, rememberDevice: true } : { code: value });
  };

  const switchMode = () => {
    setUsePhrase((current) => !current);
    setValue('');
    clearError();
  };

  return (
    <form
      className="space-y-5"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onBack();
      }}
      noValidate
    >
      <div>
        <label htmlFor="secondFactorValue" className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
          {usePhrase ? t('secondFactor.phraseLabel') : t('secondFactor.codeLabel')}
        </label>
        <p id="secondFactorHint" className="text-sm text-slate-500 mb-3">
          {usePhrase ? t('secondFactor.phraseHint') : t('secondFactor.codeHint')}
        </p>
        <input
          ref={inputRef}
          id="secondFactorValue"
          type="text"
          data-own-style
          className={FIELD}
          inputMode={usePhrase ? 'text' : 'numeric'}
          autoComplete={usePhrase ? 'off' : 'one-time-code'}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={usePhrase ? 400 : 6}
          readOnly={loading}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'secondFactorError secondFactorHint' : 'secondFactorHint'}
          onChange={(e) => {
            setValue(usePhrase ? e.target.value : e.target.value.replace(/\D/g, ''));
            clearError();
          }}
        />
        {error ? (
          <p id="secondFactorError" role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">
            {secondFactorErrorMessage(error, t)}
          </p>
        ) : null}
      </div>

      {!usePhrase && (
        <label className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 rounded focus:ring-4 focus:ring-blue-500/20"
            checked={remember}
            disabled={loading}
            onChange={(e) => setRemember(e.target.checked)}
          />
          {t('secondFactor.rememberDevice')}
        </label>
      )}

      <button
        type="submit"
        disabled={loading || !ready}
        className="w-full py-4 px-6 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-2xl focus:ring-4 focus:ring-blue-500/20 disabled:opacity-50"
      >
        {loading ? t('signingInButton') : t('secondFactor.verify')}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={LINK} onClick={onBack}>
          {t('secondFactor.back')}
        </button>
        <button type="button" className={LINK} onClick={switchMode}>
          {usePhrase ? t('secondFactor.useCode') : t('secondFactor.usePhrase')}
        </button>
      </div>
    </form>
  );
}
