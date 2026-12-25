import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import { formatDate } from '../../lib/formatDate';
import { formatCentsStr } from '../../lib/taxAssessmentGrid';
import { OBRIGACOES_UI, formatarPeriodo } from '../../lib/paises/br/obrigacoes';
import { useAccountingT } from '../../lib/useAccountingT';

type Item = TaxObligationViewInput;

const SELO = {
  OVERDUE: ['Vencida', 'bg-red-600/15 text-red-300'],
  DUE_SOON: ['Vence em breve', 'bg-amber-600/15 text-amber-300'],
  ON_TIME: ['No prazo', 'bg-emerald-600/15 text-emerald-300'],
} as const;

const SITUACAO: Record<Item['state'], string> = {
  EXPECTED: 'Prevista',
  AWAITING_PREREQUISITE: 'Com pendência',
  PREVIEW_CALCULATED: 'Prévia calculada',
  CONFIRMED: 'Apuração confirmada',
  FILE_GENERATED: 'Arquivo gerado, falta entregar',
  AWAITING_HUMAN: 'Falta o seu passo',
  COMPLETED: 'Concluída',
  WAIVED: 'Dispensada',
};

/**
 * Rótulos derivados do que o servidor mandou. "Pago" só no que uma pessoa marcou; "Entregue", também no que tem registro
 * próprio. O registro do DAS diz que a guia existe, não que foi paga.
 */
export function useRotulos() {
  const { t } = useAccountingT();
  return {
    obrigacao: (o: Item) => t(`taxObligations.obligation.${o.obligation}`, o.obligation),
    periodo: (o: Item) => formatarPeriodo(o.period, (chave, padrao, valores) => t(chave, padrao, valores ?? {})),
    situacao: (o: Item) => {
      const ui = OBRIGACOES_UI[o.obligation];
      if (o.state === 'COMPLETED' && ui && (o.marked || ui.registroProprio)) {
        if (ui.tipo === 'DECLARACAO') return t('taxObligations.done.filed', 'Entregue');
        return o.marked ? t('taxObligations.done.paid', 'Pago') : t('taxObligations.done.registered', 'Guia registrada');
      }
      return t(`taxObligations.state.${o.state}`, SITUACAO[o.state]);
    },
    selo: (o: Item) =>
      o.dueStatus && (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[o.dueStatus][1]}`}>
          {t(`taxObligations.dueStatus.${o.dueStatus}`, SELO[o.dueStatus][0])}
        </span>
      ),
  };
}

/** Soma do a pagar da prévia; obrigação sem prévia (declaração) não tem valor. */
const aPagar = (o: Item) =>
  o.preview ? formatCentsStr(Object.values(o.preview.taxes).reduce((s, v) => s + BigInt(v.payableCents), BigInt(0)).toString()) : '—';

export function ObrigacoesTabela({ itens, onAbrir }: { itens: Item[]; onAbrir: (id: string) => void }) {
  const { t } = useAccountingT();
  const rotulos = useRotulos();
  const th = 'px-3 py-2.5 font-medium';
  const td = 'px-3 py-2 text-xs';
  return (
    <div className="overflow-x-auto rounded-2xl border border-neutral-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-800 text-left text-neutral-400">
            <th className={th}>{t('taxObligations.col.obligation', 'Obrigação')}</th>
            <th className={th}>{t('taxObligations.col.period', 'Período')}</th>
            <th className={th}>{t('taxObligations.col.due', 'Vencimento')}</th>
            <th className={th}>{t('taxObligations.col.state', 'Situação')}</th>
            <th className={`${th} text-right`}>{t('taxObligations.col.payable', 'A pagar')}</th>
            <th className={`${th} text-right`}>{t('taxObligations.col.pendings', 'Pendências')}</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((o) => (
            <tr key={o.id} data-testid={`obrigacao-${o.id}`} className="border-b border-neutral-800/60 last:border-0">
              <td className={td}>
                <button type="button" onClick={() => onAbrir(o.id)} className="font-semibold text-emerald-400 hover:underline">{rotulos.obrigacao(o)}</button>
              </td>
              <td className={td}>{rotulos.periodo(o)}</td>
              <td className={td}><span className="mr-2">{formatDate(o.dueDate)}</span>{rotulos.selo(o)}</td>
              <td className={td}>{rotulos.situacao(o)}</td>
              <td className={`${td} text-right font-mono`}>{aPagar(o)}</td>
              <td className={`${td} text-right font-mono`}>{o.prerequisites.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
