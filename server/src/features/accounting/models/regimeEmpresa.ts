/**
 * BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, BRIEF item 2; PRE-ADR F-OBP-2 → a) — regime tributário da EMPRESA.
 *
 * `MEI` é valor próprio (não flag do Simples) porque as obrigações dele não são as do Simples ME/EPP. Para a
 * unidade (`FiscalProfile.regimeTributario`, que só conhece SIMPLES|PRESUMIDO|REAL) o MEI é SIMPLES: por
 * definição legal ele é "optante pelo Simples Nacional" (LC 123/2006 art. 18-A §1º, redação LC 188/2021).
 */
import type { REGIMES_TRIBUTARIOS } from '../dtos/FiscalProfileDto';

export const REGIMES_EMPRESA = ['MEI', 'SIMPLES', 'PRESUMIDO', 'REAL'] as const;
export type RegimeEmpresa = (typeof REGIMES_EMPRESA)[number];

/** Regime que o `FiscalProfile` de cada unidade deve ter sob o regime da empresa (consumido no PR-2, item 15). */
export function regimeUnidadeEsperado(regime: RegimeEmpresa): (typeof REGIMES_TRIBUTARIOS)[number] {
  return regime === 'MEI' ? 'SIMPLES' : regime;
}

/** O regime usado na emissão veio de um perfil de ano anterior: não há perfil da empresa no ano da emissão. */
export interface RegimeHerdado {
  anoPerfil: number;
  anoEmissao: number;
}

const NOME_REGIME: Record<RegimeEmpresa, string> = { MEI: 'MEI', SIMPLES: 'Simples Nacional ME/EPP', PRESUMIDO: 'Lucro Presumido', REAL: 'Lucro Real' };

export function avisoRegimeHerdado(regime: RegimeEmpresa, h: RegimeHerdado): string {
  return (
    `O regime da empresa (${NOME_REGIME[regime]}) veio do perfil de ${h.anoPerfil}, porque não há perfil de ${h.anoEmissao}. ` +
    `Se ele mudou, a nota sai com o regime errado: confira e cadastre o perfil fiscal da empresa de ${h.anoEmissao}.`
  );
}

/** Complemento da exigência que só vale se o regime herdado continua: manda conferir o cadastro antes de mexer no campo. */
export function conferirRegimeHerdado(regime: RegimeEmpresa, h: RegimeHerdado | null | undefined): string {
  return h
    ? ` — antes, confira: ${NOME_REGIME[regime]} veio do perfil de ${h.anoPerfil}; se a empresa mudou de regime, cadastre o perfil da empresa de ${h.anoEmissao} em vez de mexer aqui`
    : '';
}
