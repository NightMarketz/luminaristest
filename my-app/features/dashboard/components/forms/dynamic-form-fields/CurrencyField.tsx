import React, { useState, useMemo, useCallback } from 'react';
import { useCurrency, SUPPORTED_CURRENCIES } from '@/lib/context/CurrencyContext';

interface CurrencyFieldProps {
  name: string;
  value: unknown;
  onChange: (name: string, value: unknown) => void;
  className: string;
  required?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/**
 * CurrencyField — Locale-aware currency input with live formatting.
 *
 * Reads the user's active currency from CurrencyContext (BRL/USD/EUR/…) and
 * formats the displayed value using the matching Intl locale + symbol. The
 * underlying stored value is always a plain decimal number — formatting only
 * affects the rendered text.
 */
function CurrencyField({ name, value, onChange, className, required, readOnly, disabled, 'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy }: CurrencyFieldProps) {
  const { currency } = useCurrency();
  const currencyInfo = useMemo(
    () => SUPPORTED_CURRENCIES.find(c => c.code === currency) ?? SUPPORTED_CURRENCIES[0],
    [currency]
  );
  const activeLocale = currencyInfo.locale;
  const activeSymbol = currencyInfo.symbol;

  // Formats number → locale-specific string (e.g. 1234.56 → "1.234,56" pt-BR / "1,234.56" en-US)
  const formatValue = useCallback((val: number | string): string => {
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
    if (isNaN(num)) return '';
    return new Intl.NumberFormat(activeLocale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }, [activeLocale]);

  const displayFor = (val: unknown): string =>
    val !== undefined && val !== null && val !== '' ? formatValue(val as number | string) : '';

  // Local display state — formatted with the active locale
  const [displayValue, setDisplayValue] = useState(() => displayFor(value));

  // Sync display state when external value or locale changes (ajuste de estado no render)
  const [seen, setSeen] = useState({ value, formatValue });
  if (seen.value !== value || seen.formatValue !== formatValue) {
    setSeen({ value, formatValue });
    setDisplayValue(displayFor(value));
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target.value.replace(/\D/g, '');

    if (!input) {
      setDisplayValue('');
      onChange(name, null);
      return;
    }

    // Treat digits as cents → divide by 100 for decimal value
    const numericValue = parseInt(input, 10) / 100;
    setDisplayValue(formatValue(numericValue));
    onChange(name, numericValue);
  };

  return (
    <div className="relative flex items-center group">
      <span className="absolute left-5 text-gray-400 dark:text-neutral-500 text-sm font-bold pointer-events-none group-focus-within:text-blue-500 transition-colors z-10">
        {activeSymbol}
      </span>
      <input
        type="text"
        inputMode="numeric"
        id={name}
        name={name}
        value={displayValue}
        onChange={handleChange}
        className={`${className} !pl-12 font-mono font-medium tracking-tight`}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        placeholder="0,00"
      />
    </div>
  );
}

export default CurrencyField;
