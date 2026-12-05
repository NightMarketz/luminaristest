import { useCallback, useEffect, useRef, useState } from 'react';
import { fiscalCertificateService, type FiscalCertificateView } from '../../../../lib/services/fiscalCertificate.service';
import { formatDate } from '../../lib/formatDate';
import { resolveError } from '../../lib/resolveError';
import { useAccountingT } from '../../lib/useAccountingT';
import { CERT_VENCENDO_DIAS } from '../../lib/assinadorEstado';
import { errorBox, input, primaryBtn, warnBox } from './dfeUi';

const fieldset = 'space-y-3 rounded-2xl border border-neutral-800 p-4';
const legend = 'px-1 text-xs font-semibold uppercase tracking-widest text-neutral-400';
const row = 'flex flex-wrap items-baseline justify-between gap-2 text-sm';
const label = 'text-neutral-400';
const value = 'text-neutral-100';

export interface FiscalCertificateSectionProps {
  unitId: string;
}

/**
 * Seção "Certificado fiscal (A1)" da aba Perfil fiscal (FE-INCR-NFCE PR-A, BAL-8): envia o `.pfx` + a senha, mostra
 * CNPJ, validade e dias para vencer. Nenhuma regra fiscal aqui: CNPJ, validade e `diasParaVencer` vêm prontos do
 * servidor; o aviso reusa o limiar do assinador (`CERT_VENCENDO_DIAS`, mesma régua do alerta AL-15). Erro do servidor
 * (senha errada, arquivo inválido, certificado vencido…) aparece como veio.
 *
 * A senha vive só no `<input>` (lida por ref no envio e apagada em seguida): não entra em estado do React, em
 * `localStorage`, URL, log nem notificação.
 */
export function FiscalCertificateSection({ unitId }: FiscalCertificateSectionProps) {
  const { t, tRef } = useAccountingT();
  const [view, setView] = useState<FiscalCertificateView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const senhaRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Troca de unidade com resposta em voo: só a última carga vale.
  const reqRef = useRef(0);
  // Unidade em tela: resposta de envio de outra unidade não pode aparecer aqui.
  const unitRef = useRef(unitId);
  unitRef.current = unitId;

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    setLoadError(null);
    try {
      const v = await fiscalCertificateService.get(unitId);
      if (req !== reqRef.current) return;
      setView(v);
      setLoaded(true);
    } catch (e: unknown) {
      if (req !== reqRef.current) return;
      setLoadError(resolveError(e, tRef.current('fiscalProfile.certificate.error.load', 'Não foi possível carregar o certificado fiscal.')));
    }
  }, [unitId, tRef]);

  useEffect(() => {
    setView(null);
    setLoaded(false);
    setFile(null);
    setUploadError(null);
    if (senhaRef.current) senhaRef.current.value = '';
    void load();
  }, [load]);

  const submit = async () => {
    const senha = senhaRef.current?.value ?? '';
    if (!file) {
      setUploadError(t('fiscalProfile.certificate.formError.fileRequired', 'Escolha o arquivo do certificado (.pfx).'));
      return;
    }
    if (senha === '') {
      setUploadError(t('fiscalProfile.certificate.formError.senhaRequired', 'Informe a senha do certificado.'));
      return;
    }
    setBusy(true);
    setUploadError(null);
    try {
      const v = await fiscalCertificateService.upload(unitId, file, { senha });
      if (unitRef.current !== unitId) return;
      setView(v);
      setLoaded(true);
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e: unknown) {
      if (unitRef.current !== unitId) return;
      setUploadError(resolveError(e, tRef.current('fiscalProfile.certificate.error.upload', 'Não foi possível enviar o certificado.')));
    } finally {
      // a senha não sobrevive ao envio, deu certo ou não
      if (senhaRef.current) senhaRef.current.value = '';
      setBusy(false);
    }
  };

  const vencido = view !== null && view.diasParaVencer < 0;
  const vencendo = view !== null && view.diasParaVencer >= 0 && view.diasParaVencer <= CERT_VENCENDO_DIAS;

  return (
    <fieldset className={fieldset} data-testid="fiscal-certificate-section">
      <legend className={legend}>{t('fiscalProfile.certificate.title', 'Certificado fiscal (A1)')}</legend>
      <p className="text-xs text-neutral-400">
        {t('fiscalProfile.certificate.subtitle', 'Certificado A1 (.pfx) da unidade, usado para assinar a NFC-e no servidor. A senha é enviada uma vez e não é guardada na tela.')}
      </p>

      {loadError && <p role="alert" className={errorBox}>{loadError}</p>}

      {loaded && view === null && (
        <p className="text-sm text-neutral-400">{t('fiscalProfile.certificate.none', 'Esta unidade ainda não tem certificado fiscal.')}</p>
      )}

      {view && (
        <div className="space-y-1" data-testid="fiscal-certificate-view" data-dias={view.diasParaVencer}>
          <div className={row}>
            <span className={label}>{t('fiscalProfile.certificate.cnpj', 'CNPJ do certificado')}</span>
            <span className={value}>{view.cnpjCertificado}</span>
          </div>
          <div className={row}>
            <span className={label}>{t('fiscalProfile.certificate.validity', 'Validade')}</span>
            <span className={value}>{formatDate(view.notBefore)} → {formatDate(view.notAfter)}</span>
          </div>
          <div className={row}>
            <span className={label}>{t('fiscalProfile.certificate.daysLeft', 'Dias para vencer')}</span>
            <span className={value}>{view.diasParaVencer}</span>
          </div>
          {vencido && (
            <p role="alert" className={errorBox} data-testid="fiscal-certificate-expired">
              {t('fiscalProfile.certificate.expired', 'O certificado está vencido: a NFC-e não será assinada até um certificado válido ser enviado.')}
            </p>
          )}
          {vencendo && (
            <p role="alert" className={warnBox} data-testid="fiscal-certificate-expiring">
              {t('fiscalProfile.certificate.expiring', 'O certificado vence em até 30 dias. Renove com a certificadora e envie o novo arquivo.')}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-neutral-300">
          {t('fiscalProfile.certificate.file', 'Arquivo do certificado (.pfx)')}
          <input
            ref={fileRef}
            type="file"
            accept=".pfx,.p12"
            className={`${input} mt-1`}
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className="block text-sm text-neutral-300">
          {t('fiscalProfile.certificate.senha', 'Senha do certificado')}
          <input ref={senhaRef} type="password" autoComplete="off" className={`${input} mt-1`} disabled={busy} />
        </label>
      </div>

      {uploadError && <p role="alert" className={errorBox}>{uploadError}</p>}

      <div>
        <button type="button" className={primaryBtn} disabled={busy} onClick={() => void submit()}>
          {view
            ? t('fiscalProfile.certificate.replace', 'Substituir certificado')
            : t('fiscalProfile.certificate.send', 'Enviar certificado')}
        </button>
      </div>
    </fieldset>
  );
}
