/**
 * Conversão PURA reais → centavos, numa fonte só (BE-INCR-CENTAVOS-EXATOS; forks F-CE-1..9 ratificados em
 * `docs/plano/decisoes/D-2026-11-24-CENTAVOS-EXATOS-FORKS.md`; lacuna L-20261124-062159-5b0a).
 *
 * Sem import: o motor (`SalesPlugin`), o razão, o subrazão e o binding alcançam este módulo sem passar pelo núcleo contábil
 * (F-CE-9 a). As BORDAS (`lib/saleLine.reaisToCents`, `features/accountingBinding/domain/interpreter/money.centsFromReais`) seguem donas do
 * seu contrato de erro e do teto `MAX_CENTS`; aqui só mora o arredondamento.
 *
 * Dois corpos coexistem de propósito, e UMA constante escolhe qual vale (F-CE-5 a: corte único, sem flag de ambiente):
 *   - `FLOAT_LEGADO` — `Math.round(reais * 100)`, o que razão e subrazão faziam até a virada (1,005 → 100);
 *   - `MEIO_PARA_CIMA_DECIMAL` — meio-para-cima sobre a magnitude do texto mais curto do double (1,005 → 101; F-CE-1 b, F-CE-6 a).
 * Desde o PR-3 (a virada) vale `MEIO_PARA_CIMA_DECIMAL`: só muda o sub-centavo, nunca um valor de 2 casas. Razão e subrazão
 * viram juntos porque passam por aqui (têm de arredondar igual; o `tieOut` depende disso). Lançamento já gravado não é
 * migrado (F-CE-4 a). O corpo legado fica exportado só para os testes medirem a diferença.
 */

export type ModoReaisParaCentavos = 'FLOAT_LEGADO' | 'MEIO_PARA_CIMA_DECIMAL';

/** O corte único, virado no PR-3. Um teste fixa o valor para qualquer nova troca ser consciente. */
export const MODO_REAIS_PARA_CENTAVOS: ModoReaisParaCentavos = 'MEIO_PARA_CIMA_DECIMAL';

/** Corpo legado, verbatim dos conversores de antes da virada. `n` finito é pré-condição do chamador. */
export function reaisToCentsLegado(n: number): number {
  return Math.round(n * 100);
}

/**
 * Meio-para-cima decimal: lê o texto mais curto que reproduz o double (`String(n)`, ECMAScript `Number::toString`), toma as
 * duas primeiras casas e sobe 1 centavo quando o terceiro dígito é ≥ 5, sobre a MAGNITUDE (o meio de um negativo se afasta
 * de zero: −1,005 → −101, ao contrário de `Math.round`). "Exato" = o decimal que o usuário vê, não o valor binário do double.
 * Não finito lança `RangeError` — quem converte dinheiro valida antes e dá a mensagem da sua borda.
 */
export function reaisToCentsHalfUp(n: number): bigint {
  if (!Number.isFinite(n)) throw new RangeError('reaisToCentsHalfUp: valor não finito');
  const negativo = n < 0;
  let texto = String(Math.abs(n));
  // Notação científica só abaixo de 1e-6 ou a partir de 1e21: expande por escala em BigInt.
  const expoente = /^(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(texto);
  if (expoente) {
    const digitos = expoente[1] + (expoente[2] ?? '');
    const casasFracionarias = (expoente[2]?.length ?? 0) - Number(expoente[3]);
    texto = casasFracionarias > 0 ? `0.${digitos.padStart(casasFracionarias, '0')}` : digitos + '0'.repeat(-casasFracionarias);
  }
  const [inteira, fracao = ''] = texto.split('.');
  let centavos = BigInt(inteira) * 100n + BigInt((fracao + '00').slice(0, 2));
  if ((fracao[2] ?? '0') >= '5') centavos += 1n;
  return negativo ? -centavos : centavos;
}

/**
 * O ponto de entrada das bordas: devolve centavos (inteiro) pelo corpo que `MODO_REAIS_PARA_CENTAVOS` escolhe. `n` finito é
 * pré-condição. O teto (`MAX_CENTS`) e o ">0" são das bordas; um valor acima do seguro sai fora da faixa e a borda recusa.
 */
export function roundReaisToCents(n: number): number {
  return MODO_REAIS_PARA_CENTAVOS === 'FLOAT_LEGADO' ? reaisToCentsLegado(n) : Number(reaisToCentsHalfUp(n));
}

/** |n| finito como inteiro + casas decimais, lido do texto mais curto do double (0,333 → 333 e 3 casas; 1e21 → 0 casas). */
function decompor(n: number): { coeficiente: bigint; casas: number } {
  const [mantissa, expoente = '0'] = String(Math.abs(n)).split('e');
  const [inteira, fracao = ''] = mantissa.split('.');
  const casas = fracao.length - Number(expoente);
  const digitos = BigInt(inteira + fracao);
  return casas >= 0 ? { coeficiente: digitos, casas } : { coeficiente: digitos * 10n ** BigInt(-casas), casas: 0 };
}

/**
 * `quantidade × preço` em centavos, com a conta feita em DECIMAL (BigInt) e arredondada UMA vez, meio-para-cima sobre a
 * magnitude (CENTAVOS-EXATOS PR-4; F-CE-2 b, F-CE-3 a): 2,5 × 33,33 = 83,325 → 8333. Multiplicar em float antes de arredondar
 * perderia o meio exato (1,005 × 3 sai 3,0149999999999997 em float; aqui 3,015 → 302). Não finito lança `RangeError`.
 */
export function multiplyToCentsHalfUp(quantidade: number, precoReais: number): bigint {
  if (!Number.isFinite(quantidade) || !Number.isFinite(precoReais)) throw new RangeError('multiplyToCentsHalfUp: valor não finito');
  const q = decompor(quantidade);
  const p = decompor(precoReais);
  const divisor = 10n ** BigInt(q.casas + p.casas);
  const centavos = (q.coeficiente * p.coeficiente * 200n + divisor) / (2n * divisor);
  return quantidade < 0 !== precoReais < 0 ? -centavos : centavos;
}

/**
 * Texto decimal ("12.34") → inteiro na escala de `casas` (2 = centavos; 4 = alíquota), lido POR TEXTO: nunca passa por float.
 * É a entrada dos valores de documento fiscal, que já chegam em texto (CENTAVOS-EXATOS PR-5; F-CE-7 c, L-20261124-062201-33b2).
 * Casa além da escala arredonda meio-para-cima sobre a magnitude (F-CE-1 b, F-CE-6 a). Texto que não é decimal puro lança
 * `RangeError`: quem lê documento valida a forma antes.
 */
export function decimalTextToScaled(texto: string, casas: number): bigint {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(texto);
  if (!m) throw new RangeError('decimalTextToScaled: texto não é decimal');
  const [, sinal, inteira, fracao = ''] = m;
  let n = BigInt(inteira + fracao.slice(0, casas).padEnd(casas, '0'));
  if ((fracao[casas] ?? '0') >= '5') n += 1n;
  return sinal ? -n : n;
}
