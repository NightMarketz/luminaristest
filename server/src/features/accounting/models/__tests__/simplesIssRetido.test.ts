import { receitaIssRetidoDoMes, type LinhaReceita, type NotaIssRetido, type RecebimentoDoMes } from '../simplesIssRetido';

const nota = (saleId: string, valorCents: number, x: Partial<NotaIssRetido> = {}): NotaIssRetido => ({
  id: `doc-${saleId}`, saleId, numero: '7', dCompet: '2026-10-05', valorCents: BigInt(valorCents), ...x,
});
const linha = (saleId: string, cents: number, x: Partial<LinhaReceita> = {}): LinhaReceita => ({
  saleId, competencia: '2026-10', dia: '2026-10-05', natureza: 'SERVICO', tipo: 'VENDA', receitaCents: BigInt(cents), parceriaContratoId: null, ...x,
});
const receb = (saleId: string, cents: number, status = 'ACTIVE'): RecebimentoDoMes => ({ saleId, valorCents: BigInt(cents), status });
const calc = (regime: 'COMPETENCIA' | 'CAIXA', notas: NotaIssRetido[], linhas: LinhaReceita[], recebimentos: RecebimentoDoMes[] = [], competencia = '2026-10') =>
  receitaIssRetidoDoMes({ competencia, regime, notas, linhas, recebimentos });
const motivo = (r: ReturnType<typeof calc>) => [r.calculadoCents, r.somadas.length, r.conferir.map((c) => c.motivo)];

describe('receitaIssRetidoDoMes (RETENCOES-FONTE item 25, P1)', () => {
  it('competência: soma as notas e nunca passa da receita de serviço da venda', () => {
    expect(calc('COMPETENCIA', [nota('a', 10_000), nota('b', 9_000)], [linha('a', 10_000), linha('b', 5_000), linha('b', 4_000, { natureza: 'REVENDA' })])).toEqual({
      calculadoCents: 15_000, conferir: [],
      somadas: [{ documentId: 'doc-a', numero: '7', valorCents: 10_000 }, { documentId: 'doc-b', numero: '7', valorCents: 9_000 }],
    });
  });

  it('competência: nota do mês sem receita nele vai para conferência', () => {
    expect(motivo(calc('COMPETENCIA', [nota('a', 10_000)], [linha('a', 10_000, { competencia: '2026-09', dia: '2026-09-30' })]))).toEqual([0, 0, ['sem_receita_no_mes']]);
    expect(motivo(calc('COMPETENCIA', [nota('a', 10_000)], []))).toEqual([0, 0, ['sem_receita_no_mes']]);
  });

  it('caixa: conta só o recebido no mês, na proporção do serviço', () => {
    expect(calc('CAIXA', [nota('a', 10_000)], [linha('a', 10_000)], [receb('a', 4_000)]).calculadoCents).toBe(4_000);
    // 6.000 de serviço e 4.000 de produto, metade recebida: 3.000.
    expect(calc('CAIXA', [nota('a', 6_000)], [linha('a', 6_000), linha('a', 4_000, { natureza: 'REVENDA' })], [receb('a', 5_000)]).calculadoCents).toBe(3_000);
    // Recebeu a mais (gorjeta, juros): o teto é a venda.
    expect(calc('CAIXA', [nota('a', 10_000)], [linha('a', 10_000)], [receb('a', 12_000)]).calculadoCents).toBe(10_000);
  });

  it('caixa: receita de um ano recebida em outro não é decidida aqui', () => {
    expect(motivo(calc('CAIXA', [nota('a', 10_000)], [linha('a', 10_000, { competencia: '2026-12', dia: '2026-12-30' })], [receb('a', 10_000)], '2027-01'))).toEqual([0, 0, ['virada_de_ano']]);
  });

  it.each(['CANCELAMENTO', 'DEVOLUCAO'])('%s na venda: conferir', (tipo) => {
    expect(motivo(calc('COMPETENCIA', [nota('a', 10_000)], [linha('a', 10_000), linha('a', -3_000, { tipo })]))).toEqual([0, 0, ['cancelamento_ou_devolucao']]);
  });

  it('recebimento estornado e parceria: conferir, sem afetar as outras vendas', () => {
    expect(motivo(calc('CAIXA', [nota('a', 1_000)], [linha('a', 1_000)], [receb('a', 1_000, 'REVERTED')]))).toEqual([0, 0, ['cancelamento_ou_devolucao']]);
    const r = calc('COMPETENCIA', [nota('a', 1_000), nota('b', 2_000)], [linha('a', 1_000, { parceriaContratoId: 'p' }), linha('b', 2_000)]);
    expect(r).toEqual({ calculadoCents: 2_000, somadas: [{ documentId: 'doc-b', numero: '7', valorCents: 2_000 }], conferir: [{ documentId: 'doc-a', numero: '7', valorCents: 1_000, motivo: 'parceria' }] });
  });
});
