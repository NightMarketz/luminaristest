import { apiClient } from '../api/api-client';
import { IUser } from '../../types/User';
import type { LoginInput, RegisterInput } from '@/types/contracts/users/UserDto.gen';
import type { RecoveryPhoneFirstInput, RecoveryStateInput, SecondFactorChallengeResponseInput } from '@/types/contracts/users/SecondFactorDto.gen';
import type { PasswordReleaseCancelInput, PasswordResetConfirmInput, PasswordResetRequestInput } from '@/types/contracts/users/PasswordResetDto.gen';

const RECOVERY_STATE_TIMEOUT_MS = 8000;
/** Consulta em voo por conta: o portão do telefone, a página dele e a faixa dividem a mesma resposta. */
const recoveryStateInFlight = new Map<string, Promise<RecoveryStateInput>>();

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
   * Telefone de recuperação de quem já tem conta (itens 33 e 34) e pedido de liberação da senha (item 45). `silent`:
   * quem chama mostra o erro na própria tela, e a consulta do portão e da faixa não pode gerar aviso nenhum.
   *
   * Quem pergunta enquanto há uma consulta da mesma conta em voo recebe a mesma. Nada fica guardado depois da resposta.
   * O limite de 8 s é da consulta: quem sai da tela só ignora a resposta, sem abortar a dos outros.
   */
  getRecoveryState(userId: string): Promise<RecoveryStateInput> {
    const shared = recoveryStateInFlight.get(userId);
    if (shared) return shared;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), RECOVERY_STATE_TIMEOUT_MS);
    const pending = apiClient
      .get<{ data: RecoveryStateInput }>('/auth/recovery-state', { silent: true, signal: controller.signal })
      .then((response) => response.data)
      .finally(() => {
        clearTimeout(timeout);
        recoveryStateInFlight.delete(userId);
      });
    recoveryStateInFlight.set(userId, pending);
    return pending;
  },

  /** Pedido do link de troca de senha, sem sessão (item 26). O servidor responde igual, exista a conta ou não. */
  async requestPasswordReset(input: PasswordResetRequestInput): Promise<void> {
    await apiClient.post('/auth/password-reset/request', input, { silent: true });
  },

  /** Troca a senha com o segredo do link (item 27). `silent`: a tela mostra o erro no próprio lugar. */
  async confirmPasswordReset(input: PasswordResetConfirmInput): Promise<void> {
    await apiClient.post('/auth/password-reset/confirm', input, { silent: true });
  },

  /** Quem está na conta cancela o pedido de liberação da senha (item 41). */
  async cancelPasswordRelease(input: PasswordReleaseCancelInput): Promise<void> {
    await apiClient.post('/auth/password-reset/release/cancel', input, { silent: true });
  },

  async registerRecoveryPhone(input: RecoveryPhoneFirstInput): Promise<void> {
    await apiClient.post('/auth/recovery-phone/first', input, { silent: true });
  },
};
