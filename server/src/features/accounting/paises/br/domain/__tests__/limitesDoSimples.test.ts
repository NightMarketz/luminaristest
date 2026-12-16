import type { LinhaLegal } from '../../../../../legalParameters/public/legalParameter.types';
import { ParametroLegalAusenteError } from '../../../../../legalParameters/public/legalParameter';
import type { EntradaLimitesDoSimples } from '../../models/regimeElegibilidade';
import { limitesDoSimples } from '../limitesDoSimples';

const linha = (chave: string, valorInt: number): LinhaLegal => ({
  id: chave, tabela: 'SIMPLES_LIMITE', chave, discriminador: null, valorInt, valorTexto: null, valorJson: null,
  fonte: 'LC 123/2006', vigenteDesde: '2018-01-01', vigenteAte: null, status: 'PUBLISHED', supersedesId: null,
});
const LINHAS = [linha('ME', 36_000_000), linha('EPP', 480_000_000), linha('SUBLIMITE', 360_000_000)];

/** Receita por mês, em reais. */
const receita = (meses: Record<string, number>) => new Map(Object.entries(meses).map(([m, v]) => [m, BigInt(v) * 100n]));
const entrada = (over: Partial<EntradaLimitesDoSimples> = {}): EntradaLimitesDoSimples => ({
  linhas: LINHAS, receitaMensalPj: new Map(), inicioAtividade: '2015-03', socios: [], ...over,
});
const codigos = (e: EntradaLimitesDoSimples, competencia: string) => limitesDoSimples(e, competencia).alertas.map((a) => a.codigo);

describe('limitesDoSimples', () => {
  it('dentro de todos os limites: nenhum alerta', () => {
    expect(limitesDoSimples(entrada({ receitaMensalPj: receita({ '2026-01': 10_000 }) }), '2026-12')).toEqual({ alertas: [], sublimiteExcedido: false });
  });

  it('acima do limite da ME: texto do X14; no limite exato, nada', () => {
    expect(codigos(entrada({ receitaMensalPj: receita({ '2026-01': 360_000 }) }), '2026-12')).toEqual([]);
    expect(limitesDoSimples(entrada({ receitaMensalPj: receita({ '2026-01': 400_000 }) }), '2026-12').alertas).toEqual([
      {
        severity: 'WARNING',
        codigo: 'LIMITE_ME_EXCEDIDO',
        detalhe: 'receita acumulada em 2026 R$ 400.000,00 acima de R$ 360.000,00: a empresa passa a EPP (LC 123 art. 3º I/II)',
      },
    ]);
  });

  it('acima da EPP: até 20% sai em janeiro, acima de 20% no mês seguinte', () => {
    const detalheEpp = (v: number) =>
      limitesDoSimples(entrada({ receitaMensalPj: receita({ '2026-12': v }) }), '2026-12').alertas.find((a) => a.codigo === 'LIMITE_EPP_EXCEDIDO')?.detalhe;
    expect(detalheEpp(5_760_000)).toBe(
      'receita acumulada em 2026 R$ 5.760.000,00 acima de R$ 4.800.000,00: exclusão a partir de janeiro do ano seguinte (LC 123 art. 3º §§ 9º e 9º-A)',
    );
    expect(detalheEpp(5_760_001)).toContain('exclusão a partir do mês seguinte ao excesso');
  });

  it('sublimite: excesso acima de 20% impede a partir do mês seguinte, não no próprio mês', () => {
    const e = entrada({ receitaMensalPj: receita({ '2026-05': 4_320_001 }) });
    const maio = limitesDoSimples(e, '2026-05');
    expect(maio.sublimiteExcedido).toBe(false);
    expect(maio.alertas.find((a) => a.codigo === 'SUBLIMITE_ICMS_ISS')?.detalhe).toBe(
      'receita acumulada em 2026 R$ 4.320.001,00 acima do sublimite R$ 3.600.000,00 (LC 123 art. 13-A; Res. CGSN 140 art. 12)',
    );
    expect(limitesDoSimples(e, '2026-06').sublimiteExcedido).toBe(true);
  });

  it('sublimite: excesso de até 20% só impede no ano seguinte', () => {
    const e = entrada({ receitaMensalPj: receita({ '2026-05': 4_320_000 }) });
    expect(limitesDoSimples(e, '2026-12').sublimiteExcedido).toBe(false);
    expect(limitesDoSimples(e, '2027-01').sublimiteExcedido).toBe(true);
    expect(limitesDoSimples(e, '2028-01').sublimiteExcedido).toBe(false);
  });

  it('ano de início: limites proporcionais aos meses de atividade, no ano e na leitura do ano anterior', () => {
    const e = entrada({ inicioAtividade: '2026-07', receitaMensalPj: receita({ '2026-07': 1_900_000 }) });
    expect(limitesDoSimples(e, '2026-12').alertas.find((a) => a.codigo === 'SUBLIMITE_ICMS_ISS')?.detalhe).toContain('R$ 1.800.000,00');
    expect(limitesDoSimples(e, '2027-01').sublimiteExcedido).toBe(true);
    expect(limitesDoSimples({ ...e, inicioAtividade: '2015-03' }, '2027-01').sublimiteExcedido).toBe(false);
  });

  it('projeção e interdependência vêm depois dos limites, na ordem do X14', () => {
    const outra = { cnpj: '11222333000181', participacaoBp: 5000, empresaNoSimples: false, administrador: false, receitaBrutaAnualCents: 400_000_000 };
    const e = entrada({ receitaMensalPj: receita({ '2026-06': 2_000_000 }), socios: [{ id: 'socio-1', nome: 'Sócio', tipoPessoa: 'PF', outrasParticipacoes: [outra] }] });
    expect(codigos(e, '2026-06')).toEqual(['LIMITE_ME_EXCEDIDO', 'PROJECAO_LIMITE_EPP', 'PROJECAO_SUBLIMITE_ICMS_ISS', 'INTERDEPENDENCIA_SOCIO']);
  });

  it.each(['ME', 'EPP', 'SUBLIMITE'])('sem a linha legal %s, lança em vez de calar o alerta', (chave) => {
    expect(() => limitesDoSimples(entrada({ linhas: LINHAS.filter((l) => l.chave !== chave) }), '2026-12')).toThrow(ParametroLegalAusenteError);
  });

  /**
   * F-MU-11: a conta é da PJ. A rota ainda recusa com 400 a empresa com movimento em outra unidade, então nenhum alerta dela
   * muda hoje; este caso fixa o que a função faz quando o montador único entregar a receita somada.
   */
  it('multiunidade: a receita somada da PJ passa o limite que cada unidade sozinha não passa', () => {
    const matriz = receita({ '2026-03': 2_500_000 });
    const filial = receita({ '2026-03': 2_500_000 });
    const pj = new Map([...matriz].map(([m, v]) => [m, v + (filial.get(m) ?? 0n)]));
    for (const unidade of [matriz, filial]) expect(codigos(entrada({ receitaMensalPj: unidade }), '2026-12')).not.toContain('LIMITE_EPP_EXCEDIDO');
    const r = limitesDoSimples(entrada({ receitaMensalPj: pj }), '2026-12');
    expect(r.alertas.map((a) => a.codigo)).toEqual(['LIMITE_EPP_EXCEDIDO', 'SUBLIMITE_ICMS_ISS']);
    expect(r.sublimiteExcedido).toBe(true);
  });
});
