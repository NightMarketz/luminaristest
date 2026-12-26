import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { secondFactorErrorMessage } from './secondFactorErrors';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'password' | 'tel' | 'code';
  hint?: string;
}

interface Props {
  fields: Field[];
  submitLabel: string;
  /** Recebe os valores aparados, na ordem dos campos. Lançar mostra o erro e mantém o passo. */
  onSubmit: (values: Record<string, string>) => Promise<void>;
  onCancel: () => void;
  initialError?: unknown;
  /** Prefixo dos ids, quando há outro formulário destes na mesma página. */
  idPrefix?: string;
  cancelLabel?: string;
  children?: React.ReactNode;
}

export const PRIMARY =
  'px-4 py-2.5 rounded text-sm font-bold bg-gray-900 dark:bg-white text-white dark:text-gray-900 focus:ring-4 focus:ring-indigo-500/30 disabled:opacity-50';
export const SECONDARY =
  'px-4 py-2.5 rounded text-sm font-bold border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 focus:ring-4 focus:ring-indigo-500/30 disabled:opacity-50';
const INPUT =
  'block w-full min-w-0 max-w-sm px-4 py-2.5 bg-white dark:bg-neutral-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded focus:ring-2 focus:ring-indigo-500/20';

const FIELD_PROPS = {
  text: { type: 'text', autoComplete: 'off' },
  password: { type: 'password', autoComplete: 'current-password' },
  tel: { type: 'tel', autoComplete: 'tel' },
  code: { type: 'text', autoComplete: 'one-time-code', inputMode: 'numeric', maxLength: 6 },
} as const;

/** Formulário de um passo: foco no primeiro campo, Enter envia, Esc cancela, um pedido por vez. */
export function FieldsForm({
  fields,
  submitLabel,
  onSubmit,
  onCancel,
  initialError,
  idPrefix = 'secondFactor',
  cancelLabel,
  children,
}: Props) {
  const { t } = useTranslation('common');
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(initialError ?? null);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const first = useRef<HTMLInputElement>(null);
  const ready = fields.every((field) => {
    const value = (values[field.name] ?? '').trim();
    return field.type === 'code' ? value.length === 6 : value !== '';
  });

  useEffect(() => {
    first.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      // Senha vai como foi digitada; o resto, aparado.
      await onSubmit(
        Object.fromEntries(
          fields.map((f) => [f.name, f.type === 'password' ? values[f.name] : values[f.name].trim()]),
        ),
      );
    } catch (err) {
      setError(err);
      // Senha e código recusados não servem de novo.
      setValues((current) => {
        const next = { ...current };
        fields.forEach((f) => {
          if (f.type === 'password' || f.type === 'code') delete next[f.name];
        });
        return next;
      });
      first.current?.focus();
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !loading) onCancel();
      }}
    >
      {children}
      {fields.map((field, index) => {
        const id = `${idPrefix}-${field.name}`;
        return (
          <div key={field.name}>
            <label htmlFor={id} className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
              {field.label}
            </label>
            {field.hint && <p className="text-xs text-gray-500 mb-2">{field.hint}</p>}
            <input
              {...FIELD_PROPS[field.type ?? 'text']}
              ref={index === 0 ? first : undefined}
              id={id}
              data-own-style
              className={INPUT}
              autoCapitalize="none"
              spellCheck={false}
              readOnly={loading}
              aria-describedby={error ? `${idPrefix}-error` : undefined}
              value={values[field.name] ?? ''}
              onChange={(e) => {
                const value = field.type === 'code' ? e.target.value.replace(/\D/g, '') : e.target.value;
                setValues((current) => ({ ...current, [field.name]: value }));
                setError(null);
              }}
            />
          </div>
        );
      })}
      {error ? (
        <p id={`${idPrefix}-error`} role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {secondFactorErrorMessage(error, t)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={PRIMARY} disabled={loading || !ready}>
          {loading ? t('secondFactor.saving') : submitLabel}
        </button>
        <button type="button" className={SECONDARY} disabled={loading} onClick={onCancel}>
          {cancelLabel ?? t('secondFactor.cancel')}
        </button>
      </div>
    </form>
  );
}
