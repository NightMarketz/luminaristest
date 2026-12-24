import type { CompanyFiscalProfile, LegalParameter } from 'generated/prisma';
import { contadorDeDiasUteis, enesimoDiaUtilDepois } from '../../../../../lib/diaUtil';
import type { ExpectedYear } from '../../../models/complianceCycle';
import { ingressoComReceitasAnteriores, matrizObrigacoesDe } from '../../../models/obrigacoesPorRegime';
import type { RegimeEmpresa } from '../../../models/regimeEmpresa';
import type { ObligationCalendarPort } from '../../../ports/ObligationCalendarPort';
import type { ICompanyFiscalProfileRepository } from '../../../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../../../repositories/IFiscalProfileRepository';
import { ocorrenciasEsperadas } from '../domain/ocorrenciasEsperadas';
import { PRE_REQUISITOS_BR } from '../models/cicloFiscal';
import { fimDasObrigacoes } from '../models/periodosEsperados';
import { primeiroDiaDoPeriodo, ultimoDiaDoPeriodo } from '../models/prazoObrigacao';

/** O que o calendário usa do serviço de parâmetros legais (`LegalParameterService`): as linhas publicadas das tabelas. */
interface FotografiaLegal {
  fotografia(tabelas: readonly string[]): Promise<LegalParameter[]>;
}

const paraIngresso = (p: CompanyFiscalProfile) => ({
  ano: p.anoCalendario,
  regime: p.regime as RegimeEmpresa,
  inicioAtividadeEm: p.inicioAtividadeEm,
  simplesExclusaoEfeitosEm: p.simplesExclusaoEfeitosEm,
});

/**
 * Dono, 23/12/2026: na virada, enquanto o perfil novo não vem, valem os prazos do regime anterior. Não quando já se sabe que ele
 * acabou: empresa encerrada ou fora do Simples.
 */
function continuaNoAnoSeguinte(p: CompanyFiscalProfile): boolean {
  const fim = fimDasObrigacoes(p);
  return (fim === null || fim > `${p.anoCalendario}-12-31`) && p.simplesExclusaoEfeitosEm === null;
}

/** CICLO-FISCAL PR-1 (BRIEF itens 4 e 6) — o calendário brasileiro da PJ: perfil do ano, matriz, prazos e feriados. */
export class CalendarioObrigacoesBrAdapter implements ObligationCalendarPort {
  readonly countryPrerequisites = PRE_REQUISITOS_BR;
  /** CTN art. 173 I: o Fisco cobra até 5 anos contados do 1º dia do exercício seguinte. */
  readonly reviewableYears = 5;

  constructor(
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findManyByOwner'>,
    private readonly legalParams: FotografiaLegal,
  ) {}

  async expectedOccurrences(ownerUserId: string, fiscalYear: number): Promise<ExpectedYear | null> {
    const [doAno, anterior] = await Promise.all([fiscalYear, fiscalYear - 1].map((ano) => this.companyProfileRepo.findByYear({ ownerUserId }, ano)));
    const perfil = doAno ?? (anterior && continuaNoAnoSeguinte(anterior) ? { ...anterior, anoCalendario: fiscalYear } : null);
    if (!perfil) return null;
    const [codMun, matriz, prazos, feriados] = await Promise.all([
      this.municipio(ownerUserId),
      this.legalParams.fotografia(['OBRIGACAO_REGIME']),
      this.legalParams.fotografia(['PRAZO_OBRIGACAO', 'IBS_CBS']),
      this.feriados(),
    ]);
    const { regime, inativa, formaApuracaoIrpjCsll, inicioAtividadeEm, encerramentoAtividadeEm, baixaCnpjEm } = perfil;
    const { aporteInvestidorAnjo, livroCaixaSemEscrituracao, distribuicaoAcimaBase } = perfil;
    const esperadas = ocorrenciasEsperadas(
      {
        regime: regime as RegimeEmpresa,
        inativa,
        formaApuracaoIrpjCsll,
        inicioAtividadeEm,
        encerramentoAtividadeEm,
        baixaCnpjEm,
        codMun,
        condicoes: { aporteInvestidorAnjo, livroCaixaSemEscrituracao, distribuicaoAcimaBase },
        derivadas: { ingressoComReceitasAnteriores: ingressoComReceitasAnteriores(paraIngresso(perfil), anterior && paraIngresso(anterior)) },
      },
      matrizObrigacoesDe(matriz, `${fiscalYear}-12-31`),
      prazos,
      feriados,
      fiscalYear,
    );
    if (doAno) return esperadas;
    const pergunta = `Prazo pelo regime de ${fiscalYear - 1}. Cadastre o perfil fiscal da empresa de ${fiscalYear} para confirmá-lo.`;
    return { ...esperadas, occurrences: esperadas.occurrences.map((o) => ({ ...o, pendingQuestion: [pergunta, o.pendingQuestion].filter(Boolean).join(' ') })) };
  }

  periodBounds(period: string): { start: string; end: string } {
    return { start: primeiroDiaDoPeriodo(period), end: ultimoDiaDoPeriodo(period) };
  }

  async businessDayCounter(ownerUserId: string, today: string): Promise<(dueDate: string) => number> {
    return contadorDeDiasUteis(today, await this.feriados(), await this.municipio(ownerUserId));
  }

  async cutoffDays(ownerUserId: string, businessDay: number): Promise<(period: string) => string> {
    const [feriados, codMun] = [await this.feriados(), await this.municipio(ownerUserId)];
    return (period) => enesimoDiaUtilDepois(ultimoDiaDoPeriodo(period), businessDay, feriados, codMun);
  }

  private feriados() {
    return this.legalParams.fotografia(['FERIADO_NACIONAL', 'FERIADO_LOCAL']);
  }

  /** O calendário é da PJ: o feriado municipal só vale quando todas as unidades são do mesmo município. */
  private async municipio(ownerUserId: string): Promise<string | null> {
    const municipios = new Set((await this.fiscalProfileRepo.findManyByOwner(ownerUserId)).map((p) => p.codMun));
    return municipios.size === 1 ? ([...municipios][0] ?? null) : null;
  }
}
