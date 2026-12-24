import type { UserContext } from '../../../types/UserContext';

/**
 * Interface defining the contract for User authorization rules.
 * All methods should implement consistent authorization logic.
 */
export interface IUserPolicy {
  /**
   * Checks if the actor can list all users.
   * @param actor - The user attempting the action, or null for unauthenticated requests
   * @returns true if the actor has permission to list all users
   */
  canListAll(actor: UserContext | null): boolean;

  /**
   * Checks if the actor can view a target user's profile.
   * @param actor - The user attempting the action, or null for unauthenticated requests
   * @param targetUserId - ID of the user being viewed
   * @returns true if the actor has permission to view the target user
   */
  canView(actor: UserContext | null, targetUserId: string): boolean;

  /**
   * Checks if the actor can create a new user.
   * @param actor - The user attempting the action, or null for public signup
   * @returns true if the actor has permission to create users
   */
  canCreate(actor: UserContext | null): boolean;

  /**
   * Checks if the actor can update a target user.
   * @param actor - The user attempting the action, or null for unauthenticated requests
   * @param targetUserId - ID of the user being updated
   * @param targetRole - role of the target as stored in the database (never the caller's claim)
   * @returns true if the actor has permission to update the target user
   */
  canUpdate(actor: UserContext | null, targetUserId: string, targetRole: string): boolean;

  /**
   * Checks if the actor can change a user's role.
   * @param actor - The user attempting the action, or null for unauthenticated requests
   * @param targetRole - current role of the target as stored in the database
   * @param newRole - role being assigned
   * @returns true if the actor has permission to change this role to that one
   */
  canChangeRole(actor: UserContext | null, targetRole: string, newRole: string): boolean;

  /**
   * Checks if the actor can delete a target user.
   * @param actor - The user attempting the action, or null for unauthenticated requests
   * @param targetUserId - ID of the user being deleted
   * @param targetRole - role of the target as stored in the database (never the caller's claim)
   * @returns true if the actor has permission to delete the target user
   */
  canDelete(actor: UserContext | null, targetUserId: string, targetRole: string): boolean;

  /**
   * Segundo fator (BE-INCR-SEGUNDO-FATOR-LOGIN item 6): ligar, desligar, trocar frase ou telefone e ler o estado valem
   * só sobre a própria conta, para qualquer papel. Liberar a conta de outra pessoa é outra regra.
   */
  canManageOwnSecondFactor(actor: UserContext | null, targetUserId: string): boolean;

  /** Quem libera o fator de outra conta por `/api/users/:id` (item 25): só a Luminaris (`ADMIN`, nunca como funcionário). */
  canResetAnySecondFactor(actor: UserContext | null): boolean;

  /**
   * Se ESTE alvo pode ser liberado na hora: conta comum que é funcionário ativo. Dono de dados, `ADMIN` e
   * `PLATFORM_ADMIN` só pelo pedido com espera.
   */
  canResetSecondFactor(
    actor: UserContext | null,
    targetUserId: string,
    targetRole: string,
    membership: { status: string } | null,
  ): boolean;
} 