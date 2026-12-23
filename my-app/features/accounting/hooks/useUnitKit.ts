import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestCallback } from '../../../lib/hooks/useLatestRequest';
import { accountingKitService, type KitInstallationView } from '../../../lib/services/accountingKit.service';

// Um membro por estado (não `'loading' | 'none' | 'error'` num só): assim o `& { reload }` do retorno ainda estreita.
export type UnitKit =
  | { state: 'loading' }
  | { state: 'none' }
  | { state: 'error' }
  | { state: 'loaded'; kit: KitInstallationView };

/**
 * O kit de setor da unidade (FE-INCR-BINDING-ACTIVATION-EMENDA-2-brief item 2). `null` do BE ⇒ `none`; erro ⇒ `error`
 * (a tela segue de pé). Só a última carga vale: troca de unidade descarta a resposta atrasada (mesma regra do
 * `useUnitAccountingActivation`). `enabled: false` (modo cliente, item 4) ⇒ não chama a rota e fica em `none`.
 *
 * O `reload` de uma unidade já carregada relê sem voltar a `loading`: a aba "Kit de setor" só existe com `loaded`, e
 * piscar para `loading` depois de uma retomada a tiraria da tela no meio da leitura.
 */
export function useUnitKit(unitId: string, opts: { enabled: boolean }): UnitKit & { reload: () => void } {
  // `loadedUnit` = unidade do último kit carregado; reler essa mesma unidade não volta a `loading`.
  const [{ status, loadedUnit }, setKit] = useState<{ status: UnitKit; loadedUnit: string | null }>({
    status: opts.enabled ? { state: 'loading' } : { state: 'none' },
    loadedUnit: null,
  });
  const reqRef = useRef(0);

  /** O que aparece enquanto a busca do recorte está no ar. */
  const startKit = useCallback(() => {
    setKit((prev) => {
      if (!opts.enabled) return { status: { state: 'none' }, loadedUnit: null };
      return prev.loadedUnit !== unitId ? { status: { state: 'loading' }, loadedUnit: prev.loadedUnit } : prev;
    });
  }, [unitId, opts.enabled]);

  const key = `${unitId}|${opts.enabled}`;
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    if (!opts.enabled || loadedUnit !== unitId) startKit();
  }

  const load = useCallback(() => {
    const req = ++reqRef.current;
    if (!opts.enabled) return;
    accountingKitService
      .getKit(unitId)
      .then((kit) => {
        if (req !== reqRef.current) return;
        setKit({ status: kit ? { state: 'loaded', kit } : { state: 'none' }, loadedUnit: kit ? unitId : null });
      })
      .catch(() => {
        if (req !== reqRef.current) return;
        setKit({ status: { state: 'error' }, loadedUnit: null });
      });
  }, [unitId, opts.enabled]);

  useEffect(() => {
    load();
  }, [load]);

  // Estável: a faixa de ativação guarda o `reload` antes de um `await`; ao voltar, relê a unidade de agora.
  const reload = useLatestCallback(() => {
    startKit();
    load();
  });

  return { ...status, reload };
}
