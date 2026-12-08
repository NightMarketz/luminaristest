import { useCallback } from 'react';
import { UserService } from '../../../lib/services/user.service';
import type { IUser } from '../../../types/User';

export interface UserLookup {
  /** Busca um usuário pelo id; a falha sobe para a tela. */
  fetchUser: (userId: string) => Promise<IUser>;
}

/**
 * Leitura pontual de um usuário para `pages/users/edit/[id]`.
 *
 * É ação que devolve a Promise, e não a união `loading | error | loaded` do §5.2 do
 * FE-VIEW-VIA-HOOK-brief: a tela monta formulário, permissão e mensagem traduzida no
 * mesmo passo da resposta, e separar isso em estado do hook mudaria o comportamento.
 */
export function useUserLookup(): UserLookup {
  const fetchUser = useCallback((userId: string) => UserService.getUserById(userId), []);
  return { fetchUser };
}
