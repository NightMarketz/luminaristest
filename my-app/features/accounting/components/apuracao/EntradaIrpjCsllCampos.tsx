import React from 'react';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { useAccountingT } from '../../lib/useAccountingT';
import { Field, inputClass } from '../spedFormParts';
import {
  MESES_ESTIMATIVA, TRIBUTOS_LUCRO, comTipo, deducaoVazia, ehMensal,
  type DeducaoForm, type EntradaForm, type ErroEntrada, type FalhaEntrada, type ModoMensal, type PeriodoApuracao, type Retentor, type TipoDeducao, type TributoLucro,
} from './entradaIrpjCsll';

interface Props {
  periodo: PeriodoApuracao;
  form: EntradaForm;
  onChange: (form: EntradaForm) => void;
  /** O primeiro campo recusado; o texto aparece embaixo do formulário. */
  falha: FalhaEntrada | null;
}

const TIPOS: Record<TipoDeducao, string> = { IRRF: 'IRRF retido por cliente', CSLL_RETIDA: 'CSLL retida por cliente', OUTRA: 'Outra dedução' };
const RETENTORES: Record<Retentor, string> = {
  PJ_PRIVADA: 'Empresa privada',
  ORGAO_FEDERAL: 'Órgão federal',
  ENTIDADE_ADM_FEDERAL: 'Outra entidade da administração federal',
  ORGAO_ESTADUAL_MUNICIPAL: 'Órgão estadual ou municipal',
};
const MODOS: Record<ModoMensal, string> = {
  RECEITA_BRUTA: 'Estimativa sobre a receita bruta',
  BALANCETE: 'Balancete, para suspender ou reduzir o imposto',
};
const ERROS: Record<ErroEntrada, string> = {
  modoObrigatorio: 'Escolha como o mês foi apurado.',
  deducoesDemais: 'São até 50 deduções por período. Junte as do mesmo tipo.',
  valorInvalido: 'Informe o valor da dedução em reais, maior que zero. Exemplo: 1.234,56.',
  documentoObrigatorio: 'Esta dedução precisa do número do documento que a comprova.',
  retentorObrigatorio: 'Escolha quem reteve a CSLL.',
  estimativaInvalida: 'Informe o valor pago em reais. Exemplo: 1.234,56. Use 0 se o mês não foi pago.',
};
const chaves = <K extends string>(o: Record<K, string>) => Object.keys(o) as K[];

/** Os campos da entrada de IRPJ/CSLL, um só para a "Apuração" e para o calendário (AGENDA-FISCAL 5.2). Sem estado próprio. */
export function EntradaIrpjCsllCampos({ periodo, form, onChange, falha }: Props) {
  const { t } = useAccountingT();
  const invalido = (campo: string) => (falha?.campo === campo ? true : undefined);
  const setDeducao = (i: number, d: DeducaoForm) => onChange({ ...form, deducoes: form.deducoes.map((x, j) => (j === i ? d : x)) });
  const titulo = 'text-xs font-semibold uppercase tracking-wide text-neutral-500';
  const input = `w-full ${inputClass}`;

  return (
    <div className="space-y-4">
      {ehMensal(periodo) && (
        <fieldset role="radiogroup" aria-invalid={invalido('modo')} className="space-y-2">
          <legend className={titulo}>{t('taxAssessment.entrada.modo.titulo', 'Como o mês foi apurado')}</legend>
          {chaves(MODOS).map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm text-neutral-200">
              <input type="radio" name="modo-mensal" checked={form.modoMensal === m} onChange={() => onChange({ ...form, modoMensal: m })} />
              {t(`taxAssessment.entrada.modo.${m}`, MODOS[m])}
            </label>
          ))}
        </fieldset>
      )}

      <section className="space-y-2">
        <h3 className={titulo}>{t('taxAssessment.entrada.deducoes.titulo', 'Deduções')}</h3>
        {form.deducoes.length === 0 && <p className="text-xs text-neutral-500">{t('taxAssessment.entrada.deducoes.vazio', 'Nenhuma dedução informada.')}</p>}
        {form.deducoes.map((d, i) => (
          <div key={i} data-testid={`deducao-${i}`} className="grid grid-cols-1 gap-2 rounded-xl border border-neutral-800 p-3 sm:grid-cols-2">
            <Field label={t('taxAssessment.entrada.deducoes.tipo', 'Tipo')}>
              <select value={d.tipo} onChange={(e) => setDeducao(i, comTipo(d, e.target.value as TipoDeducao))} className={input}>
                {chaves(TIPOS).map((k) => <option key={k} value={k}>{t(`taxAssessment.entrada.deducoes.tipos.${k}`, TIPOS[k])}</option>)}
              </select>
            </Field>
            <Field label={t('taxAssessment.entrada.deducoes.valor', 'Valor (R$)')}>
              <input
                value={d.valor} inputMode="decimal" placeholder="1.234,56" maxLength={20} aria-invalid={invalido(`deducao-${i}-valor`)}
                onChange={(e) => setDeducao(i, { ...d, valor: e.target.value })} className={input}
              />
            </Field>
            {d.tipo === 'OUTRA' ? (
              <Field label={t('taxAssessment.entrada.deducoes.tributo', 'Tributo')}>
                <select value={d.tributo} onChange={(e) => setDeducao(i, { ...d, tributo: e.target.value as TributoLucro })} className={input}>
                  {TRIBUTOS_LUCRO.map((tr) => <option key={tr} value={tr}>{tr}</option>)}
                </select>
              </Field>
            ) : (
              <Field label={d.tipo === 'IRRF' ? t('taxAssessment.entrada.deducoes.retentorOpcional', 'Quem reteve (opcional)') : t('taxAssessment.entrada.deducoes.retentor', 'Quem reteve')}>
                <select
                  value={d.retentor} aria-invalid={invalido(`deducao-${i}-retentor`)}
                  onChange={(e) => setDeducao(i, { ...d, retentor: e.target.value as Retentor | '' })} className={input}
                >
                  <option value="">{t('taxAssessment.entrada.escolha', 'Escolha')}</option>
                  {chaves(RETENTORES).map((k) => <option key={k} value={k}>{t(`taxAssessment.entrada.retentores.${k}`, RETENTORES[k])}</option>)}
                </select>
              </Field>
            )}
            <Field label={d.tipo === 'OUTRA' ? t('taxAssessment.entrada.deducoes.documento', 'Documento') : t('taxAssessment.entrada.deducoes.documentoOpcional', 'Documento (opcional)')}>
              <input
                value={d.documento} maxLength={120} aria-invalid={invalido(`deducao-${i}-documento`)}
                onChange={(e) => setDeducao(i, { ...d, documento: e.target.value })} className={input}
              />
            </Field>
            <button
              type="button" onClick={() => onChange({ ...form, deducoes: form.deducoes.filter((_, j) => j !== i) })}
              className="inline-flex items-center gap-1 justify-self-start text-xs text-neutral-400 hover:text-red-300"
            >
              <FiTrash2 size={12} />
              {t('taxAssessment.entrada.deducoes.remover', 'Remover dedução')}
            </button>
          </div>
        ))}
        <button
          type="button" onClick={() => onChange({ ...form, deducoes: [...form.deducoes, deducaoVazia()] })}
          className="inline-flex items-center gap-1 rounded-xl border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800"
        >
          <FiPlus size={12} />
          {t('taxAssessment.entrada.deducoes.adicionar', 'Adicionar dedução')}
        </button>
      </section>

      {periodo === 'A00' && (
        <section className="space-y-2">
          <h3 className={titulo}>{t('taxAssessment.entrada.estimativas.titulo', 'Estimativas pagas no ano')}</h3>
          <p className="text-xs text-neutral-500">
            {t('taxAssessment.entrada.estimativas.dica', 'Preencha só o mês em que o valor pago foi diferente do confirmado. Em branco, vale o confirmado. Zero quer dizer que o mês não foi pago.')}
          </p>
          <table className="w-full text-left text-xs">
            <thead className="text-neutral-500">
              <tr>
                <th className="py-1 pr-2 font-medium">{t('taxAssessment.entrada.estimativas.mes', 'Mês')}</th>
                {TRIBUTOS_LUCRO.map((tr) => <th key={tr} className="py-1 pr-2 font-medium">{tr}</th>)}
              </tr>
            </thead>
            <tbody>
              {MESES_ESTIMATIVA.map((mes) => (
                <tr key={mes}>
                  <td className="py-1 pr-2 font-mono text-neutral-300">{mes.slice(1)}</td>
                  {TRIBUTOS_LUCRO.map((tr) => (
                    <td key={tr} className="py-1 pr-2">
                      <input
                        aria-label={`${tr} ${mes.slice(1)}`} value={form.estimativas[`${mes}-${tr}`] ?? ''} inputMode="decimal" maxLength={20}
                        aria-invalid={invalido(`estimativa-${mes}-${tr}`)}
                        onChange={(e) => onChange({ ...form, estimativas: { ...form.estimativas, [`${mes}-${tr}`]: e.target.value } })} className={input}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {falha && <p role="alert" className="text-xs text-red-300">{t(`taxAssessment.entrada.erro.${falha.erro}`, ERROS[falha.erro])}</p>}
    </div>
  );
}
