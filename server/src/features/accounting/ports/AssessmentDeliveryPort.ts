import type { TaxAssessment } from 'generated/prisma';

/** Dono, 23/12/2026: a apuração refeita avisa quando a substituída já foi entregue. O que conta como entrega é do país. */
export interface AssessmentDeliveryPort {
  /** As substituídas de um período; `null` = nada saiu do sistema nem foi marcado como cumprido. */
  deliveryNotice(ownerUserId: string, replaced: readonly TaxAssessment[]): Promise<string | null>;
}
