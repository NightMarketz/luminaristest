import type { CompanyFiscalProfile, LegalParameter } from 'generated/prisma';
import { contadorDeDiasUteis, enesimoDiaUtilDepois } from '../../../../../lib/diaUtil';
import type { ExpectedOccurrence } from '../../../models/complianceCycle';
import { ingressoComReceitasAnteriores, matrizObrigacoesDe } from '../../../models/obrigacoesPorRegime';
import type { RegimeEmpresa } from '../../../models/regimeEmpresa';
import type { ObligationCalendarPort } from '../../../ports/ObligationCalendarPort';
import type { ICompanyFiscalProfileRepository } from '../../../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../../../repositories/IFiscalProfileRepository';
import { ocorrenciasEsperadas } from '../domain/ocorrenciasEsperadas';
import { PRE_REQUISITOS_BR } from '../models/cicloFiscal';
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

/** CICLO-FISCAL PR-1 (BRIEF itens 4 e 6) — o calendário brasileiro da PJ: perfil do ano, matriz, prazos e feriados. */
export class CalendarioObrigacoesBrAdapter implements ObligationCalendarPort {
  readonly countryPrerequisites = PRE_REQUISITOS_BR;

  constructor(
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findManyByOwner'>,
    private readonly legalParams: FotografiaLegal,
  ) {}

  async expectedOccurrences(ownerUserId: string, fiscalYear: number): Promise<ExpectedOccurrence[] | null> {
    const perfil = await this.companyProfileRepo.findByYear({ ownerUserId }, fiscalYear);
    if (!perfil) return null;
    const [anterior, codMun, matriz, prazos, feriados] = await Promise.all([
      this.companyProfileRepo.findByYear({ ownerUserId }, fiscalYear - 1),
      this.municipio(ownerUserId),
      this.legalParams.fotografia(['OBRIGACAO_REGIME']),
      this.legalParams.fotografia(['PRAZO_OBRIGACAO', 'IBS_CBS']),
      this.feriados(),
    ]);
    const { regime, inativa, formaApuracaoIrpjCsll, inicioAtividadeEm, encerramentoAtividadeEm } = perfil;
    const { aporteInvestidorAnjo, livroCaixaSemEscrituracao, distribuicaoAcimaBase } = perfil;
    return ocorrenciasEsperadas(
      {
        regime: regime as RegimeEmpresa,
        inativa,
        formaApuracaoIrpjCsll,
        inicioAtividadeEm,
        encerramentoAtividadeEm,
        codMun,
        condicoes: { aporteInvestidorAnjo, livroCaixaSemEscrituracao, distribuicaoAcimaBase },
        derivadas: { ingressoComReceitasAnteriores: ingressoComReceitasAnteriores(paraIngresso(perfil), anterior && paraIngresso(anterior)) },
      },
      matrizObrigacoesDe(matriz, `${fiscalYear}-12-31`),
      prazos,
      feriados,
      fiscalYear,
    );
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
