import { useRef, useState } from 'react';
import { useConfirmModal } from '../../../../components/ui/feedback/useConfirmModal';
import { formatCnpj } from '../../../../lib/cnpj';
import { useFiscalCertificate } from '../../hooks/useFiscalCertificate';
import { CERT_VENCENDO_DIAS } from '../../lib/assinadorEstado';
import { formatDate } from '../../lib/formatDate';
import { useAccountingT } from '../../lib/useAccountingT';
import { btn, dangerBtn, errorBox, input, primaryBtn, warnBox } from './dfeUi';

const fieldset = 'space-y-3 rounded-2xl border border-neutral-800 p-4';
const legend = 'px-1 text-xs font-semibold uppercase tracking-widest text-neutral-400';
const row = 'flex flex-wrap items-baseline justify-between gap-2 text-sm';
const label = 'text-neutral-400';
const value = 'text-neutral-100';

/** Teto do contrato de envio (`UploadFiscalCertificateSchema`). */
const SENHA_MAX = 128;

export interface FiscalCertificateSectionProps {
  unitId: string;
}

/**
 * Seção "Certificado fiscal (A1)" da aba Perfil fiscal (FE-INCR-NFCE PR-A1, BAL-8 e BAL-35..39): envia o `.pfx` + a
 * senha, mostra CNPJ, validade e dias para vencer, substitui e remove com confirmação. Nenhuma regra fiscal aqui: CNPJ,
 * validade e `diasParaVencer` vêm prontos do servidor; o aviso reusa o limiar do assinador (`CERT_VENCENDO_DIAS`).
 *
 * A `key` por unidade zera arquivo, senha, erro e confirmação aberta quando a unidade muda.
 */
export function FiscalCertificateSection({ unitId }: FiscalCertificateSectionProps) {
  return <CertificateOfUnit key={unitId} unitId={unitId} />;
}

/**
 * A senha vive só no `<input>`: é lida por ref no envio e o campo é recriado vazio antes de a resposta chegar, dê certo
 * ou não. Não entra em estado do React, `localStorage`, URL, log nem notificação.
 */
function CertificateOfUnit({ unitId }: FiscalCertificateSectionProps) {
  const { t } = useAccountingT();
  const { view, loaded, loadError, actionError, busy, reload, upload, remove } = useFiscalCertificate(unitId);
  const { confirm, confirmNode } = useConfirmModal();
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  // Trocar a `key` dos campos os recria vazios: é o jeito de limpar um `<input type="file">`.
  const [fieldsKey, setFieldsKey] = useState(0);
  const senhaRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const senha = senhaRef.current?.value ?? '';
    if (!file) {
      setFormError(t('fiscalProfile.certificate.formError.fileRequired', 'Escolha o arquivo do certificado (.pfx ou .p12).'));
      return;
    }
    if (senha === '') {
      setFormError(t('fiscalProfile.certificate.formError.senhaRequired', 'Informe a senha do certificado.'));
      return;
    }
    setFormError(null);
    // A senha é lida de novo aqui, e não capturada: enquanto o diálogo espera, ela só existe no campo.
    const send = async () => {
      const atual = senhaRef.current?.value ?? '';
      setFile(null);
      setFieldsKey((k) => k + 1);
      await upload(file, atual);
    };
    if (!view) {
      void send();
      return;
    }
    void confirm({
      title: t('fiscalProfile.certificate.replaceConfirm.title', 'Substituir o certificado?'),
      message: t('fiscalProfile.certificate.replaceConfirm.message', 'O certificado atual sai de uso e o novo passa a valer para esta unidade.'),
      confirmLabel: t('fiscalProfile.certificate.replaceConfirm.confirm', 'Sim, substituir'),
      variant: 'warning',
      onConfirm: send,
    });
  };

  const askRemove = () => {
    setFormError(null);
    void confirm({
      title: t('fiscalProfile.certificate.removeConfirm.title', 'Remover o certificado?'),
      message: t(
        'fiscalProfile.certificate.removeConfirm.message',
        'Sem certificado, o servidor não assina as notas desta unidade: a emissão que depende dele para até você enviar outro.',
      ),
      confirmLabel: t('fiscalProfile.certificate.removeConfirm.confirm', 'Sim, remover'),
      variant: 'danger',
      onConfirm: remove,
    });
  };

  const vencido = view !== null && view.diasParaVencer < 0;
  const vencendo = view !== null && view.diasParaVencer >= 0 && view.diasParaVencer <= CERT_VENCENDO_DIAS;
  const error = formError ?? actionError;

  return (
    <fieldset className={fieldset} data-testid="fiscal-certificate-section">
      <legend className={legend}>{t('fiscalProfile.certificate.title', 'Certificado fiscal (A1)')}</legend>
      <p className="text-xs text-neutral-400">
        {t('fiscalProfile.certificate.subtitle', 'Certificado A1 da unidade, para o servidor assinar as notas. Só o titular, ou alguém autorizado por ele, deve enviar o arquivo. A senha é enviada uma vez e não fica na tela.')}
      </p>

      {loadError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className={`${errorBox} flex-1`}>{loadError}</p>
          <button type="button" className={btn} onClick={() => void reload()}>
            {t('fiscalProfile.certificate.retry', 'Tentar de novo')}
          </button>
        </div>
      )}
      {!loaded && !loadError && <p className="text-sm text-neutral-400">{t('fiscalProfile.loading', 'Carregando…')}</p>}

      {loaded && view === null && (
        <p className="text-sm text-neutral-400">{t('fiscalProfile.certificate.none', 'Esta unidade ainda não tem certificado fiscal.')}</p>
      )}

      {view && (
        <div className="space-y-1" data-testid="fiscal-certificate-view" data-dias={view.diasParaVencer}>
          <div className={row}>
            <span className={label}>{t('fiscalProfile.certificate.cnpj', 'CNPJ do certificado')}</span>
            <span className={value}>{formatCnpj(view.cnpjCertificado)}</span>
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
              {t('fiscalProfile.certificate.expired', 'O certificado está vencido e não serve mais para assinar notas. Envie um certificado válido.')}
            </p>
          )}
          {vencendo && (
            <p role="alert" className={warnBox} data-testid="fiscal-certificate-expiring">
              {t('fiscalProfile.certificate.expiring', 'O certificado vence em até 30 dias. Renove com a certificadora e envie o novo arquivo.')}
            </p>
          )}
        </div>
      )}

      {/* Só depois da leitura: sem ela não se sabe se o envio substitui um certificado, e a confirmação seria pulada. */}
      {loaded && (
        <>
          <div key={fieldsKey} className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-neutral-300">
              {t('fiscalProfile.certificate.file', 'Arquivo do certificado (.pfx ou .p12)')}
              <input
                type="file"
                accept=".pfx,.p12"
                className={`${input} mt-1`}
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="block text-sm text-neutral-300">
              {t('fiscalProfile.certificate.senha', 'Senha do certificado')}
              <input
                ref={senhaRef}
                type="password"
                autoComplete="new-password"
                maxLength={SENHA_MAX}
                className={`${input} mt-1`}
                disabled={busy}
              />
            </label>
          </div>

          {error && <p role="alert" className={errorBox}>{error}</p>}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} disabled={busy} onClick={submit}>
              {view
                ? t('fiscalProfile.certificate.replace', 'Substituir certificado')
                : t('fiscalProfile.certificate.send', 'Enviar certificado')}
            </button>
            {view && (
              <button type="button" className={dangerBtn} disabled={busy} onClick={askRemove}>
                {t('fiscalProfile.certificate.remove', 'Remover certificado')}
              </button>
            )}
          </div>
        </>
      )}
      {confirmNode}
    </fieldset>
  );
}
