import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import { putMultipart } from './multipart';
import type { FiscalCertificateViewInput, UploadFiscalCertificateInput } from '@/types/contracts/accounting/FiscalCertificateDto.gen';

/**
 * Certificado A1 da unidade (`/api/accounting/fiscal-certificates/:unitId` — BE-INCR-DFE-ADN-EMISSOR PR-1;
 * FE-INCR-NFCE PR-A, BAL-8). A view pública NÃO carrega chave, certificado nem senha. O upload é multipart
 * (`file` + `senha`), por isso passa por `putMultipart` e não pelo `apiClient`. A senha só existe no corpo da
 * requisição: nunca é guardada aqui, nunca entra em `notify`.
 */
interface Envelope<T> {
  success: boolean;
  data: T;
}

export type FiscalCertificateView = FiscalCertificateViewInput;

const CTX = 'Certificado fiscal';

export const fiscalCertificateService = {
  /**
   * `null` quando a unidade não tem certificado (o BE responde 404 — estado normal, sem toast: `silent`). Outro erro
   * sobe como veio e a seção o mostra.
   */
  async get(unitId: string): Promise<FiscalCertificateView | null> {
    try {
      return (await apiClient.get<Envelope<FiscalCertificateView>>(`/accounting/fiscal-certificates/${encodeURIComponent(unitId)}`, { silent: true })).data;
    } catch (e: unknown) {
      if (typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 404) return null;
      throw e;
    }
  },

  async upload(unitId: string, file: File, body: UploadFiscalCertificateInput): Promise<FiscalCertificateView> {
    const form = new FormData();
    form.append('file', file);
    form.append('senha', body.senha);
    const view = await putMultipart<FiscalCertificateView>(`/accounting/fiscal-certificates/${encodeURIComponent(unitId)}`, form);
    notify('Certificado fiscal enviado.', 'success', CTX);
    return view;
  },
};
