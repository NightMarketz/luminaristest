import type { Prisma } from '@prisma/client';
import type { AccountingScope } from '../../../../models/AccountingScope';
import type { IReceitaFiscalRepository } from '../../../../repositories/IReceitaFiscalRepository';
import type { ISimplesEntradasRepository } from '../../../../repositories/ISimplesEntradasRepository';
import type { EntradaElegibilidade } from '../../models/regimeElegibilidade';

/** A fatia de receita da entrada de `elegibilidadeRegimeAno`; os demais campos entram nos passos seguintes do item 8. */
export type ReceitaElegibilidade = Pick<EntradaElegibilidade, 'ano' | 'receitaMensalPj'>;

/** Os 24 meses `YYYY-MM` de Y−1 e Y, em ordem. */
function mesesDaJanela(ano: number): string[] {
  return [ano - 1, ano].flatMap((a) => Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`));
}

/**
 * Entrada da elegibilidade por regime (BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO, item 8). Só lê e soma; quem decide é
 * `elegibilidadeRegimeAno`. Parte 8a: a receita da PJ. Ainda não implementa `IElegibilidadeEntradaMontador` (falta `montar`)
 * nem é ligada na factory.
 */
export class ElegibilidadeEntradaMontador {
  constructor(
    private readonly receitaRepo: Pick<IReceitaFiscalRepository, 'somaPorCompetencia'>,
    private readonly entradasRepo: Pick<ISimplesEntradasRepository, 'findHistorico'>,
  ) {}

  /**
   * Receita mensal da PJ inteira em Y−1 e Y (F-MU-11 a). Em cada unidade × mês vale a regra do `SimplesApuracaoService`: com
   * linha no subrazão, receita menos a cota do profissional; sem linha, o histórico declarado. A escolha vem ANTES da soma,
   * senão o subrazão de uma unidade apagaria o histórico de outra. Mês sem dado em nenhuma unidade fica fora do mapa (não é zero).
   * Não corta por competência: o corte é da função pura.
   *
   * `unitIds` = todas as unidades da PJ, resolvidas pelo chamador; as leituras seguem no escopo do dono de `scope`.
   */
  public async coletarReceitaPj(
    scope: AccountingScope,
    unitIds: readonly string[],
    ano: number,
    tx?: Prisma.TransactionClient,
  ): Promise<ReceitaElegibilidade> {
    const meses = mesesDaJanela(ano);
    const porUnidade = await Promise.all(
      [...new Set(unitIds)].map(async (unitId) => {
        const daUnidade: AccountingScope = { ...scope, unitId };
        const [subrazao, historico] = await Promise.all([
          this.receitaRepo.somaPorCompetencia(daUnidade, meses, tx),
          this.entradasRepo.findHistorico(daUnidade, meses, tx),
        ]);
        const receita = new Map(historico.map((h) => [h.competencia, h.receitaBrutaCents]));
        for (const [mes, s] of subrazao) receita.set(mes, s.receitaCents - s.cotaCents);
        return receita;
      }),
    );

    const receitaMensalPj = new Map<string, bigint>();
    for (const mes of meses) {
      const valores = porUnidade.map((r) => r.get(mes)).filter((v): v is bigint => v !== undefined);
      if (valores.length > 0) receitaMensalPj.set(mes, valores.reduce((a, b) => a + b, 0n));
    }
    return { ano, receitaMensalPj };
  }
}
