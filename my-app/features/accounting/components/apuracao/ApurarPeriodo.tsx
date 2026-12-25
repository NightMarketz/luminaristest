import React, { useState } from 'react';
import { useAccountingT } from '../../lib/useAccountingT';
import type { CelulaApuracao } from '../../lib/taxAssessmentGrid';
import { inputClass } from '../spedFormParts';
import { TRIBUTOS_LUCRO, type PeriodoApuracao } from './entradaIrpjCsll';

interface Props {
  periodos: readonly PeriodoApuracao[];
  grade: readonly CelulaApuracao[];
  onApurar: (periodo: PeriodoApuracao) => void;
}

/**
 * Escolha do período de IRPJ/CSLL a apurar. Começa no primeiro sem confirmação, porque o servidor só aceita na ordem do ano.
 * Os que a substituição derrubou aparecem num aviso até serem refeitos (FE-INCR-TAX-ASSESSMENT item 5, `reconfirmar`): sai
 * da própria grade, então continua lá depois de recarregar a página. O pai monta com `key` por unidade e ano.
 */
export function ApurarPeriodo({ periodos, grade, onApurar }: Props) {
  const { t } = useAccountingT();
  const [escolhido, setEscolhido] = useState<PeriodoApuracao | null>(null);
  const status = (p: string) => TRIBUTOS_LUCRO.map((tr) => grade.find((g) => g.periodo === p)?.tributos[tr]?.atual.status);
  const pendente = (p: string) => status(p).some((s) => s !== 'CONFIRMED');
  const aRefazer = periodos.filter((p) => status(p).includes('SUPERSEDED'));
  const periodo = escolhido ?? periodos.find(pendente) ?? periodos[0];

  return (
    <div className="mb-4 space-y-3">
      {aRefazer.length > 0 && (
        <div data-testid="a-refazer" role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          <span>{t('taxAssessment.apurar.aRefazer', 'Períodos que deixaram de valer e precisam ser refeitos, na ordem:')} <span className="font-mono">{aRefazer.join(', ')}</span></span>
          <button type="button" onClick={() => onApurar(aRefazer[0])} className="font-semibold underline">
            {t('taxAssessment.apurar.refazer', 'Refazer')} {aRefazer[0]}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('taxAssessment.apurar.periodo', 'Período a apurar')} value={periodo}
          onChange={(e) => setEscolhido(e.target.value as PeriodoApuracao)} className={inputClass}
        >
          {periodos.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button type="button" onClick={() => onApurar(periodo)} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500">
          {t('taxAssessment.apurar.abrir', 'Apurar IRPJ e CSLL')}
        </button>
      </div>
    </div>
  );
}
