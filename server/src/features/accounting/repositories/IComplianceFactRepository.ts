/**
 * CICLO-FISCAL (L-20261223-210944-f80a) — só responde se uma PESSOA criou ou mudou, depois de `since`, um fato datado no
 * ano. O que a própria rotina escreve não conta: senão ela se acordaria sozinha.
 */
export interface IComplianceFactRepository {
  hasFactsSince(ownerUserId: string, year: number, since: Date, platformActorId: string): Promise<boolean>;
}
