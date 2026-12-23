import { useCallback, useEffect, useRef, useState } from 'react';
import { fiscalCertificateService, type FiscalCertificateView } from '../../../lib/services/fiscalCertificate.service';
import { resolveError } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';

type Translate = ReturnType<typeof useAccountingT>['t'];

/**
 * O 422 do servidor já diz o motivo (senha, arquivo, vencido, CNPJ) e aparece como veio. Só têm texto próprio os casos
 * em que a resposta é técnica: servidor sem chave de cifra (503), arquivo recusado no transporte (413/415) e rede.
 */
function errorText(e: unknown, t: Translate, fallback: string): string {
  const { code, status } = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; status?: unknown };
  if (code === 'dfe_cert_key_missing') {
    return t('fiscalProfile.certificate.error.keyMissing', 'O servidor ainda não está preparado para guardar certificados. Fale com o suporte.');
  }
  if (status === 413 || status === 415) {
    return t('fiscalProfile.certificate.error.file', 'O arquivo não é um certificado A1 válido. Escolha o .pfx ou .p12 emitido pela certificadora.');
  }
  if (e instanceof TypeError) return fallback;
  return resolveError(e, fallback);
}

/**
 * Certificado A1 de UMA unidade (FE-INCR-NFCE PR-A1): leitura, envio e remoção. Quem usa monta o componente com
 * `key={unitId}`: trocar de unidade desmonta tudo, e resposta atrasada da unidade antiga não tem onde aparecer.
 *
 * A senha só atravessa `upload` como argumento: não entra em estado, log nem notificação.
 */
export function useFiscalCertificate(unitId: string) {
  const { tRef } = useAccountingT();
  const [view, setView] = useState<FiscalCertificateView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Só a última leitura vale, e uma gravação que deu certo descarta a leitura em voo.
  const reqRef = useRef(0);

  // Cadeia de promise: o estado só muda quando a resposta chega, nunca no corpo do efeito (#1627).
  const load = useCallback(() => {
    const req = ++reqRef.current;
    return fiscalCertificateService.get(unitId).then(
      (v) => {
        if (req !== reqRef.current) return;
        setView(v);
        setLoaded(true);
        setLoadError(null);
      },
      (e: unknown) => {
        if (req !== reqRef.current) return;
        setLoadError(errorText(e, tRef.current, tRef.current('fiscalProfile.certificate.error.load', 'Não foi possível carregar o certificado fiscal.')));
      },
    );
  }, [unitId, tRef]);

  useEffect(() => { void load(); }, [load]);

  const upload = async (file: File, senha: string) => {
    setBusy(true);
    setActionError(null);
    try {
      const v = await fiscalCertificateService.upload(unitId, file, { senha });
      reqRef.current++;
      setView(v);
      setLoadError(null);
    } catch (e: unknown) {
      setActionError(errorText(e, tRef.current, tRef.current('fiscalProfile.certificate.error.upload', 'Não foi possível enviar o certificado.')));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await fiscalCertificateService.remove(unitId);
      reqRef.current++;
      setView(null);
      setLoadError(null);
    } catch (e: unknown) {
      setActionError(errorText(e, tRef.current, tRef.current('fiscalProfile.certificate.error.remove', 'Não foi possível remover o certificado.')));
      // A remoção pode ter valido e só a resposta se perdido (ou outra sessão removeu antes): o cartão relê o servidor.
      await load();
    } finally {
      setBusy(false);
    }
  };

  return { view, loaded, loadError, actionError, busy, reload: load, upload, remove };
}
