import { useTranslation } from 'next-i18next';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { formatCents } from '../lib/formatCents';
import { SUFFERED_TRIBUTOS, nextWithholdingRow, type SufferedTributo, type WithholdingRow } from '../lib/sufferedWithholding';

const input =
  'rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none';

interface Props {
  rows: WithholdingRow[];
  onChange: (rows: WithholdingRow[]) => void;
  totalCents: number;
  cashCents: number;
}

/** BE-INCR-RETENCOES-FONTE item 24 na tela: o que o cliente reteve e o que, por isso, entra de fato no banco. */
export function SufferedWithholdingFields({ rows, onChange, totalCents, cashCents }: Props) {
  const { t } = useTranslation('accounting');
  const next = nextWithholdingRow(rows);
  const patch = (i: number, p: Partial<WithholdingRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const tributoLabel = t('contasAReceber.withholding.tributo', 'Imposto retido');
  const amountLabel = t('contasAReceber.withholding.amount', 'Valor retido (R$)');
  const documentLabel = t('contasAReceber.withholding.document', 'Nº do comprovante');

  return (
    <div className="space-y-2">
      <span className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
        {t('contasAReceber.withholding.title', 'Impostos retidos pelo cliente')}
      </span>
      {rows.map((r, i) => (
        <div key={r.tributo} className="flex items-center gap-2">
          <select
            aria-label={tributoLabel}
            value={r.tributo}
            onChange={(e) => patch(i, { tributo: e.target.value as SufferedTributo })}
            className={`${input} w-28`}
          >
            {SUFFERED_TRIBUTOS.filter((x) => x === r.tributo || !rows.some((o) => o.tributo === x)).map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
          <input
            aria-label={amountLabel}
            placeholder={amountLabel}
            inputMode="decimal"
            value={r.amount}
            onChange={(e) => patch(i, { amount: e.target.value })}
            className={`${input} w-36 tabular-nums`}
          />
          <input
            aria-label={documentLabel}
            placeholder={documentLabel}
            maxLength={60}
            value={r.documento}
            onChange={(e) => patch(i, { documento: e.target.value })}
            className={`${input} min-w-0 flex-1`}
          />
          <button
            type="button"
            aria-label={t('contasAReceber.withholding.remove', 'Remover {{tributo}}', { tributo: r.tributo })}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            className="p-2 text-neutral-500 hover:text-red-300"
          >
            <FiTrash2 size={14} />
          </button>
        </div>
      ))}
      {next && (
        <button
          type="button"
          onClick={() => onChange([...rows, next])}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200"
        >
          <FiPlus size={12} /> {t('contasAReceber.withholding.add', 'O cliente reteve imposto')}
        </button>
      )}
      {rows.length > 0 && (
        <p role="status" className="text-xs text-neutral-400">
          {t('contasAReceber.withholding.summary', 'Retido: {{total}} · Entra no banco: {{cash}}. Vale a regra da data do recebimento.', {
            total: formatCents(totalCents),
            cash: formatCents(cashCents),
          })}
        </p>
      )}
    </div>
  );
}
