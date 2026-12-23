/**
 * BE-INCR-CICLO-FISCAL item 21 (F-CF-4b a) — o que a geração SPED guarda em `AccountingDataExchangeJob.requestJson`: o
 * pedido validado, base do rascunho seguinte, e a marca do razão que o arquivo leu. O pedido tem dado pessoal dos
 * signatários e dos sócios: não vai a log, auditoria nem resposta.
 *
 * A marca é a contagem dos lançamentos que entram no arquivo. Lançamento no razão não se apaga nem muda (o estorno é um
 * lançamento novo), então contagem diferente = razão diferente, sem depender de relógio nem da data de quem aprovou.
 */
export interface SpedPedidoGuardado {
  razao: number;
  pedido: Record<string, unknown>;
}

export function guardarPedidoSped(razao: number, pedido: object): string {
  return JSON.stringify({ razao, pedido });
}

/** `null` = job sem pedido guardado (gerado antes da coluna). */
export function lerPedidoSped(requestJson: string | null): SpedPedidoGuardado | null {
  return requestJson ? (JSON.parse(requestJson) as SpedPedidoGuardado) : null;
}
