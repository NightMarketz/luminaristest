import type React from 'react';
import { Modal } from '../../../../components/ui/Modal';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import { formatDate, formatScopeDateTimeBR } from '../../lib/formatDate';
import { formatCentsStr } from '../../lib/taxAssessmentGrid';
import { DESTINO_DA_PENDENCIA, type AbaDestino } from '../../lib/paises/br/obrigacoes';
import { useAccountingT } from '../../lib/useAccountingT';
import { useRotulos } from './ObrigacoesTabela';

/** Chave de `view.tabs.*` das abas para onde uma pendência pode levar. */
const NOME_DA_ABA: Record<AbaDestino, [string, string]> = {
  periodos: ['periodos', 'Períodos'],
  pendencias: ['pendencias', 'Pendências'],
  apuracao: ['apuracao', 'Apuração'],
  compliance: ['compliance', 'Compliance'],
  'perfil-fiscal': ['perfilFiscal', 'Perfil fiscal'],
};

interface Props {
  obrigacao: TaxObligationViewInput;
  onFechar: () => void;
  onIrPara: (aba: AbaDestino) => void;
  /** As ações da obrigação (PR-3), no fim do detalhe. */
  children?: React.ReactNode;
}

export function ObrigacaoDetalhe({ obrigacao: o, onFechar, onIrPara, children }: Props) {
  const { t } = useAccountingT();
  const rotulos = useRotulos();
  const titulo = 'mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-neutral-500';
  return (
    <Modal isOpen onClose={onFechar} title={`${rotulos.obrigacao(o)} · ${rotulos.periodo(o)}`} maxWidth="max-w-2xl" subtitle={null}>
      <div className="p-6 text-sm text-neutral-300">
        <p className="flex flex-wrap items-center gap-2">
          {t('taxObligations.col.due', 'Vencimento')}: {formatDate(o.dueDate)} {rotulos.selo(o)} · {rotulos.situacao(o)}
        </p>
        <p className="text-xs text-neutral-500">{t('taxObligations.detail.source', 'Norma do prazo')}: {o.dueSource}</p>
        {o.notice && <p className="mt-2 text-amber-200">{o.notice}</p>}

        {o.prerequisites.length > 0 && <h4 className={titulo}>{t('taxObligations.col.pendings', 'Pendências')}</h4>}
        <ul className="space-y-2">
          {o.prerequisites.map((p, i) => {
            // Código que a tela não conhece: só o detalhe do servidor, sem atalho.
            const conhecido = Object.prototype.hasOwnProperty.call(DESTINO_DA_PENDENCIA, p.code);
            const destino = conhecido ? DESTINO_DA_PENDENCIA[p.code] : null;
            const aba = destino ? NOME_DA_ABA[destino] : undefined;
            return (
              <li key={`${p.code}-${i}`} className="rounded-xl border border-neutral-800 p-3">
                {conhecido && <p className="font-medium">{t(`taxObligations.prerequisite.${p.code}`, p.code)}</p>}
                <p className="text-xs text-neutral-400">{p.detail}</p>
                {destino && aba && (
                  <button type="button" onClick={() => onIrPara(destino)} className="mt-1 text-xs font-semibold text-emerald-400 hover:underline">
                    {t('taxObligations.detail.goTo', 'Ir para {{aba}}', { aba: t(`view.tabs.${aba[0]}`, aba[1]) })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {o.preview && (
          <>
            <h4 className={titulo}>{t('taxObligations.detail.preview', 'Prévia')}</h4>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-neutral-500">
                  <th>{t('taxObligations.detail.tax', 'Tributo')}</th>
                  <th className="text-right">{t('taxObligations.detail.base', 'Base')}</th>
                  <th className="text-right">{t('taxObligations.detail.due', 'Devido')}</th>
                  <th className="text-right">{t('taxObligations.col.payable', 'A pagar')}</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {Object.entries(o.preview.taxes).map(([tributo, v]) => (
                  <tr key={tributo}>
                    <td>{tributo}</td>
                    <td className="text-right">{v.baseCents === null ? '—' : formatCentsStr(v.baseCents)}</td>
                    <td className="text-right">{formatCentsStr(v.dueCents)}</td>
                    <td className="text-right">{formatCentsStr(v.payableCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {o.preview.notices.length > 0 && <h4 className={titulo}>{t('taxObligations.detail.notices', 'Avisos')}</h4>}
            <ul className="space-y-1">
              {o.preview.notices.map((n, i) => (
                <li key={`${n.code}-${i}`} className="text-xs">
                  <span className="font-medium">{t(`taxObligations.notice.${n.code}`, n.code)}</span> {n.detail}
                  {n.blocking && <span className="ml-1 text-red-300">{t('taxObligations.detail.blocking', 'Impede a confirmação automática')}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-neutral-500">
              {t('taxObligations.detail.calculatedAt', 'Calculado em {{data}}', { data: formatScopeDateTimeBR(o.preview.calculatedAt) })}
            </p>
          </>
        )}
        {children}
      </div>
    </Modal>
  );
}
