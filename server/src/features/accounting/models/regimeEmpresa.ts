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

/** O que a unidade lê do perfil da empresa para saber se segue no Simples. */
export interface PerfilRegimeEmpresa {
  anoCalendario: number;
  regime: string;
  simplesExclusaoEfeitosEm: string | null;
}

/** A exclusão do Simples já produz efeitos em `hoje` (AAAA-MM-DD no fuso do escopo): vale o regime das demais empresas (LC 123/2006, art. 32). */
export function excluidaDoSimples(p: Pick<PerfilRegimeEmpresa, 'regime' | 'simplesExclusaoEfeitosEm'>, hoje: string): boolean {
  return p.regime === 'SIMPLES' && !!p.simplesExclusaoEfeitosEm && p.simplesExclusaoEfeitosEm <= hoje;
}

/** A unidade está fora do regime que a empresa tem em `hoje`. Com a exclusão em efeito, divergente é a que ficou no Simples. */
export function unidadeDivergeDaEmpresa(p: Pick<PerfilRegimeEmpresa, 'regime' | 'simplesExclusaoEfeitosEm'>, regimeUnidade: string, hoje: string): boolean {
  return excluidaDoSimples(p, hoje) ? regimeUnidade === 'SIMPLES' : regimeUnidadeEsperado(p.regime as RegimeEmpresa) !== regimeUnidade;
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

/**
 * L-20261225-172540-8174 e L-20261225-172558-9823 (dono, questionário, 25/12/2026: "Recusar a nota") — unidade ainda no Simples com a
 * empresa fora dele: a NFS-e sairia como optante. Devolve o faltante que barra a emissão até a troca do regime, ou `null`. O perfil
 * pode ser de ano anterior, e aí a empresa pode ter entrado no Simples depois: a frase dá também a saída de cadastrar o perfil do ano.
 */
export function faltanteUnidadeForaDoSimples(p: PerfilRegimeEmpresa, regimeUnidade: string, hoje: string): string | null {
  if (regimeUnidade !== 'SIMPLES' || !unidadeDivergeDaEmpresa(p, regimeUnidade, hoje)) return null;
  const ano = Number(hoje.slice(0, 4));
  const motivo = excluidaDoSimples(p, hoje)
    ? `a exclusão da empresa do Simples Nacional vale desde ${(p.simplesExclusaoEfeitosEm as string).split('-').reverse().join('/')} (LC 123/2006, art. 32)`
    : `a empresa está no ${NOME_REGIME[p.regime as RegimeEmpresa]} (perfil de ${p.anoCalendario})`;
  const outraSaida = p.anoCalendario === ano ? '' : `; se ela está no Simples em ${ano}, cadastre o perfil da empresa de ${ano}`;
  return `regimeTributario — ${motivo} e esta unidade ainda está no Simples: troque o regime da unidade antes de emitir a NFS-e${outraSaida}`;
}
