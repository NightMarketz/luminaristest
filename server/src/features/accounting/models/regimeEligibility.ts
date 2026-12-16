/**
 * Elegibilidade de regime por ano (centro; BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO §5.2, item 2 do PR-0).
 *
 * Conceito universal em inglês (ADR-PAIS-NA-BORDA R1, F-PBA-1 a): um regime de apuração, num ano, é ELEGÍVEL, VEDADO ou NÃO
 * CONFERIDO, e cada motivo diz o que produz e desde quando. Os regimes, os códigos de motivo e a base legal são do país
 * (BR: `paises/br/models/regimeElegibilidade.ts`). Este arquivo não importa `paises/` (regra `P1-center-not-country`).
 *
 * PR-0: só tipos e a assinatura de `aggregateEligibility`; o corpo entra no item 5 (PR-1), com o teste.
 */
export const ELIGIBILITY_STATES = ['ELIGIBLE', 'BARRED', 'UNVERIFIED'] as const;
export type EligibilityState = (typeof ELIGIBILITY_STATES)[number];

export interface EligibilityReason<TCode extends string = string> {
  code: TCode;
  /** BR: `'LC 123/2006 art. 3º § 9º-A'`… */
  legalBasis: string;
  detail: string;
  /** `YYYY-MM-DD`; `null` = o ano inteiro. */
  effectiveFrom: string | null;
  /** O que ESTE motivo produz. */
  state: EligibilityState;
}

export interface RegimeEligibility<TRegime extends string, TCode extends string = string> {
  regime: TRegime;
  state: EligibilityState;
  reasons: EligibilityReason<TCode>[];
}

export interface YearEligibility<TRegime extends string, TAlert, TCode extends string = string> {
  year: number;
  regimes: RegimeEligibility<TRegime, TCode>[];
  alerts: TAlert[];
}

/**
 * Pura. Algum `BARRED` ⇒ `BARRED`; senão algum `UNVERIFIED` ⇒ `UNVERIFIED`; senão `ELIGIBLE` (lista vazia ⇒ `ELIGIBLE`).
 * O `state` de cada `RegimeEligibility` sai desta função. Implementação: item 5 (PR-1).
 */
export type AggregateEligibility = (reasons: ReadonlyArray<Pick<EligibilityReason, 'state'>>) => EligibilityState;

export const aggregateEligibility: AggregateEligibility = (reasons) => {
  if (reasons.some((r) => r.state === 'BARRED')) return 'BARRED';
  return reasons.some((r) => r.state === 'UNVERIFIED') ? 'UNVERIFIED' : 'ELIGIBLE';
};
