import React, { useState } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { Modal } from '../../../../components/ui/Modal';
import type { TaxAssessment } from '../../../../lib/services/taxAssessments.service';
import { useApuracaoIrpjCsll } from '../../hooks/useApuracaoIrpjCsll';
import { formatCentsStr } from '../../lib/taxAssessmentGrid';
import { useAccountingT } from '../../lib/useAccountingT';
import { EntradaIrpjCsllCampos } from './EntradaIrpjCsllCampos';
import { deducaoDaSugestao, formDaEntrada, toEntrada, type EntradaForm, type EntradaIrpjCsll, type FalhaEntrada, type PeriodoApuracao } from './entradaIrpjCsll';

interface Props {
  unitId: string;
  ano: number;
  periodo: PeriodoApuracao;
  /** As confirmadas do período (0 a 2). Havendo, confirmar de novo as substitui. */
  vivas: readonly TaxAssessment[];
  /** Os períodos seguintes já confirmados: na substituição eles caem junto e se refazem na ordem. */
  seguintes: readonly string[];
  /** O que já foi informado para o período: no calendário ou, na falta, na última apuração dele. */
  entradaInicial?: EntradaIrpjCsll | null;
  /** A entrada veio da última apuração. Substituir partindo do formulário vazio perderia as deduções sem aviso. */
  reaproveitada?: boolean;
  onClose: () => void;
  onConfirmada: () => void;
  /** A confirmação falhou: a lista da tela pode estar velha. */
  onFalhaAoConfirmar: () => void;
}

/**
 * Apurar IRPJ/CSLL de um período (FE-INCR-TAX-ASSESSMENT itens 5 e 6; F-4 a): informar → prévia → confirmar com o valor que a
 * prévia mostrou. A prévia vale para o que foi informado E para as confirmadas que ela substituiria: mudou um dos dois, o
 * botão de confirmar some até calcular de novo. O pai monta com `key` por unidade, ano e período.
 */
export function ApuracaoIrpjCsllModal({ unitId, ano, periodo, vivas, seguintes, entradaInicial, reaproveitada, onClose, onConfirmada, onFalhaAoConfirmar }: Props) {
  const { t } = useAccountingT();
  const [form, setForm] = useState<EntradaForm>(() => formDaEntrada(entradaInicial));
  const [inicial] = useState(() => JSON.stringify(form));
  const [falha, setFalha] = useState<FalhaEntrada | null>(null);
  const supersedesIds = vivas.map((v) => v.id).sort();
  const lida = toEntrada(form, periodo);
  const { previa, erro, busy, calcular, confirmar, limparErro } = useApuracaoIrpjCsll({
    unitId, ano, periodo, entrada: lida.ok ? lida.entrada : null, supersedesIds, onConfirmada, onFalhaAoConfirmar,
  });
  const linhas = previa ? [previa.irpj, previa.csll] : [];

  function mudar(f: EntradaForm) {
    setForm(f);
    setFalha(null);
    limparErro();
  }

  function aoCalcular() {
    if (lida.ok) void calcular();
    else setFalha(lida);
  }

  const btn = 'inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50';
  const campos = [
    ['base', 'Base', 'baseCents'],
    ['devido', 'Devido', 'devidoCents'],
    ['deducoes', 'Deduções', 'deducoesCents'],
    ['saldoNegativo', 'Saldo negativo', 'saldoNegativoCents'],
    ['aPagar', 'A pagar', 'aPagarCents'],
  ] as const;

  return (
    <Modal
      isOpen
      onClose={() => { if (busy !== 'confirmar') onClose(); }}
      isDirty={JSON.stringify(form) !== inicial}
      title={t('taxAssessment.apurar.titulo', 'Apurar IRPJ e CSLL · {{periodo}}/{{ano}}', { periodo, ano: String(ano) })}
      subtitle={null}
      themeColor="bg-emerald-600"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5 p-6 text-sm">
        {reaproveitada && <p className="text-xs text-amber-200">{t('taxAssessment.apurar.reaproveitado', 'Preenchido com o que foi informado na última apuração deste período. Confira antes de calcular.')}</p>}
        <EntradaIrpjCsllCampos periodo={periodo} form={form} onChange={mudar} falha={falha} />

        {erro && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">{erro}</div>}

        {previa && (
          <section data-testid="previa-irpj-csll" className="space-y-3 rounded-2xl border border-neutral-800 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('taxAssessment.apurar.previa', 'Prévia, ainda não gravada')}</h3>
            <table className="w-full text-left">
              <thead className="text-xs text-neutral-500">
                <tr><th className="py-1 pr-2" />{linhas.map((l) => <th key={l.tributo} className="py-1 pr-2 font-medium">{l.tributo}</th>)}</tr>
              </thead>
              <tbody className="text-neutral-200">
                {campos.map(([k, rotulo, campo]) => (
                  <tr key={k} className={k === 'aPagar' ? 'font-semibold' : ''}>
                    <td className="py-1 pr-2 text-neutral-400">{t(`taxAssessment.detail.${k}`, rotulo)}</td>
                    {linhas.map((l) => <td key={l.tributo} data-testid={`previa-${l.tributo}-${k}`} className="py-1 pr-2 font-mono">{formatCentsStr(l[campo])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>

            {previa.avisos.length > 0 && (
              <ul role="status" className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {previa.avisos.map((a) => <li key={a} className="flex items-start gap-2"><FiAlertTriangle className="mt-0.5 shrink-0" size={12} />{a}</li>)}
              </ul>
            )}

            {previa.retencoesSugeridas.length > 0 && (
              <div data-testid="retencoes-sugeridas" className="space-y-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                <p>{t('taxAssessment.apurar.retencoes', 'Há imposto retido por clientes neste período que ainda não foi deduzido:')}</p>
                <ul>{previa.retencoesSugeridas.map((s) => <li key={`${s.tributo}-${s.tipo}`}>{s.tributo}: <span className="font-mono">{formatCentsStr(s.valorCents)}</span></li>)}</ul>
                <button type="button" onClick={() => mudar({ ...form, deducoes: [...form.deducoes, ...previa.retencoesSugeridas.map(deducaoDaSugestao)] })} className="font-semibold underline">
                  {t('taxAssessment.apurar.usarRetencoes', 'Incluir como dedução')}
                </button>
              </div>
            )}

            <details>
              <summary className="cursor-pointer text-xs text-neutral-400">{t('taxAssessment.detail.memoria', 'Memória de cálculo')}</summary>
              {linhas.map((l) => (
                <ul key={l.tributo} className="mt-2 space-y-1 text-xs text-neutral-300">
                  {l.memoria.map((m, i) => (
                    <li key={`${m.codigo}-${i}`} className="flex justify-between gap-3">
                      <span>{l.tributo} · {m.descricao} <span className="text-neutral-500">({m.fonte})</span></span>
                      <span className="shrink-0 font-mono">{formatCentsStr(m.valorCents)}</span>
                    </li>
                  ))}
                </ul>
              ))}
            </details>

            {vivas.length > 0 && (
              <div data-testid="aviso-substituicao" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <p>{t('taxAssessment.apurar.substitui', 'Este período já está confirmado. Confirmar agora substitui a apuração anterior e estorna a provisão dela.')}</p>
                {seguintes.length > 0 && (
                  <p>{t('taxAssessment.apurar.cascata', 'Estes períodos seguintes também deixam de valer e precisam ser refeitos, na ordem:')} <span className="font-mono">{seguintes.join(', ')}</span></p>
                )}
              </div>
            )}
          </section>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy !== null} onClick={aoCalcular} className={`${btn} border border-neutral-700 text-neutral-200 hover:bg-neutral-800`}>
            {busy === 'previa' ? t('taxAssessment.apurar.calculando', 'Calculando…') : t('taxAssessment.apurar.calcular', 'Calcular prévia')}
          </button>
          {previa && (
            <button type="button" disabled={busy !== null} onClick={() => void confirmar()} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`}>
              {busy === 'confirmar'
                ? t('taxAssessment.apurar.confirmando', 'Confirmando…')
                : vivas.length > 0 ? t('taxAssessment.apurar.substituir', 'Substituir apuração') : t('taxAssessment.apurar.confirmar', 'Confirmar apuração')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
