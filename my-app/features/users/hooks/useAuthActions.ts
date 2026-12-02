import { useCallback, useState } from 'react';
import { AuthService } from '../../../lib/services/auth.service';
import type { IUser } from '../../../types/User';
import type { CreateUserInput, LoginInput } from '@/types/contracts/users/UserDto.gen';

type AuthResult = { data: { user: IUser; token: string } };

export interface AuthActions {
  /** `true` enquanto alguma chamada deste hook está em voo. */
  saving: boolean;
  login: (input: LoginInput) => Promise<AuthResult>;
  signup: (input: CreateUserInput) => Promise<AuthResult>;
}

/**
 * Entrada e cadastro (`pages/users/login` e `pages/users/signup`). Mora em
 * `features/users/hooks` pelo F-VH-7 (a) e pelo write-set do §10 do FE-VIEW-VIA-HOOK-brief.
 * A ação devolve a Promise; cookie, contexto de autenticação e navegação seguem na tela.
 */
export function useAuthActions(): AuthActions {
  const [pending, setPending] = useState(0);

  const track = useCallback(async <T>(run: () => Promise<T>): Promise<T> => {
    setPending((n) => n + 1);
    try {
      return await run();
    } finally {
      setPending((n) => n - 1);
    }
  }, []);

  const login = useCallback(
    (input: LoginInput) => track(() => AuthService.login(input)),
    [track],
  );

  const signup = useCallback(
    (input: CreateUserInput) => track(() => AuthService.signup(input)),
    [track],
  );

  return { saving: pending > 0, login, signup };
}
