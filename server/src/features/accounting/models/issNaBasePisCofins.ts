import { brl } from './presumidoTeto';

/**
 * L-20261225-171717-61f8 (dono, questionário, 25/12/2026: "Excluir o ISS já") — o ISS que sai da base do PIS/Cofins do mês. STF, Tema 118
 * (RE 592.616), tese de 21/10/2026: o ISS não integra a base das duas contribuições. O valor é o das NFS-e autorizadas do mês, próprio e
 * retido: o razão só recebe o retido, e alíquota × receita seria estimativa. Vale só aqui: na base presumida do IRPJ e da CSLL o ISS
 * continua (STJ, Tema 1.240).
 */
export interface NotaComIss {
  vServCents: bigint;
  /** ISS do retorno do emissor; `null` = o retorno não trouxe. */
  vIssCents: bigint | null;
  issRetido: boolean;
  /** NFS-e emitida na venda do pacote: a receita só entra quando ele é consumido, em outro lançamento. */
  pacoteVendido: boolean;
}

export interface MesDoIss {
  /** Receita de serviço do mês, com a de não uso (3.1 + 3.4). */
  receitaServicoCents: bigint;
  /** A conta de dedução do ISS retido do perfil é de receita bruta: o retido já reduziu a receita lida do razão. */
  retidoJaSaiuDaReceita: boolean;
}

export function issDasNotasDoMes(notas: readonly NotaComIss[], mes: MesDoIss): { issCents: bigint; avisos: string[] } {
  let issCents = 0n;
  let emNotaCents = 0n;
  let semValor = 0;
  let doPacoteCents = 0n;
  let jaForaCents = 0n;
  for (const n of notas) {
    const iss = n.vIssCents ?? 0n;
    if (n.pacoteVendido) {
      doPacoteCents += iss;
      continue;
    }
    emNotaCents += n.vServCents;
    if (n.vIssCents === null) semValor += 1;
    else if (n.issRetido && mes.retidoJaSaiuDaReceita) jaForaCents += iss;
    else issCents += iss;
  }
  const avisos: string[] = [];
  if (semValor > 0) avisos.push(`${semValor} NFS-e do mês sem o valor do ISS no retorno: o ISS dessas notas continua na base do PIS/Cofins.`);
  if (doPacoteCents > 0n) {
    avisos.push(`${brl(doPacoteCents)} de ISS de pacote vendido no mês não saiu da base do PIS/Cofins: a receita do pacote entra no mês do consumo.`);
  }
  if (jaForaCents > 0n) {
    avisos.push(`${brl(jaForaCents)} de ISS retido não saiu de novo da base: a conta de dedução do perfil fiscal é de receita bruta e já reduziu a receita.`);
  }
  const semNota = mes.receitaServicoCents - emNotaCents;
  if (semNota > 0n) avisos.push(`${brl(semNota)} de receita de serviço sem NFS-e autorizada no mês: o ISS dessa parte continua na base do PIS/Cofins.`);
  return { issCents, avisos };
}
