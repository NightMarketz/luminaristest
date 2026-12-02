import { useEffect, useState } from 'react';
import { loadCrmReportTemplates, type CrmReportTemplate } from '../../../lib/services/crmReports.service';
import type { MoneyCurrencyPairs } from '../lib/reportBuilder';

/**
 * Modelos prontos e pares valor→moeda do builder (FE-INCR-CRM-REPORT-BUILDER PR-C, item 19; `GET
 * /api/crm/reports/templates`, buscado uma vez por `loadCrmReportTemplates`).
 *
 * Forma: `templates`, `pairs`, `loading` e `error` soltos, sem a união do BRIEF §5.2 (já era assim antes do
 * view-via-hook), e `pairsNow`, uma leitura imperativa que não é ação de escrita — o builder precisa dos pares
 * dentro de um handler async, quando o estado do render pode ainda não ter chegado.
 */
export interface ReportTemplatesState {
  templates: CrmReportTemplate[];
  /** `null` enquanto carrega ou se falhar. Sem os pares, o editor não sabe o que é dinheiro com moeda, então fica bloqueado. */
  pairs: MoneyCurrencyPairs | null;
  loading: boolean;
  error: boolean;
  /** Pares do BE dentro de um handler async; falha → `null` (o editor fica bloqueado e o aviso aparece). */
  pairsNow: () => Promise<MoneyCurrencyPairs | null>;
}

type Loaded = Omit<ReportTemplatesState, 'pairsNow'>;

const pairsNow = (): Promise<MoneyCurrencyPairs | null> =>
  loadCrmReportTemplates()
    .then((d) => d.moneyCurrencyPairs)
    .catch(() => null);

export function useReportTemplates(): ReportTemplatesState {
  const [state, setState] = useState<Loaded>({ templates: [], pairs: null, loading: true, error: false });

  useEffect(() => {
    let alive = true;
    loadCrmReportTemplates()
      .then((data) => {
        if (alive) setState({ templates: data.templates, pairs: data.moneyCurrencyPairs, loading: false, error: false });
      })
      .catch(() => {
        if (alive) setState({ templates: [], pairs: null, loading: false, error: true });
      });
    return () => {
      alive = false;
    };
  }, []);

  return { ...state, pairsNow };
}
