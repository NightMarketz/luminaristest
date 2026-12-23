import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import type { ITeammateUsageRepository } from '../repositories/TeammateUsageRepository';

/**
 * Fuso das janelas "dia" e "mês" dos limites. O BRIEF não fixa e o turno fora da requisição não conhece o fuso do
 * usuário (L-PR3-8, aberta): vale o de Brasília.
 */
export const LIMITS_TIME_ZONE = 'America/Sao_Paulo';

export const startOfDay = (now: Date): Date => fromZonedTime(`${formatInTimeZone(now, LIMITS_TIME_ZONE, 'yyyy-MM-dd')}T00:00:00`, LIMITS_TIME_ZONE);
export const startOfMonth = (now: Date): Date => fromZonedTime(`${formatInTimeZone(now, LIMITS_TIME_ZONE, 'yyyy-MM')}-01T00:00:00`, LIMITS_TIME_ZONE);

/**
 * Consumo de tokens do mês de uma credencial (BE-INCR-TEAMMATES item 23, emenda F-RAG-B2). Único lugar do cálculo,
 * para teammates e RAG: turnos do dono com o provedor da credencial mais `DocumentAiUsage` com o `credentialId`.
 * Linha `INSTANCE` não tem `credentialId` e fica fora.
 */
export class LlmBudgetService {
  constructor(
    private readonly usage: ITeammateUsageRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async usedThisMonth(credentialId: string): Promise<number> {
    const credential = await this.usage.findCredential(credentialId);
    if (!credential) return 0;
    const since = startOfMonth(this.clock());
    const [turns, documents] = await Promise.all([
      this.usage.sumTurnTokens(credential.userId, credential.provider, since),
      this.usage.sumDocumentTokens(credential.userId, credentialId, since),
    ]);
    return turns + documents;
  }
}
