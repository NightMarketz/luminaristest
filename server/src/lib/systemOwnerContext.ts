import type { UserContext } from '../types/UserContext';

/**
 * Contexto mínimo do DONO para chamada interna que só tem o id dos dados (escrita `isSystem`, leitura de definição).
 * Traz só posse e ator: nome, e-mail e papel ficam de fora, como antes. O `Pick` faz o `tsc` cobrar os campos de posse
 * (UT-1.2: `tenantUserId`, `actorKind`, `access`), o que um `as UserContext` solto não fazia.
 *
 * Só para o dono. Quando uma família abrir ao funcionário (UT-3 em diante), quem chega aqui com o contexto da
 * requisição precisa repassá-lo, não montar este.
 */
export function systemOwnerContext(ownerUserId: string): UserContext {
  const posse: Pick<UserContext, 'id' | 'userId' | 'tenantUserId' | 'actorKind' | 'access'> = {
    id: ownerUserId,
    userId: ownerUserId,
    tenantUserId: ownerUserId,
    actorKind: 'OWNER',
    access: null,
  };
  return posse as UserContext;
}
