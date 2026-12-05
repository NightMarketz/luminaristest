import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type { NfceCscViewInput, PutNfceCscInput } from '@/types/contracts/accounting/NfceCscDto.gen';

/**
 * CSC da NFC-e por ambiente (`/api/accounting/nfce-cscs/:unitId` — BE-INCR-NFCE; FE-INCR-NFCE PR-A, BAL-9). A view
 * traz só o identificador (`cscId`): o CSC nunca volta do servidor e esta camada nunca o guarda nem o notifica.
 * Sem `DFE_PSC_KEYS` no servidor o PUT responde 503 (falha fechada, antes de gravar).
 */
interface Envelope<T> {
  success: boolean;
  data: T;
}

export type NfceCscView = NfceCscViewInput;

const CTX = 'CSC da NFC-e';

export const nfceCscService = {
  async list(unitId: string): Promise<NfceCscView[]> {
    return (await apiClient.get<Envelope<NfceCscView[]>>(`/accounting/nfce-cscs/${encodeURIComponent(unitId)}`)).data;
  },

  async put(unitId: string, body: PutNfceCscInput): Promise<NfceCscView> {
    const res = await apiClient.put<Envelope<NfceCscView>>(`/accounting/nfce-cscs/${encodeURIComponent(unitId)}`, body);
    notify('CSC da NFC-e salvo.', 'success', CTX);
    return res.data;
  },
};
