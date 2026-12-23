import { useCallback, useEffect, useRef, useState } from 'react';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../lib/services/productFiscalProfile.service';
import { loadProductOptions, type ProductOption } from '../lib/loadProductOptions';
import {
  emptyProductProfileForm,
  sameForm,
  toCAtivSN,
  toProductProfileForm,
  toUpsertProductFiscalProfile,
  type ProductProfileForm,
} from '../lib/productFiscalProfileForm';
import { resolveError } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';

/** `no-profile` = o produto ainda não tem perfil fiscal, e sem ele o servidor não guarda o código (404). */
export type CodeStatus = 'no-profile' | 'loading' | 'error' | 'ready';

export interface ProductProfileEditor {
  product: ProductOption;
  form: ProductProfileForm;
  savedForm: ProductProfileForm;
  code: string;
  savedCode: string;
  codeStatus: CodeStatus;
  saving: boolean;
  error: string | null;
  /** O perfil acabou de nascer: o código de atividade já pode ser escolhido. */
  justCreated: boolean;
}

const isForbidden = (e: unknown) => !!e && typeof e === 'object' && (e as { status?: unknown }).status === 403;

/**
 * Perfil fiscal dos produtos e código de atividade do Simples (EN-21). São DUAS gravações: o perfil e, depois, o código.
 * Se a segunda falha, o editor fica aberto com o erro e "Salvar" repete só o que faltou. A tela não conhece a permissão
 * de antemão: o primeiro 403 de escrita tranca a edição (mesma regra do `LalurPanel`).
 */
export function useProductFiscalProfiles(unitId: string) {
  const { tRef } = useAccountingT();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProductFiscalProfileView>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [editor, setEditor] = useState<ProductProfileEditor | null>(null);
  // Só a última carga e o último editor aberto valem: resposta atrasada de outra unidade ou produto é descartada.
  const loadReq = useRef(0);
  const editReq = useRef(0);

  const patch = useCallback((p: Partial<ProductProfileEditor>) => setEditor((e) => (e ? { ...e, ...p } : e)), []);

  // Troca de unidade: fecha o editor e volta a "carregando" no próprio render.
  const [seenUnit, setSeenUnit] = useState(unitId);
  if (seenUnit !== unitId) {
    setSeenUnit(unitId);
    setEditor(null);
    setReadOnly(false);
    setLoading(true);
    setLoadError(null);
  }

  useEffect(() => {
    const req = ++loadReq.current;
    editReq.current += 1;
    Promise.all([loadProductOptions(), productFiscalProfileService.list(unitId)])
      .then(([options, list]) => {
        if (req !== loadReq.current) return;
        setProducts(options);
        setProfiles(Object.fromEntries(list.map((p) => [p.productRef, p])));
      })
      .catch((e: unknown) => {
        if (req !== loadReq.current) return;
        setLoadError(resolveError(e, tRef.current('fiscalProfile.product.error.load', 'Não foi possível carregar os produtos.')));
      })
      .finally(() => {
        if (req === loadReq.current) setLoading(false);
      });
  }, [unitId, tRef]);

  const loadCode = useCallback(async (productRef: string) => {
    const req = editReq.current;
    patch({ codeStatus: 'loading' });
    try {
      const br = await productFiscalProfileService.getBr(productRef, unitId);
      if (req === editReq.current) patch({ code: br.cAtivSN ?? '', savedCode: br.cAtivSN ?? '', codeStatus: 'ready' });
    } catch {
      if (req === editReq.current) patch({ codeStatus: 'error' });
    }
  }, [unitId, patch]);

  function open(product: ProductOption) {
    editReq.current += 1;
    const profile = profiles[product.id];
    const form = profile ? toProductProfileForm(profile) : emptyProductProfileForm();
    setEditor({
      product, form, savedForm: form, code: '', savedCode: '', codeStatus: profile ? 'loading' : 'no-profile',
      saving: false, error: null, justCreated: false,
    });
    if (profile) void loadCode(product.id);
  }

  function close() {
    if (editor?.saving) return;
    editReq.current += 1;
    setEditor(null);
  }

  const setField = (key: keyof ProductProfileForm, value: string) =>
    setEditor((e) => (e ? { ...e, form: { ...e.form, [key]: value } } : e));
  const setCode = (code: string) => patch({ code });
  const retryCode = () => { if (editor) void loadCode(editor.product.id); };

  async function save() {
    if (!editor || editor.saving || readOnly) return;
    const { product, form, savedForm, code, savedCode, codeStatus } = editor;
    const req = editReq.current;
    const isNew = codeStatus === 'no-profile';
    const profileDirty = isNew || !sameForm(form, savedForm);

    const fail = (e: unknown, message: string) => {
      if (req !== editReq.current) return;
      if (isForbidden(e)) setReadOnly(true);
      patch({ saving: false, error: `${message} ${resolveError(e, '')}`.trim() });
    };

    if (profileDirty) {
      const body = toUpsertProductFiscalProfile(unitId, form);
      if (!body) {
        patch({ error: tRef.current('fiscalProfile.product.error.required', 'Preencha os campos obrigatórios (marcados com *).') });
        return;
      }
      patch({ saving: true, error: null });
      try {
        const saved = await productFiscalProfileService.put(product.id, body);
        if (req !== editReq.current) return;
        const next = toProductProfileForm(saved);
        setProfiles((p) => ({ ...p, [saved.productRef]: saved }));
        patch({ form: next, savedForm: next });
      } catch (e: unknown) {
        fail(e, tRef.current('fiscalProfile.product.error.save', 'O perfil fiscal do produto não foi salvo.'));
        return;
      }
      if (isNew) {
        patch({ saving: false, justCreated: true });
        await loadCode(product.id);
        return;
      }
    }

    if (codeStatus === 'ready' && code !== savedCode) {
      patch({ saving: true, error: null });
      try {
        await productFiscalProfileService.putBr(product.id, { unitId, cAtivSN: toCAtivSN(code) });
        if (req !== editReq.current) return;
      } catch (e: unknown) {
        fail(e, profileDirty
          ? tRef.current('fiscalProfile.product.error.partial', 'O perfil fiscal foi salvo, mas o código de atividade não. Salve de novo para repetir só o código.')
          : tRef.current('fiscalProfile.product.error.code', 'O código de atividade não foi salvo.'));
        return;
      }
    }
    editReq.current += 1;
    setEditor(null);
  }

  return { products, profiles, loading, loadError, readOnly, editor, open, close, setField, setCode, save, retryCode };
}
