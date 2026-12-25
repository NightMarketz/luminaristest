// React default import: tsconfig usa jsx:"preserve", e o vitest transforma o JSX no runtime clássico.
import React, { useState } from 'react';
import { useConfirmModal } from '../../../../components/ui/feedback/useConfirmModal';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import type { Marca } from '../../hooks/useCalendarioFiscal';
import { OBRIGACOES_UI, type AbaDestino } from '../../lib/paises/br/obrigacoes';
import { useAccountingT } from '../../lib/useAccountingT';
import type { EntradaIrpjCsll, PeriodoApuracao } from '../apuracao/entradaIrpjCsll';
import { Field, inputClass } from '../spedFormParts';
import type { ApurarPedido } from '../TaxAssessmentPanel';
import { InformarDadosModal } from './InformarDadosModal';
import { useRotulos } from './ObrigacoesTabela';

interface Props {
  obrigacao: TaxObligationViewInput;
  erro: string | null;
  podeEscrever: boolean;
  ocupado: boolean;
  onMarcar: (marca: Marca) => Promise<boolean>;
  onDesfazer: () => Promise<boolean>;
  onRecalcular: () => Promise<boolean>;
  onInformar: (entrada: EntradaIrpjCsll) => Promise<boolean>;
  onConferir: (pedido: ApurarPedido) => void;
  onIrPara: (aba: AbaDestino) => void;
}

const botao = 'rounded-xl border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-50';
const principal = 'rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50';

/** As situações em que o servidor ainda recalcula (`REEVALUATED`); fora delas a entrada volta 409. */
const RECALCULADAS: readonly string[] = ['EXPECTED', 'AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'AWAITING_HUMAN'];

/** O que a pessoa faz com uma obrigação (FE-INCR-AGENDA-FISCAL PR-3). Quem decide se vale é o servidor. */
export function ObrigacaoAcoes({ obrigacao: o, erro, podeEscrever, ocupado, onMarcar, onDesfazer, onRecalcular, onInformar, onConferir, onIrPara }: Props) {
  const { t } = useAccountingT();
  const { confirm, confirmNode } = useConfirmModal();
  const [form, setForm] = useState<'entrega' | 'dispensa' | null>(null);
  const [texto, setTexto] = useState('');
  const [faltaMotivo, setFaltaMotivo] = useState(false);
  const [informando, setInformando] = useState(false);
  const rotulos = useRotulos();
  const ui = OBRIGACOES_UI[o.obligation];
  const aberta = o.state !== 'COMPLETED' && o.state !== 'WAIVED';
  const marcavel = aberta && !!ui?.aceitaMarcacao;
  const recebeEntrada = !!ui?.entrada && o.sourceId === null && RECALCULADAS.includes(o.state);
  const registro = aberta ? ui?.registrarEm : undefined;

  function abrir(qual: 'entrega' | 'dispensa' | null) {
    setForm(qual);
    setTexto('');
    setFaltaMotivo(false);
  }

  async function marcar(marca: Marca) {
    if (await onMarcar(marca)) abrir(null);
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valor = texto.trim();
    if (form === 'entrega') return void marcar({ state: 'COMPLETED', kind: 'FILED', ...(valor ? { receipt: valor } : {}) });
    if (!valor) return setFaltaMotivo(true);
    void marcar({ state: 'WAIVED', kind: 'WAIVED', reason: valor });
  }

  const desfazer = () =>
    void confirm({
      title: t('taxObligations.mark.undoTitle', 'Desfazer a marcação?'),
      message: t('taxObligations.mark.undoMessage', 'A obrigação volta a Prevista, e o que a marcação registrou (recibo ou motivo) sai dela.'),
      confirmLabel: t('taxObligations.mark.undoConfirm', 'Sim, desfazer'),
      cancelLabel: t('taxObligations.mark.cancel', 'Cancelar'),
      variant: 'warning',
      onConfirm: async () => { await onDesfazer(); },
    });

  return (
    <div className="mt-4">
      {erro && !informando && <div role="alert" className="mb-2 rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">{erro}</div>}
      {podeEscrever && !form && (
        <div className="flex flex-wrap gap-2">
          {marcavel && (ui.tipo === 'PAGAMENTO' ? (
            <button type="button" disabled={ocupado} onClick={() => void marcar({ state: 'COMPLETED', kind: 'PAID' })} className={principal}>
              {t('taxObligations.mark.paid', 'Marcar como paga')}
            </button>
          ) : (
            <button type="button" disabled={ocupado} onClick={() => abrir('entrega')} className={principal}>
              {t('taxObligations.mark.filed', 'Marcar como entregue')}
            </button>
          ))}
          {registro && (
            <button type="button" onClick={() => onIrPara(registro.aba)} className={principal}>
              {t(`taxObligations.mark.${registro.chave}`, registro.texto)}
            </button>
          )}
          {marcavel && (
            <button type="button" disabled={ocupado} onClick={() => abrir('dispensa')} className={botao}>
              {t('taxObligations.mark.waive', 'Não é devida')}
            </button>
          )}
          {o.marked && (
            <button type="button" disabled={ocupado} onClick={desfazer} className={botao}>
              {t('taxObligations.mark.undo', 'Desfazer')}
            </button>
          )}
          {recebeEntrada && o.preview && (
            <button type="button" onClick={() => onConferir({ periodo: o.period.slice(5) as PeriodoApuracao, entrada: o.informedInput as EntradaIrpjCsll | null })} className={principal}>
              {t('taxObligations.informar.conferir', 'Conferir e confirmar')}
            </button>
          )}
          {recebeEntrada && (
            <button type="button" disabled={ocupado} onClick={() => setInformando(true)} className={botao}>
              {t('taxObligations.informar.abrir', 'Informar dados')}
            </button>
          )}
          {aberta && (
            <button type="button" disabled={ocupado} onClick={() => void onRecalcular()} className={botao}>
              {t('taxObligations.mark.recalculate', 'Recalcular esta')}
            </button>
          )}
        </div>
      )}
      {podeEscrever && form && (
        <form onSubmit={salvar} className="space-y-2">
          <Field label={form === 'entrega' ? t('taxObligations.mark.receipt', 'Recibo (opcional)') : t('taxObligations.mark.reason', 'Motivo')}>
            <input
              value={texto}
              maxLength={form === 'entrega' ? 120 : 500}
              aria-invalid={faltaMotivo}
              onChange={(e) => { setTexto(e.target.value); setFaltaMotivo(false); }}
              className={inputClass}
            />
          </Field>
          {faltaMotivo && <p className="text-xs text-red-300">{t('taxObligations.mark.reasonRequired', 'Informe o motivo.')}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={ocupado} className={principal}>{t('taxObligations.mark.save', 'Salvar')}</button>
            <button type="button" onClick={() => abrir(null)} className={botao}>{t('taxObligations.mark.cancel', 'Cancelar')}</button>
          </div>
        </form>
      )}
      {informando && (
        <InformarDadosModal
          periodo={o.period.slice(5) as PeriodoApuracao}
          rotuloPeriodo={rotulos.periodo(o)}
          inicial={o.informedInput as EntradaIrpjCsll | null}
          erro={erro}
          ocupado={ocupado}
          onSalvar={(entrada) => void onInformar(entrada).then((gravou) => { if (gravou) setInformando(false); })}
          onClose={() => setInformando(false)}
        />
      )}
      {confirmNode}
    </div>
  );
}
