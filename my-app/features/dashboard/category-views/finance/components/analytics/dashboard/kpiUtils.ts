'use client';

import { formatCompactCurrency, abbreviateNumber } from '@/features/dashboard/shared/utils/formatters';

// =============================================================================
// TYPES
// =============================================================================

/**
 * Trend data for KPI comparison
 */
export interface KpiTrend {
    value: string;
    isPositive: boolean;
    isGood: boolean;
    formatted: string;
}

// =============================================================================
// FORMATTING
// =============================================================================

/**
 * Format a KPI value based on its format type
 */
export function formatKpiDisplayValue(
    value: number,
    format: string,
    currency?: string,
    formatCurrencyFn?: (v: number) => string,
    locale = 'pt-BR',
): string {
    if (format === 'percent') return `${value.toFixed(1)}%`;
    if (format === 'currency') {
        return formatCurrencyFn
            ? formatCurrencyFn(value)
            : formatCompactCurrency(value, locale, currency || 'BRL');
    }
    return abbreviateNumber(value, locale);
}

// =============================================================================
// TREND CALCULATION
// =============================================================================

/**
 * Calculate percentage trend (variance) between current and previous values
 */
export function getTrend(current: number, previous?: number, higherIsBetter = true): KpiTrend | null {
    if (previous === undefined || previous === 0) return null;
    const variance = ((current - previous) / Math.abs(previous)) * 100;
    if (Math.abs(variance) < 0.1) return null;

    const isPositive = variance > 0;
    const isGood = higherIsBetter ? isPositive : !isPositive;

    return {
        value: Math.abs(variance).toFixed(1),
        isPositive,
        isGood,
        formatted: `${isPositive ? '▲' : '▼'} ${Math.abs(variance).toFixed(1)}%`
    };
}

// =============================================================================
// PERIOD INFO
// =============================================================================

/**
 * Tradutor de rótulos de período. Recebe a chave e o texto padrão (pt-BR).
 * Sem tradutor, devolve o texto padrão, então chamadas antigas continuam iguais.
 */
export type PeriodTranslator = (key: string, defaultValue: string) => string;

const defaultPeriodT: PeriodTranslator = (_key, defaultValue) => defaultValue;

/**
 * Get human-readable period info based on datePreset
 */
export function getReadablePeriodInfo(
    datePreset: string,
    locale = 'pt-BR',
    t: PeriodTranslator = defaultPeriodT,
): { current: string; previous: string; label: string } {
    const now = new Date();
    const fmt = (d: Date) => d.toLocaleDateString(locale, { day: '2-digit', month: 'short' });
    const fmtMonth = (d: Date) => d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

    switch (datePreset) {
        case 'today': {
            const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
            return {
                current: `${t('analytics.period.today', 'Hoje')} (${fmt(now)})`,
                previous: `${t('analytics.period.yesterday', 'Ontem')} (${fmt(yesterday)})`,
                label: t('analytics.period.daily', 'Diário'),
            };
        }
        case 'thisWeek': {
            const weekStart = new Date(now); weekStart.setDate(now.getDate() - now.getDay());
            const prevWeekStart = new Date(weekStart); prevWeekStart.setDate(weekStart.getDate() - 7);
            const prevWeekEnd = new Date(weekStart); prevWeekEnd.setDate(weekStart.getDate() - 1);
            return {
                current: `${fmt(weekStart)} – ${fmt(now)}`,
                previous: `${fmt(prevWeekStart)} – ${fmt(prevWeekEnd)}`,
                label: t('analytics.period.weekly', 'Semanal'),
            };
        }
        case 'thisMonth': {
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
            return {
                current: `${fmt(monthStart)} – ${fmt(now)}`,
                previous: `${fmt(prevMonthStart)} – ${fmt(prevMonthEnd)}`,
                label: t('analytics.period.monthly', 'Mensal'),
            };
        }
        case 'last30Days': {
            const start30 = new Date(now); start30.setDate(now.getDate() - 30);
            const prev60 = new Date(now); prev60.setDate(now.getDate() - 60);
            const prev31 = new Date(now); prev31.setDate(now.getDate() - 31);
            return {
                current: `${fmt(start30)} – ${fmt(now)}`,
                previous: `${fmt(prev60)} – ${fmt(prev31)}`,
                label: t('analytics.period.last_30_days', 'Últ. 30 Dias'),
            };
        }
        case 'lastMonth': {
            const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const prevPrevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
            return {
                current: fmtMonth(lastMonthStart),
                previous: fmtMonth(prevPrevStart),
                label: t('analytics.period.last_month', 'Mês Passado'),
            };
        }
        case 'thisYear': {
            const yearStart = new Date(now.getFullYear(), 0, 1);
            return {
                current: `${fmt(yearStart)} – ${fmt(now)}`,
                previous: `${t('analytics.period.previous_year', 'Ano anterior')} (${now.getFullYear() - 1})`,
                label: t('analytics.period.ytd', 'Anual (YTD)'),
            };
        }
        default:
            return {
                current: t('analytics.period.current', 'Período atual'),
                previous: t('analytics.period.previous', 'Período anterior'),
                label: datePreset,
            };
    }
}

/**
 * Get a label for the previous period based on the datePreset
 */
export function getPreviousPeriodLabel(datePreset: string, t: PeriodTranslator = defaultPeriodT): string {
    switch (datePreset) {
        case 'thisWeek': return t('analytics.period.vs_last_week', 'semana passada');
        case 'today': return t('analytics.period.vs_yesterday', 'ontem');
        case 'last30Days': return t('analytics.period.vs_previous_30_days', '30d anteriores');
        case 'thisYear': return t('analytics.period.vs_last_year', 'ano passado');
        default: return t('analytics.period.vs_last_month', 'mês passado');
    }
}
