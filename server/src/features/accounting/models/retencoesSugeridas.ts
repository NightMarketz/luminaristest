import { brl } from '../../platform/public/money';

/**
 * RETENCOES-FONTE PR-4 (BRIEF itens 28 e 29; F-RET-8 a) — o informado na prévia × as retenções SOFRIDAS gravadas nos recebimentos.
 * Nada informado ⇒ sugere a soma, com os ids; informado diferente da soma ⇒ aviso. O informado prevalece sempre.
 * O estorno entra negativo no mês do estorno. Saldo negativo não se sugere: vira aviso com o valor, e compara-se com zero.
 */
export const AVISO_RETENCAO_DIVERGE = 'RETENCAO_INFORMADA_DIVERGE';
export const AVISO_RETENCAO_NEGATIVA = 'RETENCAO_SALDO_NEGATIVO';

export interface RetencaoGravada {
  id: string;
  tributo: string;
  amountCents: bigint;
  /** Data do estorno (a linha abate); null = o recebimento. */
  estorno: string | null;
}

export interface SomaSugerida<T extends string> {
  tributo: T;
  valorCents: bigint;
  ids: string[];
}

export function compararRetencoes<T extends string>(e: {
  tributos: readonly T[];
  /** Σ informada por tributo; `null` = nenhuma retenção informada. */
  informado: ReadonlyMap<T, bigint> | null;
  gravadas: readonly RetencaoGravada[];
  /** O que períodos anteriores já deduziram, do mesmo tributo. */
  jaDeduzido?: ReadonlyMap<T, bigint>;
  /** Período por extenso, para o aviso. */
  periodo: string;
}): { sugeridas: SomaSugerida<T>[]; avisos: string[] } {
  const sugeridas: SomaSugerida<T>[] = [];
  const avisos: string[] = [];
  for (const tributo of e.tributos) {
    // Por id: recebida e estornada no mesmo período zera e sai da lista.
    const porId = new Map<string, bigint>();
    for (const l of e.gravadas) if (l.tributo === tributo) porId.set(l.id, (porId.get(l.id) ?? 0n) + (l.estorno === null ? l.amountCents : -l.amountCents));
    const linhas = [...porId].filter(([, cents]) => cents !== 0n);
    const saldo = linhas.reduce((s, [, cents]) => s + cents, 0n) - (e.jaDeduzido?.get(tributo) ?? 0n);
    const gravado = saldo > 0n ? saldo : 0n;
    if (saldo < 0n) {
      avisos.push(`${AVISO_RETENCAO_NEGATIVA}: ${tributo} de ${e.periodo} tem saldo de ${brl(saldo)} — estornos ou deduções anteriores superam o retido no período; nada a sugerir, confira com o contador.`);
    }
    if (e.informado === null) {
      if (gravado > 0n) sugeridas.push({ tributo, valorCents: gravado, ids: linhas.map(([id]) => id) });
      continue;
    }
    const informado = e.informado.get(tributo) ?? 0n;
    if (informado !== gravado) {
      avisos.push(`${AVISO_RETENCAO_DIVERGE}: ${tributo} informado ${brl(informado)}, retido nos recebimentos de ${e.periodo} ${brl(gravado)} — vale o informado; confira os comprovantes.`);
    }
  }
  return { sugeridas, avisos };
}

/** Σ informada por tributo, ou `null` quando a lista veio vazia. */
export function somarInformado<T extends string>(itens: readonly { tributo: T; valorCents: string }[]): Map<T, bigint> | null {
  if (itens.length === 0) return null;
  const soma = new Map<T, bigint>();
  for (const i of itens) soma.set(i.tributo, (soma.get(i.tributo) ?? 0n) + BigInt(i.valorCents));
  return soma;
}
