'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import { getReadablePeriodInfo } from './kpiUtils';

// =============================================================================
// TYPES
// =============================================================================

interface KpiInfoFooterProps {
    /** Date preset for period info */
    datePreset: string;
    /** Chart type for display label */
    chartType: string;
    /** Format type: 'currency' | 'percent' | 'number' */
    format: string;
    /** Whether this metric is temporal */
    isTemporal: boolean;
    /** Analysis kind: 'evolution' | 'composition' | 'comparison' | 'snapshot' */
    analysisKind: string;
    /** Human-readable description */
    description: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

/**
 * KpiInfoFooter — Displays period info and KPI description in the detail panel.
 */
export default function KpiInfoFooter({
    datePreset,
    chartType,
    format,
    isTemporal,
    analysisKind,
    description,
}: KpiInfoFooterProps) {
    const { t, i18n } = useTranslation('finance_view');
    const locale = i18n?.language || 'pt-BR';
    const periodInfo = getReadablePeriodInfo(datePreset, locale, (k, d) => t(k, d));
    const kpiDisplayType = format === 'percent' ? 'gauge' : (chartType || 'bar');
    const isStock = !isTemporal || analysisKind === 'snapshot';

    const displayTypeLabels: Record<string, string> = {
        bar: t('analytics.kpi_info.display_type.bar', 'Gráfico de Colunas'),
        line: t('analytics.kpi_info.display_type.line', 'Gráfico de Linhas'),
        area: t('analytics.kpi_info.display_type.area', 'Gráfico de Área'),
        donut: t('analytics.kpi_info.display_type.donut', 'Gráfico Donut'),
        pie: t('analytics.kpi_info.display_type.pie', 'Gráfico de Pizza'),
        gauge: t('analytics.kpi_info.display_type.gauge', 'Velocímetro'),
        card: t('analytics.kpi_info.display_type.card', 'Card Numérico'),
        alert: t('analytics.kpi_info.display_type.alert', 'Alerta'),
    };

    const analysisKindLabels: Record<string, string> = {
        evolution: t('analytics.kpi_info.analysis_kind.evolution', 'Evolução Temporal'),
        comparison: t('analytics.kpi_info.analysis_kind.comparison', 'Comparação'),
        composition: t('analytics.kpi_info.analysis_kind.composition', 'Composição'),
        snapshot: t('analytics.kpi_info.analysis_kind.snapshot', 'Snapshot (Estoque)'),
    };

    return (
        <>
            {/* Period Info Card */}
            <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                    <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h4 className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        {t('analytics.kpi_info.period_info', 'Informações do Período')}
                    </h4>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                        <p className="text-gray-400 text-[10px] uppercase font-bold mb-0.5">{t('analytics.kpi_info.current_period', 'Período Atual')}</p>
                        <p className="text-gray-700 dark:text-gray-200 font-medium">
                            {isStock ? t('analytics.kpi_info.snapshot_absolute', 'Snapshot (Absoluto)') : periodInfo.current}
                        </p>
                    </div>
                    <div>
                        <p className="text-gray-400 text-[10px] uppercase font-bold mb-0.5">{t('analytics.kpi_info.comparing_with', 'Comparando com')}</p>
                        <p className="text-gray-700 dark:text-gray-200 font-medium">
                            {isStock ? t('analytics.kpi_info.no_base_period', '(Métrica sem período base)') : periodInfo.previous}
                        </p>
                    </div>
                    <div>
                        <p className="text-gray-400 text-[10px] uppercase font-bold mb-0.5">{t('analytics.kpi_info.type', 'Tipo')}</p>
                        <p className="text-gray-700 dark:text-gray-200 font-medium">
                            {isStock ? t('analytics.kpi_info.snapshot_stock', 'Snapshot (Estoque)') : (analysisKindLabels[analysisKind] || analysisKind)}
                        </p>
                    </div>
                    <div>
                        <p className="text-gray-400 text-[10px] uppercase font-bold mb-0.5">{t('analytics.kpi_info.display', 'Exibição')}</p>
                        <p className="text-gray-700 dark:text-gray-200 font-medium">
                            {displayTypeLabels[kpiDisplayType] || kpiDisplayType}
                        </p>
                    </div>
                </div>
            </div>

            {/* Description Card */}
            {description && (
                <div className="bg-white dark:bg-neutral-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-2">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <h4 className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            {t('analytics.kpi_info.about_indicator', 'Sobre este Indicador')}
                        </h4>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                        {description}
                    </p>
                </div>
            )}
        </>
    );
}
