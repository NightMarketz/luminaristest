import { useId } from 'react';
import { FiEdit2 } from 'react-icons/fi';
import { Modal } from '../../../components/ui/Modal';
import { useProductFiscalProfiles } from '../hooks/useProductFiscalProfiles';
import {
  C_ATIV_SN_LABELS,
  C_ATIV_SN_OPTIONS,
  CSOSN_OPTIONS,
  CST_ICMS_OPTIONS,
  CST_PIS_COFINS_OPTIONS,
  ORIGEM_LABELS,
  catalogSource,
  type ProductProfileForm,
} from '../lib/productFiscalProfileForm';
import { useAccountingT } from '../lib/useAccountingT';
import { Field, inputClass } from './SpedGenerationPanel';

const th = 'px-3 py-2.5 font-medium';
const td = 'px-3 py-2';
const alertBox = 'rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300';

interface Option {
  value: string;
  label: string;
}
const codes = (values: readonly string[]): Option[] => values.map((value) => ({ value, label: value }));

/** Perfil fiscal DOS PRODUTOS e o código de atividade do Simples (EMISSAO-NATIVA EN-21). Estado e gravação: no hook. */
export function ProductFiscalProfilesPanel({ unitId }: { unitId: string }) {
  const { t } = useAccountingT();
  const hintId = useId();
  const { products, profiles, loading, loadError, readOnly, editor, open, close, setField, setCode, save, retryCode } =
    useProductFiscalProfiles(unitId);
  const control = `w-full ${inputClass} disabled:opacity-60`;
  const title = t('fiscalProfile.product.title', 'Perfis fiscais dos produtos');
  const none = t('fiscalProfile.product.notInformed', 'Não informado');
  const origens = ORIGEM_LABELS.map((label, i): Option => ({
    value: String(i),
    label: `${i} · ${t(`fiscalProfile.product.origem.${i}`, label)}`,
  }));

  const input = (key: keyof ProductProfileForm, label: string, maxLength: number) => (
    <Field label={label}>
      <input value={editor?.form[key] ?? ''} onChange={(e) => setField(key, e.target.value)} maxLength={maxLength} className={control} />
    </Field>
  );
  /** Campo que o cadastro do produto supre quando fica vazio: diz ali mesmo o que a nota vai usar. */
  const catalogInput = (key: 'uCom' | 'cEan', label: string, maxLength: number) => {
    const source = editor && catalogSource(key, editor.form, editor.product);
    const value = (key === 'uCom' ? editor?.product.unitOfMeasure : editor?.product.barcode) ?? '';
    const hint = source && {
      value: t('fiscalProfile.product.catalog.value', 'Do cadastro: {{value}}', { value }),
      noGtin: t('fiscalProfile.product.catalog.noGtin', 'Cadastro sem código de barras: a nota sai com SEM GTIN.'),
      internalCode: t('fiscalProfile.product.catalog.internalCode', 'O código do cadastro ({{value}}) é interno da loja: a nota sai com SEM GTIN.', { value }),
      noUnit: t('fiscalProfile.product.catalog.noUnit', 'O cadastro não tem unidade de medida: preencha aqui ou no cadastro, senão a nota não sai.'),
    }[source];
    return (
      <div>
        <Field label={label}>
          <input
            value={editor?.form[key] ?? ''}
            onChange={(e) => setField(key, e.target.value)}
            maxLength={maxLength}
            className={control}
            aria-describedby={hint ? `${hintId}-${key}` : undefined}
          />
        </Field>
        {hint && (
          <p id={`${hintId}-${key}`} className={`mt-1 break-words text-xs ${source === 'noUnit' ? 'text-amber-300' : 'text-neutral-500'}`}>{hint}</p>
        )}
      </div>
    );
  };
  const select = (key: keyof ProductProfileForm, label: string, options: Option[]) => (
    <Field label={label}>
      <select value={editor?.form[key] ?? ''} onChange={(e) => setField(key, e.target.value)} className={control}>
        <option value="">{none}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5" aria-label={title}>
      <h2 className="text-lg font-semibold text-neutral-200">{title}</h2>
      <p className="mb-4 text-xs text-neutral-500">
        {t('fiscalProfile.product.subtitle', 'NCM, CFOP, tributação e código de atividade do Simples de cada produto. Vale para todas as unidades.')}
      </p>

      {loading && <div className="py-6 text-center text-sm text-neutral-500">{t('fiscalProfile.loading', 'Carregando…')}</div>}
      {loadError && <div role="alert" className={alertBox}>{loadError}</div>}
      {!loading && !loadError && products.length === 0 && (
        <div className="py-6 text-center text-sm text-neutral-500">{t('fiscalProfile.product.empty', 'Nenhum produto cadastrado.')}</div>
      )}

      {!loading && !loadError && products.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-left text-neutral-400">
                <th className={th}>{t('fiscalProfile.product.col.name', 'Produto')}</th>
                <th className={th}>NCM</th>
                <th className={th}>CFOP</th>
                <th className={th}>{t('fiscalProfile.product.col.actions', 'Ações')}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const profile = profiles[product.id];
                const edit = profile ? t('fiscalProfile.product.edit', 'Editar') : t('fiscalProfile.product.configure', 'Configurar');
                const action = readOnly ? t('fiscalProfile.product.view', 'Ver') : edit;
                return (
                  <tr key={product.id} className="border-b border-neutral-800/60 last:border-0">
                    <td className={`${td} text-neutral-200`}>{product.name}</td>
                    {profile ? (
                      <>
                        <td className={`${td} font-mono text-xs text-neutral-400`}>{profile.ncm}</td>
                        <td className={`${td} font-mono text-xs text-neutral-400`}>{profile.cfopPadrao}</td>
                      </>
                    ) : (
                      <td className={td} colSpan={2}>
                        <span className="inline-flex rounded-full bg-amber-600/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
                          {t('fiscalProfile.product.noProfile', 'sem perfil')}
                        </span>
                      </td>
                    )}
                    <td className={td}>
                      <button
                        type="button"
                        onClick={() => open(product)}
                        aria-label={`${action} ${product.name}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-700"
                      >
                        <FiEdit2 size={11} /> {action}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={editor !== null}
        onClose={close}
        title={`${t('fiscalProfile.product.modal', 'Perfil fiscal do produto')}${editor ? `: ${editor.product.name}` : ''}`}
        themeColor="bg-emerald-600"
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={close}
              disabled={editor?.saving}
              className="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-300 transition-colors hover:bg-neutral-700 disabled:opacity-50"
            >
              {t('fiscalProfile.cancel', 'Cancelar')}
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={() => void save()}
                disabled={editor?.saving || editor?.codeStatus === 'loading'}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
              >
                {editor?.saving ? t('fiscalProfile.saving', 'Salvando…') : t('fiscalProfile.save', 'Salvar')}
              </button>
            )}
          </>
        }
      >
        {editor && (
          <div className="space-y-4 px-6 py-5">
            <fieldset disabled={editor.saving || readOnly} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {input('ncm', t('fiscalProfile.product.field.ncm', 'NCM (8 dígitos) *'), 12)}
              {input('cest', t('fiscalProfile.product.field.cest', 'CEST (7 dígitos)'), 10)}
              {select('origem', t('fiscalProfile.product.field.origem', 'Origem da mercadoria *'), origens)}
              {input('cfopPadrao', t('fiscalProfile.product.field.cfopPadrao', 'CFOP padrão (4 dígitos) *'), 5)}
              {select('csosn', t('fiscalProfile.product.field.csosn', 'CSOSN (empresa do Simples)'), codes(CSOSN_OPTIONS))}
              {select('cstIcms', t('fiscalProfile.product.field.cstIcms', 'CST do ICMS (fora do Simples)'), codes(CST_ICMS_OPTIONS))}
              {catalogInput('uCom', t('fiscalProfile.product.field.uCom', 'Unidade de venda (vazio = a do cadastro)'), 6)}
              {catalogInput('cEan', t('fiscalProfile.product.field.cEan', 'Código de barras (vazio = o do cadastro)'), 14)}
              {select('cstPis', t('fiscalProfile.product.field.cstPis', 'CST do PIS *'), codes(CST_PIS_COFINS_OPTIONS))}
              {select('cstCofins', t('fiscalProfile.product.field.cstCofins', 'CST da Cofins *'), codes(CST_PIS_COFINS_OPTIONS))}
              {input('ibsCbsCst', t('fiscalProfile.product.field.ibsCbsCst', 'CST do IBS/CBS (3 dígitos)'), 3)}
              {input('ibsCbsClassTrib', t('fiscalProfile.product.field.ibsCbsClassTrib', 'Classificação do IBS/CBS (6 dígitos)'), 6)}
              <div className="sm:col-span-2">
                {input('xProd', t('fiscalProfile.product.field.xProd', 'Nome do produto na nota (vazio = nome do cadastro)'), 120)}
              </div>
            </fieldset>

            <div className="border-t border-neutral-800 pt-4">
              <Field label={t('fiscalProfile.product.cAtivSN.label', 'Código de atividade do Simples (opcional)')}>
                <select
                  value={editor.code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={editor.codeStatus !== 'ready' || editor.saving || readOnly}
                  className={control}
                >
                  <option value="">{none}</option>
                  {C_ATIV_SN_OPTIONS.map((c) => (
                    <option key={c} value={c}>{`${c} · ${t(`fiscalProfile.product.cAtivSN.${c}`, C_ATIV_SN_LABELS[c])}`}</option>
                  ))}
                </select>
              </Field>
              {editor.codeStatus === 'no-profile' && (
                <p className="mt-1 text-xs text-neutral-500">
                  {t('fiscalProfile.product.cAtivSN.noProfile', 'Salve primeiro o perfil fiscal do produto. Depois disso, o código pode ser escolhido aqui.')}
                </p>
              )}
              {editor.codeStatus === 'error' && (
                <p role="alert" className="mt-1 text-xs text-red-300">
                  {t('fiscalProfile.product.cAtivSN.loadError', 'Não foi possível ler o código atual.')}{' '}
                  <button type="button" onClick={retryCode} className="underline">
                    {t('fiscalProfile.product.cAtivSN.retry', 'Tentar de novo')}
                  </button>
                </p>
              )}
              {editor.justCreated && editor.codeStatus === 'ready' && (
                <p role="status" className="mt-1 text-xs text-emerald-400">
                  {t('fiscalProfile.product.cAtivSN.created', 'Perfil salvo. Agora você pode escolher o código, se precisar.')}
                </p>
              )}
            </div>

            {readOnly && (
              <p className="text-xs text-amber-300">{t('fiscalProfile.product.readOnly', 'Você pode ver o perfil fiscal dos produtos, mas não alterar.')}</p>
            )}
            {editor.error && <div role="alert" className={alertBox}>{editor.error}</div>}
          </div>
        )}
      </Modal>
    </section>
  );
}
