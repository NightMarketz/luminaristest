import { apiClient } from '../api/api-client';
import type {
  LoginSecondFactorInput,
  LoginSecondFactorResponseInput,
  RecoveryPhoneInput,
  RecoveryPhraseChangeInput,
  RecoveryPhraseChangeResponseInput,
  RecoveryPhraseConfirmInput,
  SecondFactorConfirmInput,
  SecondFactorDisableInput,
  SecondFactorResetCancelInput,
  SecondFactorResetInput,
  SecondFactorSetupInput,
  SecondFactorSetupResponseInput,
  SecondFactorStatusInput,
  TrustedDeviceListResponseInput,
} from '@/types/contracts/users/SecondFactorDto.gen';
import type { TenantMeResponseInput } from '@/types/contracts/tenantAccess/TenantAccessDto.gen';

/**
 * Segundo fator (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, item 33). Todo pedido é `silent`: a tela mostra o erro junto do
 * campo. Nada daqui guarda resposta: segredo e frase vivem só no estado de quem chamou.
 */
type Envelope<T> = { success: boolean; data: T };

/** Evento de `window`: esta aba mudou o segundo fator, e a faixa do pedido de liberação precisa reler o estado. */
export const SECOND_FACTOR_CHANGED = 'luminaris:second-factor-changed';

const SILENT = { silent: true };
const BASE = '/auth/second-factor';
const read = async <T>(path: string): Promise<T> => (await apiClient.get<Envelope<T>>(path, SILENT)).data;
const send = async <T = void>(path: string, body: object): Promise<T> =>
  (await apiClient.post<Envelope<T>>(path, body, SILENT)).data;

export const SecondFactorService = {
  /** Passo 2 do login. A conta vem do cookie de desafio que o passo da senha gravou. */
  login: (body: LoginSecondFactorInput) => send<LoginSecondFactorResponseInput>('/auth/login/second-factor', body),
  status: () => read<SecondFactorStatusInput>(BASE),
  /** Funcionário não tem telefone de recuperação, e a resposta do estado não diz quem é funcionário. */
  actorKind: async () => (await read<TenantMeResponseInput>('/tenant/me')).actorKind,
  setup: (body: SecondFactorSetupInput) => send<SecondFactorSetupResponseInput>(`${BASE}/setup`, body),
  confirm: (body: SecondFactorConfirmInput) => send<unknown>(`${BASE}/confirm`, body),
  /** Desligar fecha o pedido de liberação aberto (item 50), então quem o mostra relê. */
  disable: async (body: SecondFactorDisableInput) => {
    await send(`${BASE}/disable`, body);
    window.dispatchEvent(new Event(SECOND_FACTOR_CHANGED));
  },
  cancelReset: (body: SecondFactorResetCancelInput) => send(`${BASE}/reset-request/cancel`, body),
  changePhrase: (body: RecoveryPhraseChangeInput) =>
    send<RecoveryPhraseChangeResponseInput>(`${BASE}/recovery-phrase`, body),
  confirmPhrase: (body: RecoveryPhraseConfirmInput) => send(`${BASE}/recovery-phrase/confirm`, body),
  /** Só ADMIN, sobre funcionário ativo (item 25). */
  resetByAdmin: (userId: string, body: SecondFactorResetInput) => send(`/users/${userId}/second-factor/reset`, body),
  changePhone: (body: RecoveryPhoneInput) => send('/auth/recovery-phone', body),
  devices: () => read<TrustedDeviceListResponseInput>(`${BASE}/devices`),
  revokeDevice: (id: string) => send(`${BASE}/devices/${encodeURIComponent(id)}/revoke`, {}),
  revokeAllDevices: () => send(`${BASE}/devices/revoke-all`, {}),
};
