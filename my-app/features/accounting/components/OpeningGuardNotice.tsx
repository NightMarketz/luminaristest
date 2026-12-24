'use client';

import { useAccountingT } from '../lib/useAccountingT';
import { formatCents } from '../lib/formatCents';
import { formatDate } from '../lib/formatDate';
import type { InventoryListViewInput } from '../../../types/contracts/accounting/InventoryDto.gen';

/**
 * O que o sistema fez sozinho quando o balanço de abertura trouxe um estoque que a carga inicial já tinha lançado
 * (EV-16): quanto compensou, em quais lançamentos, e o que parou.
 */
export function OpeningGuardNotice({ guard }: { guard: NonNullable<InventoryListViewInput['openingGuard']> }) {
  const { t } = useAccountingT();
  const reasonText = (reason: string) => {
    const generic = t('importExport.openingGuard.reason.UNKNOWN', 'o lançamento não terminou');
    return t(`importExport.openingGuard.reason.${reason}`, generic);
  };

  return (
    <div role="status" className="mt-4 space-y-2 rounded-2xl border border-amber-900/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-200 break-words">
      {guard.compensatedCents > 0 && (
        <p>{t('importExport.openingGuard.compensated', 'O balanço trouxe estoque que a carga inicial já tinha lançado. Compensado pelo sistema:')} <strong>{formatCents(guard.compensatedCents)}</strong></p>
      )}
      {guard.uncoveredCents > 0 && (
        <p>{t('importExport.openingGuard.uncovered', 'Estoque que o balanço deixou de cobrir, lançado pelo sistema:')} <strong>{formatCents(guard.uncoveredCents)}</strong></p>
      )}
      {guard.entries.length > 0 && (
        <ul className="list-disc pl-5">
          {guard.entries.map((e) => (
            <li key={e.entryId}>
              {t('importExport.openingGuard.entry', 'Lançamento de')} {formatDate(e.date)}: {formatCents(e.cents)} (
              {e.kind === 'compensation'
                ? t('importExport.openingGuard.compensation', 'compensação do estoque já contado')
                : t('importExport.openingGuard.uncoveredKind', 'estoque sem cobertura do balanço')}
              )
            </li>
          ))}
        </ul>
      )}
      {guard.stopped.length > 0 && (
        <div>
          <p>{t('importExport.openingGuard.stopped', 'Ficou parado (resolva em Estoque, aba Ajustes):')}</p>
          <ul className="list-disc pl-5">
            {guard.stopped.map((s) => <li key={s.adjustmentId}>{reasonText(s.reason)}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
