import type { Prisma } from '@prisma/client';
import type { AlertaSimples } from '../../../../dtos/SimplesDto';
import type { RegimeSimulado } from '../../../../dtos/TaxSimulationDto';
import type { ApuracaoIbsCbsInput } from '../../../../models/ibsCbsCompetencia';
import type { TributoConsumo } from '../../../../models/ibsCbsParams';
import type { EntradaPisCofins, PeriodoPisCofins } from '../../../../models/pisCofinsCalc';
import type { ApuracaoInput } from '../../../../models/simplesCalc';
import type { EntradaPresumido, EntradaReal, PeriodoTrimestral } from '../../../../models/taxAssessmentCalc';
import type { AssessmentInputAssembler } from '../../../../ports/AssessmentInputAssembler';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { EntradaElegibilidade } from '../../models/regimeElegibilidade';

/**
 * Interfaces dos montadores de entrada do Brasil (borda; BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO §5.3, item 3 do PR-0).
 *
 * Especializam a porta do centro (`ports/AssessmentInputAssembler.ts`) com os tipos do país. Classe por tributo em
 * `paises/br/services/montadores/` (F-MU-1 a), injetada pela factory no serviço da rota e no `TaxSimulationService`.
 * Implementação: Simples no PR-2; IRPJ/CSLL, PIS/COFINS e IBS/CBS no PR-3; elegibilidade no PR-1. Um arquivo só para as cinco
 * (e não um por interface) porque no PR-0 são só tipos; cada classe nasce no arquivo dela.
 */

/**
 * Simples Nacional, por competência `YYYY-MM`. `TExtra` = o que só a rota usa hoje (`calculada`, `entrada`, `receitas`,
 * `beneficios`, `tieOut`, `regimeApuracao`, `baseCaixa`, `impedimentoCaixa`, `dasSemSegregacaoCents`, `receitaPaCents`): a
 * interface `Montagem` de `SimplesApuracaoService.ts`, sem mudança de campo, que o PR-2 move para cá como `MontagemSimplesExtra`
 * (no PR-0 ela segue privada do serviço, que não é tocado).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type ISimplesEntradaMontador<TExtra = {}> = AssessmentInputAssembler<
  string,
  ApuracaoInput,
  AlertaSimples,
  TExtra,
  RegimeSimulado
>;

/** A entrada de um trimestre de IRPJ ou CSLL: a do Presumido ou a do Real (as funções puras de `taxAssessmentCalc.ts`). */
export type EntradaIrpjCsllTrimestre = EntradaPresumido | EntradaReal;
export type IIrpjCsllEntradaMontador = AssessmentInputAssembler<
  { ano: number; periodo: PeriodoTrimestral },
  EntradaIrpjCsllTrimestre,
  never,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  {},
  RegimeSimulado
>;

export type IPisCofinsEntradaMontador = AssessmentInputAssembler<
  { ano: number; periodo: PeriodoPisCofins },
  EntradaPisCofins,
  never,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  {},
  RegimeSimulado
>;

export type IIbsCbsEntradaMontador = AssessmentInputAssembler<
  { ano: number; mes: number; tributo: TributoConsumo },
  ApuracaoIbsCbsInput,
  never,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  {},
  RegimeSimulado
>;

/** Só BR: a entrada da elegibilidade é do Brasil (CGSN 140, Lei 9.718), não uma entrada de apuração; por isso não usa a porta. */
export interface IElegibilidadeEntradaMontador {
  montar(
    scope: AccountingScope,
    ano: number,
    competenciaCorte: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EntradaElegibilidade>;
}
