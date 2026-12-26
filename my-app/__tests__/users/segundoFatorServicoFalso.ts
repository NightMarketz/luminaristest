/** Para os testes do perfil que não são sobre o segundo fator: a seção recebe o estado sem ir à rede. */
import { OFF } from './segundoFatorServidor';

export const SecondFactorService = {
  status: async () => OFF,
  actorKind: async () => 'OWNER' as const,
};
