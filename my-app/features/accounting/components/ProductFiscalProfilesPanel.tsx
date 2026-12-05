import { useCallback, useEffect, useRef, useState } from 'react';
import { FiEdit2 } from 'react-icons/fi';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../lib/services/productFiscalProfile.service';
import { Modal } from '../../../components/ui/Modal';
import { loadProductOptions, type ProductOption } from '../lib/loadProductOptions';
import { resolveError } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';
import {
  PRODUCT_CSOSN,
  PRODUCT_CST_ICMS,
  PRODUCT_CST_PIS_COFINS,
  PRODUCT_ORIGEM,
  emptyProductProfileForm,
  toProductProfileForm,
  toUpsertProductFiscalProfile,
  type ProductProfileForm,
  type ProductProfileFormError,
} from '../lib/productFiscalProfileForm';
import { Field, inputClass } from './SpedGenerationPanel';

export interface ProductFiscalProfilesPanelProps {
  unitId: string;
}

const th = 'px-3 py-2.5 font-medium';
const td = 'px-3 py-2';
const smallBtn =
  'inline-flex items-center gap-1 rounded-xl border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-700';

const FORM_ERROR_LABEL: Record<ProductProfileFormError, string> = {
  ncmRequired: 'Informe o NCM.',
  origemRequired: 'Escolha a origem da mercadoria.',
  origemInvalid: 'A origem da mercadoria deve ser um inteiro de 0 a 8.',
  cfopRequired: 'Informe o CFOP padrão.',
  uComRequired: 'Informe a unidade comercial.',
  cEanRequired: 'Informe o GTIN ou "SEM GTIN".',
  cstPisRequired: 'Escolha o CST do PIS.',
  cstPisInvalid: 'CST do PIS desconhecido.',
  cstCofinsRequired: 'Escolha o CST da COFINS.',
  cstCofinsInvalid: 'CST da COFINS desconhecido.',
  csosnInvalid: 'CSOSN desconhecido.',
  cstIcmsInvalid: 'CST do ICMS desconhecido.',
};

/**
 * Cadastro fiscal DO PRODUTO (FE-INCR-NFCE PR-A, BAL-7) — `…/product-fiscal-profiles`. Lista os produtos do tenant
 * (DynamicTable `products`, `productRef` = id da linha) cruzados com os cadastros gravados; produto sem linha na
 * lista é "sem cadastro" (comparação de listas — o GET por produto responde 404). O formulário em branco não sugere
 * nenhum valor fiscal. Sem cadastro, a venda do produto não emite NFC-e.
 */
export function ProductFiscalProfilesPanel({ unitId }: ProductFiscalProfilesPanelProps) {
  const { t, tRef } = useAccountingT();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProductFiscalProfileView>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProductOption | null>(null);
  const [form, setForm] = useState<ProductProfileForm>(emptyProductProfileForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Mesma guarda dos painéis irmãos: o `productRef` é o id da linha de `products`, igual entre unidades — resposta da
  // unidade antiga não pode pintar nem editar a lista da nova. Só a última carga vale.
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [prods, list] = await Promise.all([loadProductOptions(), productFiscalProfileService.list(unitId)]);
      if (req !== reqRef.current) return;
      setProducts(prods);
      setProfiles(Object.fromEntries(list.map((p) => [p.productRef, p])));
    } catch (e: unknown) {
      if (req !== reqRef.current) return;
      setLoadError(resolveError(e, tRef.current('fiscalProfile.product.error.load', 'Não foi possível carregar os produtos.')));
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [unitId, tRef]);
  useEffect(() => { void load(); }, [load]);

  function openEditor(product: ProductOption) {
    const existing = profiles[product.id];
    setForm(existing ? toProductProfileForm(existing) : emptyProductProfileForm());
    setFormError(null);
    setEditing(product);
  }

  const set = <K extends keyof ProductProfileForm>(key: K, value: ProductProfileForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    if (!editing) return;
    const built = toUpsertProductFiscalProfile(unitId, form);
    if (!built.ok) {
      setFormError(t(`fiscalProfile.product.formError.${built.error}`, FORM_ERROR_LABEL[built.error]));
      return;
    }
    const req = reqRef.current;
    setSaving(true);
    setFormError(null);
    try {
      const saved = await productFiscalProfileService.put(editing.id, built.body);
      if (req !== reqRef.current) return;
      setProfiles((p) => ({ ...p, [saved.productRef]: saved }));
      setEditing(null);
    } catch (e: unknown) {
      if (req !== reqRef.current) return;
      setFormError(resolveError(e, tRef.current('fiscalProfile.product.error.save', 'Não foi possível salvar o cadastro fiscal do produto.')));
    } finally {
      setSaving(false);
    }
  }

  const semCadastro = products.filter((p) => !profiles[p.id]).length;
  const selectClass = `w-full ${inputClass}`;

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5" aria-label={t('fiscalProfile.product.title', 'Cadastro fiscal dos produtos')}>
      <h2 className="text-lg font-semibold text-neutral-200">{t('fiscalProfile.product.title', 'Cadastro fiscal dos produtos')}</h2>
      <p className="mb-4 text-xs text-neutral-500">
        {t('fiscalProfile.product.subtitle', 'NCM, CFOP, origem, GTIN e CST de cada produto. Sem cadastro, a venda do produto não emite NFC-e. Nenhum valor é sugerido: informe o que o contador definiu.')}
      </p>

      {loading && <div className="py-6 text-center text-sm text-neutral-500">{t('fiscalProfile.loading', 'Carregando…')}</div>}
      {loadError && <div role="alert" className="mb-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{loadError}</div>}

      {!loading && !loadError && products.length === 0 && (
        <div className="py-6 text-center text-sm text-neutral-500">{t('fiscalProfile.product.empty', 'Nenhum produto cadastrado.')}</div>
      )}

      {!loading && !loadError && products.length > 0 && (
        <>
          <p className="mb-2 text-xs text-neutral-400" data-testid="product-profile-count" data-missing={semCadastro} data-total={products.length}>
            {t('fiscalProfile.product.missingCount', '{{n}} de {{total}} produtos sem cadastro fiscal.', { n: String(semCadastro), total: String(products.length) })}
          </p>
          <div className="overflow-x-auto rounded-2xl border border-neutral-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-800 text-left text-neutral-400">
                  <th className={th}>{t('fiscalProfile.product.col.name', 'Produto')}</th>
                  <th className={th}>{t('fiscalProfile.product.col.ncm', 'NCM')}</th>
                  <th className={th}>{t('fiscalProfile.product.col.cfop', 'CFOP')}</th>
                  <th className={th}>{t('fiscalProfile.product.col.cEan', 'GTIN')}</th>
                  <th className={th}>{t('fiscalProfile.product.col.actions', 'Ações')}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const prof = profiles[p.id];
                  const action = prof ? t('fiscalProfile.product.edit', 'Editar') : t('fiscalProfile.product.configure', 'Configurar');
                  return (
                    <tr key={p.id} className="border-b border-neutral-800/60 last:border-0">
                      <td className={`${td} text-neutral-200`}>{p.name}</td>
                      {prof ? (
                        <>
                          <td className={`${td} font-mono text-xs text-neutral-300`}>{prof.ncm}</td>
                          <td className={`${td} font-mono text-xs text-neutral-400`}>{prof.cfopPadrao}</td>
                          <td className={`${td} font-mono text-xs text-neutral-400`}>{prof.cEan}</td>
                        </>
                      ) : (
                        <td className={td} colSpan={3}>
                          <span className="inline-flex rounded-full bg-amber-600/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
                            {t('fiscalProfile.product.noProfile', 'sem cadastro')}
                          </span>
                        </td>
                      )}
                      <td className={td}>
                        <button type="button" onClick={() => openEditor(p)} className={smallBtn} aria-label={`${action} ${p.name}`}>
                          <FiEdit2 size={11} /> {action}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        isOpen={editing !== null}
        onClose={() => { if (!saving) setEditing(null); }}
        title={`${t('fiscalProfile.product.modal.title', 'Cadastro fiscal do produto')}${editing ? ` — ${editing.name}` : ''}`}
        themeColor="bg-emerald-600"
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              disabled={saving}
              className="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-300 transition-colors hover:bg-neutral-700 disabled:opacity-50"
            >
              {t('fiscalProfile.cancel', 'Cancelar')}
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
            >
              {saving ? t('fiscalProfile.saving', 'Salvando…') : t('fiscalProfile.save', 'Salvar')}
            </button>
          </>
        }
      >
        <div className="space-y-4 px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('fiscalProfile.product.field.ncm', 'NCM (8 dígitos)')}>
              <input value={form.ncm} onChange={(e) => set('ncm', e.target.value)} maxLength={8} inputMode="numeric" className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.cest', 'CEST (7 dígitos, se houver)')}>
              <input value={form.cest} onChange={(e) => set('cest', e.target.value)} maxLength={7} inputMode="numeric" className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.origem', 'Origem da mercadoria (0 a 8)')}>
              <select value={form.origem} onChange={(e) => set('origem', e.target.value)} className={selectClass}>
                <option value="">{t('fiscalProfile.product.select', 'Selecione…')}</option>
                {PRODUCT_ORIGEM.map((o) => <option key={o} value={String(o)}>{o}</option>)}
              </select>
            </Field>
            <Field label={t('fiscalProfile.product.field.cfopPadrao', 'CFOP padrão (4 dígitos)')}>
              <input value={form.cfopPadrao} onChange={(e) => set('cfopPadrao', e.target.value)} maxLength={4} inputMode="numeric" className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.uCom', 'Unidade comercial')}>
              <input value={form.uCom} onChange={(e) => set('uCom', e.target.value)} maxLength={6} className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.cEan', 'GTIN (8, 12, 13 ou 14 dígitos) ou SEM GTIN')}>
              <input value={form.cEan} onChange={(e) => set('cEan', e.target.value)} maxLength={14} className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.csosn', 'CSOSN (Simples Nacional)')}>
              <select value={form.csosn} onChange={(e) => set('csosn', e.target.value)} className={selectClass}>
                <option value="">{t('fiscalProfile.product.none', 'Não informar')}</option>
                {PRODUCT_CSOSN.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('fiscalProfile.product.field.cstIcms', 'CST do ICMS')}>
              <select value={form.cstIcms} onChange={(e) => set('cstIcms', e.target.value)} className={selectClass}>
                <option value="">{t('fiscalProfile.product.none', 'Não informar')}</option>
                {PRODUCT_CST_ICMS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('fiscalProfile.product.field.cstPis', 'CST do PIS')}>
              <select value={form.cstPis} onChange={(e) => set('cstPis', e.target.value)} className={selectClass}>
                <option value="">{t('fiscalProfile.product.select', 'Selecione…')}</option>
                {PRODUCT_CST_PIS_COFINS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('fiscalProfile.product.field.cstCofins', 'CST da COFINS')}>
              <select value={form.cstCofins} onChange={(e) => set('cstCofins', e.target.value)} className={selectClass}>
                <option value="">{t('fiscalProfile.product.select', 'Selecione…')}</option>
                {PRODUCT_CST_PIS_COFINS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('fiscalProfile.product.field.ibsCbsCst', 'IBS/CBS — CST (3 dígitos)')}>
              <input value={form.ibsCbsCst} onChange={(e) => set('ibsCbsCst', e.target.value)} maxLength={3} inputMode="numeric" className={selectClass} />
            </Field>
            <Field label={t('fiscalProfile.product.field.ibsCbsClassTrib', 'IBS/CBS — cClassTrib (6 dígitos)')}>
              <input value={form.ibsCbsClassTrib} onChange={(e) => set('ibsCbsClassTrib', e.target.value)} maxLength={6} inputMode="numeric" className={selectClass} />
            </Field>
          </div>
          <Field label={t('fiscalProfile.product.field.xProd', 'Descrição do produto na nota (opcional)')}>
            <input value={form.xProd} onChange={(e) => set('xProd', e.target.value)} maxLength={120} className={selectClass} />
          </Field>
          <p className="text-xs text-neutral-500">{t('fiscalProfile.product.note', 'Campo opcional vazio limpa o valor gravado.')}</p>
          {formError && <div role="alert" className="rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">{formError}</div>}
        </div>
      </Modal>
    </section>
  );
}
