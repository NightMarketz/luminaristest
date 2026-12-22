'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import type { TFunction } from 'i18next';
import type { ChartPreset, NoDataCardProps } from '../../types';

// =============================================================================
// HELPERS
// =============================================================================

interface EmptyStateInfo {
  explanation: string;
  details: string[];
}

// Valores vindos dos dados (nomes de campo, status, fórmula) entram sem escape HTML: o React já escapa.
const RAW = { escapeValue: false } as const;

/**
 * Get contextual empty state information based on processor type
 */
function getEmptyStateInfo(
  processor: string,
  params: Record<string, unknown>,
  t: TFunction
): EmptyStateInfo {
  const details: string[] = [];
  let explanation = t('analytics.no_data.default', { defaultValue: 'Nenhum dado foi retornado para esta análise com os critérios atuais.' });

  switch (processor) {
    case 'aggregatePipeline': {
      // Type-narrow params.pipeline em vez de cast com any
      const pipeline = params.pipeline as { filters?: unknown } | undefined;
      if (pipeline?.filters) {
        explanation = t('analytics.no_data.pipeline_filtered', { defaultValue: 'Nenhum registro encontrado que atenda aos filtros desta análise.' });
        try {
          const filters = Array.isArray(pipeline.filters) ? pipeline.filters : [];
          for (const f of filters) {
            const fr = f as { field?: unknown; op?: unknown; value?: unknown };
            if (typeof fr.field !== 'string') continue;
            const op = typeof fr.op === 'string' ? fr.op : 'eq';
            details.push(t('analytics.no_data.detail_filter', {
              field: fr.field, op, value: JSON.stringify(fr.value), defaultValue: `• ${fr.field} ${op} ${JSON.stringify(fr.value)}`, ...RAW,
            }));
          }
        } catch {
          // Silently ignore parsing errors
        }
      }
      break;
    }

    case 'statusComparison':
    case 'statusDistribution': {
      const statusField = String(params.statusField ?? params.paymentStatusField ?? 'status');
      explanation = t('analytics.no_data.status_zero', { defaultValue: 'Não há registros com valores positivos para esta combinação de status e valores.' });
      details.push(t('analytics.no_data.detail_status_field', { field: statusField, defaultValue: `• Campo de status analisado: "${statusField}"`, ...RAW }));
      if (Array.isArray(params.excludeStatuses)) {
        const list = params.excludeStatuses.join(', ');
        details.push(t('analytics.no_data.detail_excluded', { list, defaultValue: `• Status excluídos: ${list}`, ...RAW }));
      }
      break;
    }

    case 'temporalAggregation': {
      const amountField = String(params.amountField ?? 'totalAmount');
      const dateField = String(params.dateField ?? 'date');
      explanation = t('analytics.no_data.temporal_zero', { defaultValue: 'Nenhum valor foi encontrado dentro do período e critérios configurados.' });
      details.push(t('analytics.no_data.detail_value_field', { field: amountField, defaultValue: `• Campo de valor: "${amountField}"`, ...RAW }));
      details.push(t('analytics.no_data.detail_date_field', { field: dateField, defaultValue: `• Campo de data: "${dateField}"`, ...RAW }));
      if (Array.isArray(params.excludeStatuses)) {
        const list = params.excludeStatuses.join(', ');
        details.push(t('analytics.no_data.detail_excluded', { list, defaultValue: `• Status excluídos: ${list}`, ...RAW }));
      }
      break;
    }

    case 'formulaCalculation':
    case 'multiTableCalculation': {
      explanation = t('analytics.no_data.formula_zero', { defaultValue: 'A fórmula foi aplicada, mas o resultado agregado ficou zerado para todos os registros.' });
      if (typeof params.formula === 'string') {
        details.push(t('analytics.no_data.detail_formula', { formula: params.formula, defaultValue: `• Fórmula: ${params.formula}`, ...RAW }));
      }
      if (params.fieldMapping && typeof params.fieldMapping === 'object') {
        const vars = Object.entries(params.fieldMapping as Record<string, unknown>)
          .map(([k, v]) => `${k} → ${v}`)
          .join(', ');
        if (vars) {
          details.push(t('analytics.no_data.detail_mapped', { vars, defaultValue: `• Variáveis mapeadas: ${vars}`, ...RAW }));
        }
      }
      if (params.groupBy === 'period') {
        details.push(t('analytics.no_data.detail_group_period', { defaultValue: '• Agrupamento: período' }));
      } else if (params.groupBy === 'status') {
        details.push(t('analytics.no_data.detail_group_status', { defaultValue: '• Agrupamento: status' }));
      }
      break;
    }

    case 'revenueKpis':
    case 'costKpis':
    case 'profitKpis':
    case 'cashflowKpis': {
      explanation = t('analytics.no_data.kpi_insufficient', { defaultValue: 'Não há dados suficientes para calcular os KPIs. Verifique se existem registros válidos na tabela.' });
      if (Array.isArray(params.excludeStatuses)) {
        const list = params.excludeStatuses.join(', ');
        details.push(t('analytics.no_data.detail_excluded', { list, defaultValue: `• Status excluídos: ${list}`, ...RAW }));
      }
      break;
    }

    case 'profitByDimension': {
      explanation = t('analytics.no_data.dimension_no_revenue', { defaultValue: 'Não há receita no período atual para calcular lucro/custo por dimensão.' });
      if (params.dimensionField) {
        const dimension = String(params.dimensionField);
        details.push(t('analytics.no_data.detail_dimension', { dimension, defaultValue: `• Dimensão: ${dimension}`, ...RAW }));
      }
      break;
    }

    default:
      // Use default explanation
      break;
  }

  return { explanation, details };
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

/**
 * NoDataCard - Displays contextual empty state messages for analytics charts
 */
export default function NoDataCard({ chart }: Omit<NoDataCardProps, 'data'>) {
  const { t } = useTranslation('finance_view');
  const processor = chart.processor;
  const params = chart.params || {};
  const tableKey =
    typeof params.tableId === 'string' ? params.tableId : undefined;

  const { explanation, details } = getEmptyStateInfo(processor, params, t);

  return (
    <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-white/70 dark:bg-neutral-900/60 p-4">
      {/* Title */}
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">
        {chart.title}
      </h3>

      {/* Table Key (if available) */}
      {tableKey && (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
          {t('analytics.no_data.origin', { defaultValue: 'Origem:' })}{' '}
          <span className="font-mono">
            {tableKey.replace('@@PRESET_TABLE_KEY::', '')}
          </span>
        </p>
      )}

      {/* Empty State Icon */}
      <div className="flex justify-center py-4">
        <svg
          className="w-12 h-12 text-gray-300 dark:text-gray-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      </div>

      {/* Explanation */}
      <p className="text-xs text-gray-600 dark:text-gray-300 text-center">
        {explanation}
      </p>

      {/* Details */}
      {details.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-[11px] text-gray-500 dark:text-gray-400">
          {details.map((d, idx) => (
            <li key={idx}>{d}</li>
          ))}
        </ul>
      )}

      {/* Action Hint */}
      <p className="mt-3 text-[10px] text-gray-400 dark:text-gray-500 text-center">
        {t('analytics.no_data.action_hint', { defaultValue: 'Crie registros que atendam a esses critérios para visualizar o gráfico.' })}
      </p>
    </div>
  );
}
