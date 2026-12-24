'use client';

import React, { useId, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { MdClose } from 'react-icons/md';
import { MAX_LABELS, MAX_LABEL_LENGTH } from '../utils/variantGroups';

interface LabelListInputProps {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

/** Lista de etiquetas: Enter, vírgula ou sair do campo acrescenta; colar "Vermelho, Nude" acrescenta as duas. */
export function LabelListInput({ label, value, onChange, disabled }: LabelListInputProps) {
  const { t } = useTranslation('common');
  const id = useId();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = (typed: string) => {
    const next = [...value];
    typed.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean).forEach((part) => {
      if (!next.some((v) => v.toLocaleLowerCase('pt-BR') === part.toLocaleLowerCase('pt-BR'))) next.push(part);
    });
    if (next.some((v) => v.length > MAX_LABEL_LENGTH)) {
      setError(t('products_view.variants.label_too_long', { max: MAX_LABEL_LENGTH }));
      setDraft(typed);
      return;
    }
    if (next.length > MAX_LABELS) {
      setError(t('products_view.variants.too_many_labels', { max: MAX_LABELS }));
      setDraft(typed);
      return;
    }
    setError(null);
    setDraft('');
    if (next.length !== value.length) onChange(next);
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-neutral-700 dark:text-neutral-200 mb-1">{label}</label>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 mb-2" aria-label={label}>
          {value.map((item) => (
            <li key={item} className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold pl-2.5 pr-1 py-0.5">
              {item}
              <button
                type="button"
                disabled={disabled}
                onClick={() => { setError(null); onChange(value.filter((v) => v !== item)); }}
                aria-label={t('products_view.variants.remove_label', { label: item })}
                className="p-1 rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <MdClose size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        type="text"
        value={draft}
        disabled={disabled}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint`}
        onChange={(e) => (/[,;]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          add(draft);
        }}
        onBlur={() => { if (draft.trim()) add(draft); }}
        className="w-full rounded-md border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <p id={`${id}-hint`} role={error ? 'alert' : undefined} className={`mt-1 text-xs ${error ? 'text-red-600 dark:text-red-400' : 'text-neutral-500 dark:text-neutral-400'}`}>
        {error ?? t('products_view.variants.label_hint')}
      </p>
    </div>
  );
}
