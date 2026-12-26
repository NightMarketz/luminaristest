import { apiClient } from '../api/api-client';
import type {
  LoginSecondFactorInput,
  LoginSecondFactorResponseInput,
} from '@/types/contracts/users/SecondFactorDto.gen';

/**
 * Segundo fator (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, item 33). Todo pedido é `silent`: a tela mostra o erro junto do
 * campo. Nada daqui guarda resposta: segredo e frase vivem só no estado de quem chamou.
 */
type Envelope<T> = { success: boolean; data: T };

export const SecondFactorService = {
  /** Passo 2 do login. A conta vem do cookie de desafio que o passo da senha gravou. */
  async login(body: LoginSecondFactorInput): Promise<LoginSecondFactorResponseInput> {
    const response = await apiClient.post<Envelope<LoginSecondFactorResponseInput>>('/auth/login/second-factor', body, {
      silent: true,
    });
    return response.data;
  },
};
