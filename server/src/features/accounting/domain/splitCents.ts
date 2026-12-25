/**
 * splitCents — BE-INCR-DFE (BRIEF item 16, emenda F-DFE-16 b) — rateio N-ário por MAIOR RESTO: cada peso recebe o
 * piso de `total * peso / Σpesos` e os centavos que sobram vão, um a um, para as maiores frações (empate: o primeiro).
 * `Σ shares === totalCents` exato, nenhuma parte fica a mais de 1 centavo do valor proporcional e nenhuma sai negativa
 * (lacuna fae2: arredondar cada parte e jogar o resíduo na última dava `[1,1,1,-1]` para 2 centavos em 4 pesos). Com 2
 * pesos o resultado é o mesmo de `revenueSplit.ts`. Usada para ratear `vServCents` entre os N `FiscalDocument` de uma venda
 * com serviços de `cTribNac` distintos (uma DPS por código — a DPS é mono-serviço, `cServ` é 1-1).
 */
export function splitCents(totalCents: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  if (sumWeights <= 0) {
    // Sem peso usável: tudo cai no primeiro elemento (o chamador decide o que fazer com N>1 aqui —
    // no uso real de F-DFE-16 (b) os pesos vêm de linhas com unitPrice*quantity > 0 por construção).
    return weights.map((_, i) => (i === 0 ? totalCents : 0));
  }
  const exatas = weights.map((w) => (totalCents * w) / sumWeights);
  const shares = exatas.map(Math.floor);
  const sobra = totalCents - shares.reduce((a, b) => a + b, 0);
  const porMaiorResto = exatas.map((e, i) => ({ i, resto: e - shares[i] })).sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of porMaiorResto.slice(0, sobra)) shares[i] += 1;
  return shares;
}
