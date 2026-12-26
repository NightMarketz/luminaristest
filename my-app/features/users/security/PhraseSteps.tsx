import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import type { RecoveryPhraseChangeResponseInput } from '../../../types/contracts/users/SecondFactorDto.gen';
import { FieldsForm, PRIMARY, SECONDARY, type Field } from './FieldsForm';

type ConfirmWords = [ConfirmWord, ConfirmWord, ConfirmWord];
type ConfirmWord = { position: number; word: string };

const normalize = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Passo só de leitura (QR, frase): o foco vai ao bloco, para um Enter a mais não pular o que se veio ler. */
export function ReadingStep(props: { title: string; next: string; onNext: () => void; onCancel: () => void; children: React.ReactNode }) {
  const { t } = useTranslation('common');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.focus();
  }, []);
  return (
    <div
      ref={top}
      tabIndex={-1}
      className="space-y-4 outline-none"
      onKeyDown={(e) => {
        if (e.key === 'Escape') props.onCancel();
      }}
    >
      <h4 className="text-sm font-bold text-gray-900 dark:text-white">{props.title}</h4>
      {props.children}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={PRIMARY} onClick={props.onNext}>
          {props.next}
        </button>
        <button type="button" className={SECONDARY} onClick={props.onCancel}>
          {t('secondFactor.cancel')}
        </button>
      </div>
    </div>
  );
}

interface Props {
  phrase: RecoveryPhraseChangeResponseInput;
  /** Ligar pede também o código do aplicativo. */
  withCode?: boolean;
  onConfirm: (words: ConfirmWords, code: string) => Promise<void>;
  onCancel: () => void;
}

/**
 * Mostra a frase uma vez e pede 3 palavras. Ao avançar, sobram na memória só as 3 pedidas, para conferir na tela
 * antes de gastar uma tentativa no servidor; não há volta à frase.
 */
export function PhraseSteps({ phrase, withCode, onConfirm, onCancel }: Props) {
  const { t } = useTranslation('common');
  const [shown, setShown] = useState<string[] | null>(phrase.recoveryPhrase);
  const [expected, setExpected] = useState<string[]>([]);
  const [copy, setCopy] = useState<'secondFactor.copied' | 'secondFactor.copyFailed' | null>(null);
  const positions = phrase.confirmPositions;

  if (shown) {
    const copyPhrase = () =>
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(shown.join(' ')))
        .then(() => setCopy('secondFactor.copied'))
        .catch(() => setCopy('secondFactor.copyFailed'));
    return (
      <ReadingStep
        title={t('secondFactor.phraseTitle')}
        next={t('secondFactor.wrote')}
        onCancel={onCancel}
        onNext={() => {
          setExpected(positions.map((position) => shown[position - 1]));
          setShown(null);
        }}
      >
        <p className="text-sm text-amber-700 dark:text-amber-300">{t('secondFactor.phraseWarning')}</p>
        <ol className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {shown.map((word, index) => (
            <li key={index} className="flex gap-2 rounded border border-gray-200 dark:border-gray-800 px-3 py-2 text-sm">
              <span className="text-gray-400">{index + 1}.</span>
              <span className="font-mono font-bold text-gray-900 dark:text-white">{word}</span>
            </li>
          ))}
        </ol>
        <button type="button" className={SECONDARY} onClick={() => void copyPhrase()}>
          {t('secondFactor.copy')}
        </button>
        {copy && <p role="status" className="text-xs text-gray-500">{t(copy)}</p>}
      </ReadingStep>
    );
  }

  const fields: Field[] = positions.map((position) => ({
    name: `word${position}`,
    label: t('secondFactor.wordLabel', { position }),
  }));
  if (withCode) fields.push({ name: 'code', label: t('secondFactor.codeLabel'), type: 'code' });

  return (
    <FieldsForm
      fields={fields}
      submitLabel={t('secondFactor.confirm')}
      onCancel={onCancel}
      onSubmit={async (values) => {
        const words = positions.map((position) => ({ position, word: normalize(values[`word${position}`]) }));
        if (words.some((entry, i) => entry.word !== normalize(expected[i]))) {
          throw { code: 'RECOVERY_PHRASE_MISMATCH' };
        }
        await onConfirm(words as ConfirmWords, values.code ?? '');
      }}
    >
      <p className="text-sm text-gray-500">{t('secondFactor.confirmHint')}</p>
    </FieldsForm>
  );
}
