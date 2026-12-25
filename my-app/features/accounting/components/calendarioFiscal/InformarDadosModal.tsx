import React, { useState } from 'react';
import { Modal } from '../../../../components/ui/Modal';
import { useAccountingT } from '../../lib/useAccountingT';
import { EntradaIrpjCsllCampos } from '../apuracao/EntradaIrpjCsllCampos';
import { formDaEntrada, toEntrada, type EntradaForm, type EntradaIrpjCsll, type FalhaEntrada, type PeriodoApuracao } from '../apuracao/entradaIrpjCsll';

interface Props {
  periodo: PeriodoApuracao;
  /** Já no formato da tela (`formatarPeriodo`). */
  rotuloPeriodo: string;
  inicial: EntradaIrpjCsll | null;
  /** O que o servidor recusou; o formulário segue aberto com o que a pessoa digitou. */
  erro: string | null;
  ocupado: boolean;
  onSalvar: (entrada: EntradaIrpjCsll) => void;
  onClose: () => void;
}

/** "Informar dados" do IRPJ e da CSLL no calendário (AGENDA-FISCAL 5.3). Uma entrada só: o servidor a guarda nas duas obrigações do período. */
export function InformarDadosModal({ periodo, rotuloPeriodo, inicial, erro, ocupado, onSalvar, onClose }: Props) {
  const { t } = useAccountingT();
  const [form, setForm] = useState<EntradaForm>(() => formDaEntrada(inicial));
  const [aberto] = useState(() => JSON.stringify(form));
  const [falha, setFalha] = useState<FalhaEntrada | null>(null);

  function salvar() {
    const lida = toEntrada(form, periodo);
    if (lida.ok) onSalvar(lida.entrada);
    else setFalha(lida);
  }

  return (
    <Modal
      isOpen
      onClose={() => { if (!ocupado) onClose(); }}
      isDirty={JSON.stringify(form) !== aberto}
      title={t('taxObligations.informar.titulo', 'Informar dados do IRPJ e da CSLL · {{periodo}}', { periodo: rotuloPeriodo })}
      subtitle={null}
      themeColor="bg-emerald-600"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5 p-6 text-sm">
        <p className="text-xs text-neutral-400">
          {t('taxObligations.informar.dica', 'Vale para o IRPJ e para a CSLL do período. Ao salvar, o valor é recalculado; nada é confirmado.')}
        </p>
        <EntradaIrpjCsllCampos periodo={periodo} form={form} onChange={(f) => { setForm(f); setFalha(null); }} falha={falha} />
        {erro && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">{erro}</div>}
        <div className="flex justify-end">
          <button
            type="button" disabled={ocupado} onClick={salvar}
            className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {ocupado ? t('taxObligations.informar.salvando', 'Salvando…') : t('taxObligations.informar.salvar', 'Salvar e recalcular')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
