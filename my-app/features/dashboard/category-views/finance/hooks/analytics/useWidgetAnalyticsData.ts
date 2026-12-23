'use client';

import { useState, useEffect } from 'react';

import { FinanceService } from '../../services/FinanceService';
import type {
  AnalyticsPresetGroup,
  ChartData,
  UseAnalyticsDataOptions,
  ChartPreset,
  ChartDataPoint,
  DatePreset,
} from '../../types';



function normalizeChartData(body: unknown): ChartData {
  const rootData = (body as { data?: unknown })?.data ?? body;
  if (Array.isArray(rootData)) return { chart: null, data: rootData };
  if (rootData && typeof rootData === 'object') {
    const rd = rootData as { chart?: ChartPreset; data?: ChartDataPoint[]; error?: string };
    if (Array.isArray(rd.data)) return { chart: rd.chart ?? null, data: rd.data, error: rd.error };
    const b = body as { data?: { chart?: ChartPreset; data?: ChartDataPoint[]; error?: string } };
    if (Array.isArray(b?.data?.data)) return { chart: b?.data?.chart ?? null, data: b?.data?.data, error: b?.data?.error };
    const maybeArray = Object.entries(rootData).map(([name, value]) => ({
      name,
      value: typeof value === 'number' ? value : Number(value) || 0,
    }));
    return { chart: null, data: maybeArray };
  }
  return { chart: null, data: [] };
}

interface UseWidgetAnalyticsDataOptions extends UseAnalyticsDataOptions {
  chartKey?: string; // If provided, fetches data for this chart
}

/**
 * Super-lightweight hook for single Dashboard Widgets.
 * Does NOT fetch all charts. Fetches only the presets, and the specifically requested chart.
 */
export function useWidgetAnalyticsData(options: UseWidgetAnalyticsDataOptions = {}) {
  const { presetKey, chartKey } = options;


  const [datePreset, setDatePreset] = useState<DatePreset>('thisMonth');
  const [presetGroups, setPresetGroups] = useState<AnalyticsPresetGroup[]>([]);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  
  const [loadingPresets, setLoadingPresets] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pedido novo: liga o "carregando" no render. Sem chartKey, o gráfico some.
  const presetsRequest = `${presetKey}|${datePreset}`;
  const [seenPresetsRequest, setSeenPresetsRequest] = useState(presetsRequest);
  if (seenPresetsRequest !== presetsRequest) {
    setSeenPresetsRequest(presetsRequest);
    setLoadingPresets(true);
  }
  const chartRequest = chartKey ? `${chartKey}|${presetKey}|${datePreset}` : null;
  const [seenChartRequest, setSeenChartRequest] = useState<{ key: string | null } | null>(null);
  if (seenChartRequest === null || seenChartRequest.key !== chartRequest) {
    setSeenChartRequest({ key: chartRequest });
    if (chartRequest === null) setChartData(null);
    setLoadingData(chartRequest !== null);
  }

  // Fetch presets metadata on mount
  useEffect(() => {
    const abortController = new AbortController();

    new Promise<unknown>((resolve) => {
        const search = new URLSearchParams({ datePreset });
        const url = presetKey
          ? `/analytics/presets/${encodeURIComponent(presetKey)}?${search.toString()}`
          : `/analytics/presets?${search.toString()}`;

        resolve(FinanceService.getCustomData(url));
    })
      .then((body) => {
        if (abortController.signal.aborted) return;
        setPresetGroups(Array.isArray((body as { data?: unknown })?.data) ? (body as { data: AnalyticsPresetGroup[] }).data : []);
      })
      .catch((err: unknown) => {
        if (abortController.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
        setError(err instanceof Error ? err.message : 'error_loading_presets');
      })
      .finally(() => {
        if (!abortController.signal.aborted) setLoadingPresets(false);
      });

    return () => abortController.abort();
  }, [presetKey, datePreset]);

  // Fetch actual graph data only when chartKey is defined
  useEffect(() => {
    if (!chartKey) return;

    const abortController = new AbortController();

    new Promise<unknown>((resolve) => resolve(FinanceService.fetchChartData(chartKey, datePreset, presetKey)))
      .then((body) => {
        if (abortController.signal.aborted) return;
        const normalized = normalizeChartData(body);
        setChartData(normalized);
        if (normalized.error) {
          setError(normalized.error);
        } else {
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (abortController.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
        setError(err instanceof Error ? err.message : 'error_loading_chart_data');
        setChartData({ chart: null, data: [] });
      })
      .finally(() => {
        if (!abortController.signal.aborted) setLoadingData(false);
      });

    return () => abortController.abort();
  }, [chartKey, presetKey, datePreset]);

  return {
    presetGroups,
    chartData,
    loadingPresets,
    loadingData,
    error,
    datePreset,
    setDatePreset,
  };
}
