import { useCallback, useEffect, useRef, useState } from 'react';
import { nfceCscService, type NfceCscView } from '../../../../lib/services/nfceCsc.service';
import { NFCE_AMBIENTES, emptyNfceCscForm, toPutNfceCsc, type NfceCscForm, type NfceCscFormError } from '../../lib/nfceCscForm';
import { resolveError } from '../../lib/resolveError';
import { useAccountingT } from '../../lib/useAccountingT';
import { errorBox, input, primaryBtn } from './dfeUi';

const fieldset = 'space-y-3 rounded-2xl border border-neutral-800 p-4';
const legend = 'px-1 text-xs font-semibold uppercase tracking-widest text-neutral-400';
const row = 'flex flex-wrap items-baseline justify-between gap-2 text-sm';
const label = 'text-neutral-400';
const value = 'text-neutral-100';

export interface NfceCscSectionProps {
  unitId: string;
}

const FORM_ERROR_FALLBACK: Record<NfceCscFormError, string> = {
  ambienteRequired: 'Escolha o ambiente.',
  cscIdRequired: 'Informe o ID do CSC.',
  cscRequired: 'Informe o CSC.',
};

const AMBIENTE_FALLBACK = { homologacao: 'Homologação', producao: 'Produção' } as const;

/**
 * Seção "CSC da NFC-e" da aba Perfil fiscal (FE-INCR-NFCE PR-A, BAL-9): grava o CSC e o ID por ambiente e mostra só o
 * ID já gravado. O CSC **nunca** é reexibido: o servidor não o devolve e esta tela o apaga do estado ao enviar (deu
 * certo ou não). Sem `DFE_PSC_KEYS` no servidor o PUT responde 503 e a mensagem aparece como veio. Formato do ID e do
 * CSC é do servidor.
 */
export function NfceCscSection({ unitId }: NfceCscSectionProps) {
  const { t, tRef } = useAccountingT();
  const [list, setList] = useState<NfceCscView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<NfceCscForm>(emptyNfceCscForm);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reqRef = useRef(0);
  // Unidade em tela: resposta de gravação de outra unidade não pode aparecer aqui.
  const unitRef = useRef(unitId);
  unitRef.current = unitId;

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    setLoadError(null);
    try {
      const rows = await nfceCscService.list(unitId);
      if (req !== reqRef.current) return;
      setList(rows);
      setLoaded(true);
    } catch (e: unknown) {
      if (req !== reqRef.current) return;
      setLoadError(resolveError(e, tRef.current('fiscalProfile.csc.error.load', 'Não foi possível carregar o CSC da NFC-e.')));
    }
  }, [unitId, tRef]);

  useEffect(() => {
    setList([]);
    setLoaded(false);
    setForm(emptyNfceCscForm());
    setSaveError(null);
    void load();
  }, [load]);

  const set = (k: keyof NfceCscForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    const built = toPutNfceCsc(form);
    if (!built.ok) {
      setSaveError(t(`fiscalProfile.csc.formError.${built.error}`, FORM_ERROR_FALLBACK[built.error]));
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const saved = await nfceCscService.put(unitId, built.body);
      if (unitRef.current !== unitId) return;
      setList((cur) => [...cur.filter((r) => r.ambiente !== saved.ambiente), saved]);
      setForm((f) => ({ ...f, cscId: '' }));
    } catch (e: unknown) {
      if (unitRef.current !== unitId) return;
      setSaveError(resolveError(e, tRef.current('fiscalProfile.csc.error.save', 'Não foi possível salvar o CSC.')));
    } finally {
      // o CSC não sobrevive ao envio, deu certo ou não
      setForm((f) => ({ ...f, csc: '' }));
      setBusy(false);
    }
  };

  return (
    <fieldset className={fieldset} data-testid="nfce-csc-section">
      <legend className={legend}>{t('fiscalProfile.csc.title', 'CSC da NFC-e')}</legend>
      <p className="text-xs text-neutral-400">
        {t('fiscalProfile.csc.subtitle', 'Código de Segurança do Contribuinte (CSC) e seu ID, por ambiente. O CSC é enviado uma vez e nunca é exibido de novo; só o ID aparece aqui.')}
      </p>

      {loadError && <p role="alert" className={errorBox}>{loadError}</p>}

      {loaded && (
        <div className="space-y-1">
          {NFCE_AMBIENTES.map((amb) => {
            const saved = list.find((r) => r.ambiente === amb);
            return (
              <div key={amb} className={row} data-testid={`nfce-csc-${amb}`}>
                <span className={label}>{t(`fiscalProfile.csc.ambiente.${amb}`, AMBIENTE_FALLBACK[amb])}</span>
                <span className={value}>
                  {saved
                    ? `${t('fiscalProfile.csc.idLabel', 'ID')} ${saved.cscId}`
                    : t('fiscalProfile.csc.notSet', 'não configurado')}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm text-neutral-300">
          {t('fiscalProfile.csc.field.ambiente', 'Ambiente')}
          <select className={`${input} mt-1`} value={form.ambiente} onChange={set('ambiente')} disabled={busy}>
            <option value="">{t('fiscalProfile.csc.select', 'Escolha…')}</option>
            {NFCE_AMBIENTES.map((amb) => (
              <option key={amb} value={amb}>{t(`fiscalProfile.csc.ambiente.${amb}`, AMBIENTE_FALLBACK[amb])}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-neutral-300">
          {t('fiscalProfile.csc.field.cscId', 'ID do CSC')}
          <input type="text" inputMode="numeric" autoComplete="off" className={`${input} mt-1`} value={form.cscId} onChange={set('cscId')} disabled={busy} />
        </label>
        <label className="block text-sm text-neutral-300">
          {t('fiscalProfile.csc.field.csc', 'CSC')}
          <input type="password" autoComplete="off" className={`${input} mt-1`} value={form.csc} onChange={set('csc')} disabled={busy} />
        </label>
      </div>

      {saveError && <p role="alert" className={errorBox}>{saveError}</p>}

      <div>
        <button type="button" className={primaryBtn} disabled={busy} onClick={() => void submit()}>
          {t('fiscalProfile.csc.save', 'Salvar CSC')}
        </button>
      </div>
    </fieldset>
  );
}
