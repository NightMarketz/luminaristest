import { useEffect, useState } from 'react';
import { withholdingsService, type SufferedWithholdingTotal } from '../../../lib/services/withholdings.service';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { formatDate, scopeToday } from '../lib/formatDate';
import { resolveError } from '../lib/resolveError';
import { formatCentsStr } from '../lib/taxAssessmentGrid';
import { useAccountingT } from '../lib/useAccountingT';

/** RETENCOES-FONTE item 27: o que os clientes retiveram no mês (data do recebimento), por imposto e com cada comprovante. */
export function SufferedWithholdingSummary({ unitId }: { unitId: string }) {
  const { t, tRef } = useAccountingT();
  const [month, setMonth] = useState(() => scopeToday().slice(0, 7));
  const [totals, setTotals] = useState<SufferedWithholdingTotal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const begin = useLatestRequest();

  useEffect(() => {
    const isCurrent = begin();
    setTotals(null);
    setError(null);
    if (!month) return;
    withholdingsService.summary(unitId, month).then(
      (s) => {
        if (isCurrent()) setTotals(s.sofridas);
      },
      (e: unknown) => {
        if (isCurrent()) setError(resolveError(e, tRef.current('contasAReceber.withheldSummary.error', 'Erro ao carregar os impostos retidos.')));
      },
    );
  }, [unitId, month, begin, tRef]);

  return (
    <section className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4" aria-label={t('contasAReceber.withheldSummary.title', 'Impostos retidos pelos clientes')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-200">{t('contasAReceber.withheldSummary.title', 'Impostos retidos pelos clientes')}</h3>
          <p className="text-xs text-neutral-500">{t('contasAReceber.withheldSummary.subtitle', 'Vale o mês em que o dinheiro foi recebido.')}</p>
        </div>
        <input
          type="month"
          aria-label={t('contasAReceber.withheldSummary.month', 'Mês do recebimento')}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none"
        />
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {!error && month && !totals && <p className="text-sm text-neutral-500">{t('contasAReceber.withheldSummary.loading', 'Carregando…')}</p>}
      {totals?.length === 0 && <p className="text-sm text-neutral-500">{t('contasAReceber.withheldSummary.empty', 'Nenhum imposto retido neste mês.')}</p>}
      {totals?.map((s) => (
        <details key={s.tributo} className="rounded-xl border border-neutral-800 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-neutral-200">
            <span className="font-medium">{s.tributo}</span>
            <span className="ml-3 tabular-nums">{formatCentsStr(s.totalCents)}</span>
            <span className="ml-3 text-xs text-neutral-500">{t('contasAReceber.withheldSummary.count', 'Comprovantes: {{total}}', { total: s.linhas })}</span>
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs text-neutral-300">
              <thead>
                <tr className="text-left text-neutral-500">
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.received', 'Recebido em')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.customer', 'Cliente')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.invoice', 'Título')}</th>
                  <th className="py-1 pr-3 font-medium">{t('contasAReceber.withheldSummary.document', 'Comprovante')}</th>
                  <th className="py-1 text-right font-medium">{t('contasAReceber.withheldSummary.amount', 'Retido')}</th>
                </tr>
              </thead>
              <tbody>
                {s.documentos.map((d, i) => (
                  <tr key={`${d.receivableId}-${i}`} className="border-t border-neutral-800">
                    <td className="py-1 pr-3">{formatDate(d.recebimento)}</td>
                    <td className="py-1 pr-3">{d.cliente || '—'}</td>
                    <td className="py-1 pr-3">{d.titulo ?? '—'}</td>
                    <td className="py-1 pr-3">{d.documento ?? '—'}</td>
                    <td className="py-1 text-right tabular-nums">{formatCentsStr(d.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </section>
  );
}
