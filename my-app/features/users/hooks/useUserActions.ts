import { useCallback, useState } from 'react';
import { UserService } from '../../../lib/services/user.service';
import type { IUser } from '../../../types/User';
import type {
  CreateUserInput,
  UpdatePreferencesInput,
  UpdateUserInput,
} from '@/types/contracts/users/UserDto.gen';

export interface UserActions {
  /** `true` enquanto alguma escrita deste hook está em voo. */
  saving: boolean;
  createUser: (input: CreateUserInput) => Promise<IUser>;
  updateProfile: (userId: string, input: UpdateUserInput) => Promise<IUser>;
  /** Idioma e moeda do usuário autenticado. */
  updatePreferences: (input: UpdatePreferencesInput) => Promise<{ success: boolean; data: IUser }>;
}

/**
 * Escritas de usuário para as telas de `pages/users/**`. Cada ação devolve a Promise;
 * a tela decide mensagem, formulário e contexto de autenticação.
 */
export function useUserActions(): UserActions {
  const [pending, setPending] = useState(0);

  const track = useCallback(async <T>(run: () => Promise<T>): Promise<T> => {
    setPending((n) => n + 1);
    try {
      return await run();
    } finally {
      setPending((n) => n - 1);
    }
  }, []);

  const createUser = useCallback(
    (input: CreateUserInput) => track(() => UserService.createUser(input)),
    [track],
  );

  const updateProfile = useCallback(
    (userId: string, input: UpdateUserInput) => track(() => UserService.updateProfile(userId, input)),
    [track],
  );

  const updatePreferences = useCallback(
    (input: UpdatePreferencesInput) => track(() => UserService.updatePreferences(input)),
    [track],
  );

  return { saving: pending > 0, createUser, updateProfile, updatePreferences };
}
