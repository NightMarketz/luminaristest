import { useCallback, useEffect, useState } from 'react';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { CrmService, type CrmAnalyticsBundle, type CrmDatePreset } from '../../../lib/services/crm.service';

const EMPTY: CrmAnalyticsBundle = {
  cards: [], funnel: [], source: [], status: [], bant: [], proposals: [], activities: [],
};

export function useCrmAnalytics() {
  const [datePreset, setDatePreset] = useState<CrmDatePreset>('thisYear');
  const [data, setData] = useState<CrmAnalyticsBundle>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const begin = useLatestRequest();

  // Cadeia de promises (não `async`): o estado só é gravado depois da resposta, nunca direto do efeito.
  const load = useCallback((preset: CrmDatePreset): Promise<void> => {
    const isCurrent = begin();
    return Promise.resolve(CrmService.getAnalytics(preset))
      .then((res) => {
        if (!isCurrent()) return;
        setData(res?.data ?? EMPTY);
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setError(e instanceof Error ? e.message : 'Falha ao carregar analytics do CRM');
        setData(EMPTY);
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, [begin]);

  // Recarga pedida de fora: mostra "carregando" e limpa o erro antes de buscar.
  const reload = useCallback(
    (preset: CrmDatePreset): Promise<void> => {
      setLoading(true);
      setError(null);
      return load(preset);
    },
    [load],
  );

  // Outro período: volta a "carregando" e limpa o erro no render, como o efeito antigo fazia.
  const [seenPreset, setSeenPreset] = useState(datePreset);
  if (seenPreset !== datePreset) {
    setSeenPreset(datePreset);
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    void load(datePreset);
  }, [datePreset, load]);

  const retry = useCallback(() => reload(datePreset), [reload, datePreset]);

  return { datePreset, setDatePreset, data, loading, error, retry };
}
