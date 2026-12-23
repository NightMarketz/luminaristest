import { useEffect, useState } from 'react';
import { withholdingsService, type SufferedWithholdingTotal } from '../../../lib/services/withholdings.service';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { resolveError } from '../lib/resolveError';

/** RETENCOES-FONTE item 27: busca o que os clientes retiveram no mês (data do recebimento). `totals` nulo = carregando. */
export function useSufferedWithholdings(unitId: string, month: string, errorFallback: string) {
  const [totals, setTotals] = useState<SufferedWithholdingTotal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const begin = useLatestRequest();

  const key = `${unitId}|${month}|${errorFallback}`;
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setTotals(null);
    setError(null);
  }

  useEffect(() => {
    const isCurrent = begin();
    if (!month) return;
    withholdingsService.summary(unitId, month).then(
      (s) => {
        if (isCurrent()) setTotals(s.sofridas);
      },
      (e: unknown) => {
        if (isCurrent()) setError(resolveError(e, errorFallback));
      },
    );
  }, [unitId, month, begin, errorFallback]);

  return { totals, error };
}
