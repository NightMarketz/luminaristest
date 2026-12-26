import { SecondFactorService } from '../../../lib/services/secondFactor.service';

/** Liberação de um funcionário pela Luminaris (item 25): a senha é a de quem libera. */
export function useAdminResetSecondFactor(userId: string) {
  return (currentPassword: string) => SecondFactorService.resetByAdmin(userId, { currentPassword });
}
