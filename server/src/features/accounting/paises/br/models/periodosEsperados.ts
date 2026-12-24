import { ValidationError } from '../../../../../lib/errors';
import { modalidadeDoRegime, parametrosDoMes, PERIODOS_PIS_COFINS } from '../../../models/pisCofinsCalc';
import type { ModalidadePisCofins, ParametroPisCofins } from '../../../models/pisCofinsParams';
import { PERIODOS_TRIMESTRAIS, trimestresEmAtividade } from '../../../models/taxAssessmentCalc';
import { mesesEmAtividade } from '../../../models/taxAssessmentCalcAnual';
import { LALUR_MESES } from './Lalur.model';

/**
 * BE-INCR-CICLO-FISCAL PR-0 (BRIEF item 4) — os períodos que cada família de tributo espera no ano, extraídos do
 * `TaxAssessmentPeriodosService` sem mudar regra: quem lista os períodos na tela e quem monta o calendário de obrigações
 * usam as mesmas funções. `null` = o regime não apura a família.
 */
export interface PerfilPeriodos {
  regime: string;
  formaApuracaoIrpjCsll: string | null;
  inicioAtividadeEm: string | null;
  encerramentoAtividadeEm: string | null;
  baixaCnpjEm: string | null;
}

export const ehDoSimples = (regime: string): boolean => regime === 'SIMPLES' || regime === 'MEI';

/**
 * O dia em que as obrigações da empresa acabam; `null` = não acabaram. No lucro, quando a atividade para. No Simples e no MEI, só
 * na baixa do CNPJ (dono, 24/12/2026): parado, o MEI ainda deve o valor fixo (Res. CGSN 140/2018 art. 101), e a ME ou EPP ainda
 * entrega a declaração (art. 72 § 7º).
 */
export function fimDasObrigacoes(perfil: Pick<PerfilPeriodos, 'regime' | 'encerramentoAtividadeEm' | 'baixaCnpjEm'>): string | null {
  return ehDoSimples(perfil.regime) ? perfil.baixaCnpjEm : perfil.encerramentoAtividadeEm;
}

export interface PeriodoDoAno {
  periodo: string;
  ativo: boolean;
}

/**
 * ADR D1: REAL com a forma nula ⇒ TRIMESTRAL efetivo; PRESUMIDO só é trimestral. Usado pela trava (null ×
 * 'TRIMESTRAL' nesses regimes não é troca).
 */
export function formaEfetiva(regime: string, forma: string | null): string | null {
  return forma ?? (regime === 'REAL' || regime === 'PRESUMIDO' ? 'TRIMESTRAL' : null);
}

const apuraLucro = (regime: string): boolean => regime === 'PRESUMIDO' || regime === 'REAL';

/** IRPJ/CSLL: `T01..T04`, ou `A01..A12` + `A00` no anual (F-P3 a: o `A00` está em atividade se houver ≥ 1 mês). */
export function periodosIrpjCsll(perfil: PerfilPeriodos, ano: number): { forma: 'ANUAL' | 'TRIMESTRAL'; periodos: PeriodoDoAno[] } | null {
  if (!apuraLucro(perfil.regime)) return null;
  if (formaEfetiva(perfil.regime, perfil.formaApuracaoIrpjCsll) !== 'ANUAL') {
    const ativos = new Set<string>(trimestresEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm));
    return { forma: 'TRIMESTRAL', periodos: PERIODOS_TRIMESTRAIS.map((periodo) => ({ periodo, ativo: ativos.has(periodo) })) };
  }
  const meses = mesesEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm);
  const mensais = LALUR_MESES.map((periodo) => ({ periodo, ativo: meses.includes(Number(periodo.slice(1))) }));
  return { forma: 'ANUAL', periodos: [...mensais, { periodo: 'A00', ativo: meses.length > 0 }] };
}

/** PIS/Cofins: `M01..M12` pela modalidade do regime; mês sem linha vigente sai com o motivo da função pura (D9). */
export function periodosPisCofins(
  perfil: PerfilPeriodos,
  ano: number,
  tabela: readonly ParametroPisCofins[],
): { modalidade: ModalidadePisCofins; periodos: Array<PeriodoDoAno & { revogado?: string }> } | null {
  if (!apuraLucro(perfil.regime)) return null;
  const modalidade = modalidadeDoRegime(perfil.regime);
  const meses = mesesEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm);
  const periodos = PERIODOS_PIS_COFINS.map((periodo) => {
    const base = { periodo, ativo: meses.includes(Number(periodo.slice(1))) };
    try {
      parametrosDoMes(tabela, ano, periodo, modalidade);
      return base;
    } catch (e) {
      // A única recusa da função é a de linha vigente ausente (revogação a partir de 2027-01, D9); o texto cita a fonte.
      if (!(e instanceof ValidationError)) throw e;
      return { ...base, revogado: e.message };
    }
  });
  return { modalidade, periodos };
}

/** Simples e MEI: as 12 competências do ano; antes do mês de início ou depois do mês da baixa ⇒ fora da atividade. */
export function periodosSimples(perfil: PerfilPeriodos, ano: number): PeriodoDoAno[] | null {
  if (!ehDoSimples(perfil.regime)) return null;
  const meses = mesesEmAtividade(ano, perfil.inicioAtividadeEm, fimDasObrigacoes(perfil));
  return Array.from({ length: 12 }, (_, i) => ({ periodo: `${ano}-${String(i + 1).padStart(2, '0')}`, ativo: meses.includes(i + 1) }));
}
