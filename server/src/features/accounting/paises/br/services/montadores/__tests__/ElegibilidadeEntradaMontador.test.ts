import type { SimplesHistoricoMensal } from 'generated/prisma';
import type { AccountingScope } from '../../../../../models/AccountingScope';
import { ElegibilidadeEntradaMontador } from '../ElegibilidadeEntradaMontador';

const scope: AccountingScope = {
  ownerUserId: 'dono-1',
  actorUserId: 'ator-1',
  unitId: 'u1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

interface LinhaFake { dono: string; unidade: string; mes: string; receita: bigint; cota?: bigint }

/** Repositórios falsos que filtram por dono, unidade e meses pedidos, como os reais. */
function cenario(subrazao: LinhaFake[], historico: LinhaFake[] = []) {
  const doEscopo = (linhas: LinhaFake[], s: AccountingScope, meses: readonly string[]) =>
    linhas.filter((l) => l.dono === s.ownerUserId && l.unidade === s.unitId && meses.includes(l.mes));
  const somaPorCompetencia = jest.fn(async (s: AccountingScope, meses: readonly string[]) =>
    new Map(doEscopo(subrazao, s, meses).map((l) => [l.mes, { receitaCents: l.receita, cotaCents: l.cota ?? 0n }])));
  const findHistorico = jest.fn(async (s: AccountingScope, meses: readonly string[]) =>
    doEscopo(historico, s, meses).map((l) => ({ competencia: l.mes, receitaBrutaCents: l.receita }) as SimplesHistoricoMensal));
  return { montador: new ElegibilidadeEntradaMontador({ somaPorCompetencia }, { findHistorico }), somaPorCompetencia, findHistorico };
}

const linha = (unidade: string, mes: string, receita: bigint, cota?: bigint, dono = 'dono-1'): LinhaFake => ({ dono, unidade, mes, receita, cota });

describe('ElegibilidadeEntradaMontador.coletarReceitaPj', () => {
  it('soma as unidades da PJ em Y-1 e Y, sem a cota do profissional', async () => {
    const { montador } = cenario([linha('u1', '2025-12', 100_00n), linha('u2', '2025-12', 50_00n, 20_00n), linha('u2', '2026-03', 7_00n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u2'], 2026);
    expect(r.ano).toBe(2026);
    expect([...r.receitaMensalPj]).toEqual([['2025-12', 130_00n], ['2026-03', 7_00n]]);
  });

  it('na mesma unidade e mês o subrazão prevalece; o histórico de outra unidade continua na soma', async () => {
    const { montador } = cenario([linha('u1', '2026-01', 10_00n)], [linha('u1', '2026-01', 999_00n), linha('u2', '2026-01', 5_00n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u2'], 2026);
    expect(r.receitaMensalPj.get('2026-01')).toBe(15_00n);
  });

  it('mês sem dado fica fora do mapa; mês com linha que soma zero fica como zero', async () => {
    const { montador } = cenario([linha('u1', '2026-02', 0n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1'], 2026);
    expect([...r.receitaMensalPj]).toEqual([['2026-02', 0n]]);
  });

  it('pede exatamente os 24 meses da janela e repassa a transação', async () => {
    const { montador, somaPorCompetencia, findHistorico } = cenario([linha('u1', '2024-12', 1n), linha('u1', '2025-01', 2n), linha('u1', '2026-12', 3n), linha('u1', '2027-01', 4n)]);
    const tx = {} as NonNullable<Parameters<typeof montador.coletarReceitaPj>[3]>;
    const r = await montador.coletarReceitaPj(scope, ['u1'], 2026, tx);
    expect([...r.receitaMensalPj]).toEqual([['2025-01', 2n], ['2026-12', 3n]]);
    expect(somaPorCompetencia.mock.calls[0][1]).toHaveLength(24);
    expect(somaPorCompetencia).toHaveBeenCalledWith(expect.anything(), expect.anything(), tx);
    expect(findHistorico).toHaveBeenCalledWith(expect.anything(), expect.anything(), tx);
  });

  it('não lê outro dono e não conta duas vezes unidade repetida', async () => {
    const { montador } = cenario([linha('u1', '2026-01', 10_00n), linha('u1', '2026-01', 900_00n, 0n, 'dono-2')]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u1'], 2026);
    expect(r.receitaMensalPj.get('2026-01')).toBe(10_00n);
  });
});
