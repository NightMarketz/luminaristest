/**
 * Limites do Simples no mês (PR-1, item 6; LC 123 art. 3º I/II, §§ 9º, 9º-A; art. 13-A; Res. CGSN 140 art. 12) — função
 * pura, saída do `SimplesApuracaoService` com os mesmos códigos, textos e ordem de alerta. Devolve também se o sublimite do
 * ICMS/ISS (e IBS a partir de 2027) está excedido para o PA.
 *
 * A receita é a da PJ, somada entre as unidades por quem monta a entrada (F-MU-11). Parâmetro legal ausente lança.
 */
import { linhaLegalVigente, ParametroLegalAusenteError } from '../../../../legalParameters/public/legalParameter';
import type { AlertaSimples } from '../../../dtos/SimplesDto';
import { alertasDeInterdependencia, alertasDeProjecao, receitaProjetadaDoAno } from '../../../models/taxOptimizationAlertas';
import type { LimitesDoSimples } from '../models/regimeElegibilidade';

const proximo = (m: string, d: number): string => {
  const [a, mm] = m.split('-').map(Number);
  const t = a * 12 + (mm - 1) + d;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const meses = (de: string, ate: string): string[] => {
  const out: string[] = [];
  for (let m = de; m <= ate; m = proximo(m, 1)) out.push(m);
  return out;
};

export const limitesDoSimples: LimitesDoSimples = ({ linhas, receitaMensalPj: receitas, inicioAtividade: inicio, socios }, competencia) => {
  const alertas: AlertaSimples[] = [];
  const data = `${competencia}-01`;
  // F-PR4-7 (dono 09/10): sem a linha, falha ruidoso — o zero calava o sublimite e o impedimento.
  const limite = (chave: string) => {
    const valor = linhaLegalVigente(linhas, 'SIMPLES_LIMITE', chave, data)?.valorInt;
    if (valor === null || valor === undefined) throw new ParametroLegalAusenteError('SIMPLES_LIMITE', data, chave);
    return BigInt(valor);
  };
  const ano = Number(competencia.slice(0, 4));
  const soma = (de: string, ate: string) => meses(de, ate).reduce((s, m) => s + (receitas.get(m) ?? 0n), 0n);
  const acumuladoAno = soma(`${ano}-01`, competencia);
  const anoAnterior = soma(`${ano - 1}-01`, `${ano - 1}-12`);
  const inicioNoAno = inicio !== null && inicio.startsWith(`${ano}-`);
  // Ano de início: limites proporcionais aos meses de atividade (LC 123 art. 3º § 2º; Res. CGSN 140 art. 12 § 2º).
  const fator = (l: bigint) => (inicioNoAno ? (l * BigInt(13 - Number(inicio!.slice(5, 7)))) / 12n : l);
  const me = fator(limite('ME'));
  const epp = fator(limite('EPP'));
  const sub = fator(limite('SUBLIMITE'));
  const fmt = (v: bigint) => `R$ ${(Number(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  if (me > 0n && acumuladoAno > me && acumuladoAno <= epp) alertas.push({ severity: 'WARNING', codigo: 'LIMITE_ME_EXCEDIDO', detalhe: `receita acumulada em ${ano} ${fmt(acumuladoAno)} acima de ${fmt(me)}: a empresa passa a EPP (LC 123 art. 3º I/II)` });
  if (epp > 0n && acumuladoAno > epp) {
    const efeito = acumuladoAno > (epp * 12n) / 10n ? 'exclusão a partir do mês seguinte ao excesso' : 'exclusão a partir de janeiro do ano seguinte';
    alertas.push({ severity: 'WARNING', codigo: 'LIMITE_EPP_EXCEDIDO', detalhe: `receita acumulada em ${ano} ${fmt(acumuladoAno)} acima de ${fmt(epp)}: ${efeito} (LC 123 art. 3º §§ 9º e 9º-A)` });
  }
  // Res. CGSN 140 art. 12 § 1º: excesso > 20% impede a partir do mês seguinte; ≤ 20%, a partir do ano seguinte.
  const acumuladoAteAnterior = competencia.endsWith('-01') ? 0n : soma(`${ano}-01`, proximo(competencia, -1));
  const impedidoEsteAno = sub > 0n && acumuladoAteAnterior > (sub * 12n) / 10n;
  const inicioNoAnterior = inicio !== null && inicio.startsWith(`${ano - 1}-`);
  const subAnterior = inicioNoAnterior ? (limite('SUBLIMITE') * BigInt(13 - Number(inicio!.slice(5, 7)))) / 12n : limite('SUBLIMITE');
  const impedidoPeloAnterior = sub > 0n && anoAnterior > subAnterior;
  if (sub > 0n && acumuladoAno > sub) {
    alertas.push({ severity: 'WARNING', codigo: 'SUBLIMITE_ICMS_ISS', detalhe: `receita acumulada em ${ano} ${fmt(acumuladoAno)} acima do sublimite ${fmt(sub)} (LC 123 art. 13-A; Res. CGSN 140 art. 12)` });
  }
  // EFICIENCIA-FISCAL PR-4 itens 21 e 20 (#4, #3): projeção do ano contra 80% dos limites e a receita bruta global do sócio.
  const projetado = receitaProjetadaDoAno(acumuladoAno, competencia, inicio);
  alertas.push(
    ...alertasDeProjecao(acumuladoAno, projetado, [
      { codigo: 'PROJECAO_LIMITE_EPP', limiteCents: epp },
      { codigo: 'PROJECAO_SUBLIMITE_ICMS_ISS', limiteCents: sub },
    ]),
  );
  alertas.push(...alertasDeInterdependencia(socios, projetado ?? acumuladoAno, epp));
  return { alertas, sublimiteExcedido: impedidoEsteAno || impedidoPeloAnterior };
};
