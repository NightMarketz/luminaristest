// React default import: tsconfig uses jsx:"preserve", so vitest/esbuild transforms JSX with the classic runtime.
import React, { useState } from 'react';
import { useConfirmModal } from '../../../../components/ui/feedback/useConfirmModal';
import type { CompanyFiscalProfileView, UpsertCompanyFiscalProfileInput } from '../../../../lib/services/companyFiscalProfile.service';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import { regimeComBaixaDoCnpj, toCicloForm, toUpsertComCiclo, type CicloForm } from '../../lib/companyFiscalProfileForm';
import { formatDate } from '../../lib/formatDate';
import { FAMILIA_DA_OBRIGACAO } from '../../lib/paises/br/obrigacoes';
import { useAccountingT } from '../../lib/useAccountingT';
import { Field, inputClass } from '../spedFormParts';

const FAMILIA_ROTULO: Record<string, string> = { IRPJ_CSLL: 'IRPJ e CSLL', PIS_COFINS: 'PIS e Cofins', IBS_CBS: 'IBS e CBS', SIMPLES: 'Simples Nacional' };
const ERRO_PERFIL = {
  ecdIncompleta: 'O perfil do ano tem a ECD com campo vazio: corrija a ECD antes de salvar.',
  ecfIncompleta: 'O perfil do ano tem a ECF com campo vazio: corrija a ECF antes de salvar.',
};
const DIAS = Array.from({ length: 23 }, (_, i) => i + 1);

interface Props {
  ano: number;
  unitId: string;
  /** `null` = o ano não tem perfil. */
  perfil: CompanyFiscalProfileView | null;
  obrigacoes: TaxObligationViewInput[];
  units: { id: string; label: string }[];
  podeEscrever: boolean;
  ocupado: boolean;
  onSalvar: (body: UpsertCompanyFiscalProfileInput) => Promise<string | null>;
}

/** Configurações do ano no calendário fiscal (FE-INCR-AGENDA-FISCAL PR-4). Fechada até a pessoa abrir. */
export function ConfiguracoesDoAno({ perfil, ...resto }: Props) {
  const { t } = useAccountingT();
  // `null` = nunca aberta. Depois de aberta, fechar só esconde: o que foi digitado fica.
  const [aberta, setAberta] = useState<boolean | null>(null);
  return (
    <div className="mb-4 rounded-2xl border border-neutral-800 p-4">
      <button type="button" onClick={() => setAberta((a) => !a)} disabled={!perfil} aria-expanded={!!perfil && !!aberta} className="text-sm font-semibold text-neutral-200 disabled:opacity-50">
        {t('taxObligations.config.title', 'Configurações do ano')}
      </button>
      {!perfil && (
        <p className="mt-1 text-xs text-neutral-500">
          {t('taxObligations.config.noProfile', 'Sem perfil fiscal de {{ano}} não há o que configurar. Copie o perfil de {{anterior}} no aviso acima, quando ele aparecer.', { ano: String(resto.ano), anterior: String(resto.ano - 1) })}
        </p>
      )}
      {perfil && aberta !== null && <div hidden={!aberta}><Formulario perfil={perfil} {...resto} /></div>}
    </div>
  );
}

function Formulario({ ano, unitId, perfil, obrigacoes, units, podeEscrever, ocupado, onSalvar }: Props & { perfil: CompanyFiscalProfileView }) {
  const { t } = useAccountingT();
  const { confirm, confirmNode } = useConfirmModal();
  const [form, setForm] = useState<CicloForm>(() => toCicloForm(perfil));
  const [erro, setErro] = useState<string | null>(null);
  const [erroBaixa, setErroBaixa] = useState<string | null>(null);
  const set = <K extends keyof CicloForm>(k: K, v: CicloForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const ligadas = perfil.complianceAutoConfirmFamilies;
  // Pelo que o calendário tem, nunca pelo regime: empresa do Simples pode ter CBS e IBS a pagar.
  const familias = Array.from(new Set([...obrigacoes.flatMap((o) => FAMILIA_DA_OBRIGACAO[o.obligation] ?? []), ...ligadas]));
  const comBaixa = regimeComBaixaDoCnpj(perfil.regime);
  const unidadeFora = form.unidadeApuracaoId !== null && !units.some((u) => u.id === form.unidadeApuracaoId);

  async function enviar(body: UpsertCompanyFiscalProfileInput) {
    setErro(await onSalvar(body));
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroBaixa(null);
    if (form.baixaCnpjEm && (!form.encerramentoEm || form.encerramentoEm > form.baixaCnpjEm)) {
      setErroBaixa(t('taxObligations.config.error.closure', 'Com a baixa do CNPJ, informe o encerramento da atividade, igual à baixa ou anterior a ela.'));
      return;
    }
    const built = toUpsertComCiclo(unitId, perfil, form);
    if (!built.ok) {
      setErro(t(`taxObligations.config.error.${built.error}`, ERRO_PERFIL[built.error]));
      return;
    }
    if (form.encerramentoEm && form.encerramentoEm !== perfil.encerramentoAtividadeEm) {
      void confirm({
        title: t('taxObligations.config.closureConfirm.title', 'Informar o encerramento da atividade?'),
        message: t('taxObligations.config.closureConfirm.message', 'As obrigações de depois dele saem do calendário.'),
        confirmLabel: t('taxObligations.config.closureConfirm.confirm', 'Salvar'),
        // Fecha o diálogo já: o andamento aparece na tela, como no "Atualizar agora".
        onConfirm: async () => { void enviar(built.body); },
      });
      return;
    }
    void enviar(built.body);
  }

  return (
    <form onSubmit={salvar} className="mt-3 space-y-3">
      <fieldset disabled={!podeEscrever || ocupado} className="space-y-3">
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-neutral-300">{t('taxObligations.config.families', 'O que o sistema faz sozinho')}</legend>
          <p className="text-xs text-amber-300">{t('taxObligations.config.familiesHint', 'A partir do dia de corte, e só quando não há pendência, o sistema confirma a apuração e lança a provisão sozinho.')}</p>
          {familias.length === 0 && <p className="text-xs text-neutral-500">{t('taxObligations.config.noFamilies', 'Nenhuma obrigação deste ano tem etapa que o sistema faça sozinho.')}</p>}
          {familias.map((f) => {
            const marcada = form.familias.includes(f);
            const desde = ligadas.includes(f) ? perfil.complianceAutoConfirmSince[f] : undefined;
            return (
              <div key={f} className="flex flex-wrap items-center gap-2 text-sm text-neutral-200">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={marcada} onChange={() => set('familias', marcada ? form.familias.filter((x) => x !== f) : [...form.familias, f])} />
                  {t(`taxObligations.family.${f}`, FAMILIA_ROTULO[f] ?? f)}
                </label>
                {marcada && desde && <span className="text-xs text-neutral-500">{t('taxObligations.config.since', 'Vale desde {{data}}.', { data: formatDate(desde) })}</span>}
                {marcada && !ligadas.includes(f) && <span className="text-xs text-amber-300">{t('taxObligations.config.onlyNext', 'Vale só dos próximos períodos em diante')}</span>}
                {f === 'SIMPLES' && <span className="w-full text-xs text-neutral-500">{t('taxObligations.config.simplesHint', 'No Simples o sistema só lança uma provisão estimada. Transmitir a apuração e registrar o DAS continua com você.')}</span>}
              </div>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap gap-3">
          <Field label={t('taxObligations.config.cutoff', 'Dia de corte')}>
            <select value={form.diaDeCorte} onChange={(e) => set('diaDeCorte', Number(e.target.value))} className={inputClass}>
              {DIAS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <Field label={t('taxObligations.config.unit', 'Unidade que faz a apuração')}>
            <select value={form.unidadeApuracaoId ?? ''} onChange={(e) => set('unidadeApuracaoId', e.target.value || null)} className={inputClass}>
              <option value="">{t('taxObligations.config.noUnit', 'Não escolhida')}</option>
              {unidadeFora && <option value={form.unidadeApuracaoId ?? ''}>{t('taxObligations.config.unknownUnit', 'Unidade que não está na lista')}</option>}
              {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </Field>
          <Field label={t('taxObligations.config.trackingSince', 'Mês em que o acompanhamento começa')}>
            <input type="month" min={`${ano}-01`} max={`${ano}-12`} value={form.acompanharDesde ?? ''} onChange={(e) => set('acompanharDesde', e.target.value || null)} className={inputClass} />
          </Field>
          <Field label={t('taxObligations.config.closure', 'Encerramento da atividade')}>
            <input type="date" value={form.encerramentoEm ?? ''} onChange={(e) => set('encerramentoEm', e.target.value || null)} className={inputClass} />
          </Field>
          {comBaixa && (
            <Field label={t('taxObligations.config.cnpjClosure', 'Baixa do CNPJ')}>
              <input type="date" value={form.baixaCnpjEm ?? ''} onChange={(e) => set('baixaCnpjEm', e.target.value || null)} aria-invalid={!!erroBaixa} className={inputClass} />
              {erroBaixa && <span role="alert" className="text-red-300">{erroBaixa}</span>}
            </Field>
          )}
        </div>
        <p className="text-xs text-neutral-500">{t('taxObligations.config.cutoffHint', 'Dia de corte: o dia útil, contado depois do fim do período, a partir do qual o sistema age (no mensal, um dia útil do mês seguinte).')}</p>
      </fieldset>

      {erro && <div role="alert" className="rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{erro}</div>}
      {podeEscrever && (
        <button type="submit" disabled={ocupado} aria-busy={ocupado} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
          {t('taxObligations.config.save', 'Salvar configurações')}
        </button>
      )}
      {confirmNode}
    </form>
  );
}
