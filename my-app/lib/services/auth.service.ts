import { apiClient } from '../api/api-client';
import { IUser } from '../../types/User';
import type { LoginInput, RegisterInput } from '@/types/contracts/users/UserDto.gen';
import type { RecoveryPhoneFirstInput, RecoveryStateInput, SecondFactorChallengeResponseInput } from '@/types/contracts/users/SecondFactorDto.gen';

/**
 * Authentication Service (Client-side).
 * Handles login, signup, and potentially logout/refresh logic.
 * Request bodies are the generated contract (`@/types/contracts/users/UserDto.gen`) — nunca espelho à mão.
 */
export const AuthService = {
  /**
   * Performs user login.
   * Returns the user object and the JWT token; with the second factor on, only `secondFactorRequired`.
   */
  async login(formData: LoginInput): Promise<{ data: { user: IUser; token: string } | SecondFactorChallengeResponseInput }> {
    return apiClient.post<{ data: { user: IUser; token: string } | SecondFactorChallengeResponseInput }>('/auth/login', formData);
  },

  /**
   * Performs user registration (signup), com o telefone de recuperação (BE-INCR-RECUPERAR-SENHA, item 32).
   * O `/auth/register` abre sessão; a tela continua mandando a pessoa entrar, então a sessão é encerrada aqui.
   * Falha no encerramento não é falha do cadastro: a conta existe e a pessoa só entra direto.
   * `silent`: a tela mostra a recusa; o aviso global repetiria `recoveryPhone: …` por cima do botão.
   */
  async signup(formData: RegisterInput): Promise<void> {
    await apiClient.post('/auth/register', formData, { silent: true });
    await apiClient.post('/auth/logout', {}, { silent: true }).catch(() => undefined);
  },

  /**
   * Telefone de recuperação de quem já tem conta (itens 33 e 34). `silent`: quem chama mostra o erro na própria tela, e a
   * consulta do portão não pode gerar aviso nenhum.
   */
  async getRecoveryState(signal?: AbortSignal): Promise<RecoveryStateInput> {
    return (await apiClient.get<{ data: RecoveryStateInput }>('/auth/recovery-state', { silent: true, signal })).data;
  },

  async registerRecoveryPhone(input: RecoveryPhoneFirstInput): Promise<void> {
    await apiClient.post('/auth/recovery-phone/first', input, { silent: true });
  },
};
