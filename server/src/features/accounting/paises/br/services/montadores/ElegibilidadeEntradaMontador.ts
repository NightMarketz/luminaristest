import type { Prisma } from '@prisma/client';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { OutraParticipacao } from '../../../../dtos/PartnerDto';
import type { ICompanyFiscalProfileRepository } from '../../../../repositories/ICompanyFiscalProfileRepository';
import type { IPartnerRepository } from '../../../../repositories/IPartnerRepository';
import type { IReceitaFiscalRepository } from '../../../../repositories/IReceitaFiscalRepository';
import type { ISimplesEntradasRepository } from '../../../../repositories/ISimplesEntradasRepository';
import type { PresumidoTetoService } from '../../../../services/PresumidoTetoService';
import type { EntradaElegibilidade } from '../../models/regimeElegibilidade';
import type { IElegibilidadeEntradaMontador } from './IEntradaMontadores';

/** A fatia de receita da entrada de `elegibilidadeRegimeAno`. */
export type ReceitaElegibilidade = Pick<EntradaElegibilidade, 'ano' | 'receitaMensalPj'>;

/** Os 24 meses `YYYY-MM` de Y−1 e Y, em ordem. */
function mesesDaJanela(ano: number): string[] {
  return [ano - 1, ano].flatMap((a) => Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`));
}

/**
 * Entrada da elegibilidade por regime (BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO, item 8). Só lê e soma; quem decide é
 * `elegibilidadeRegimeAno`. Sem Policy: o gate é do serviço que chama (§5.4). Ainda sem consumidor nem factory: a ligação com
 * a simulação é o item 9.
 */
export class ElegibilidadeEntradaMontador implements IElegibilidadeEntradaMontador {
  constructor(
    private readonly receitaRepo: Pick<IReceitaFiscalRepository, 'somaPorCompetencia' | 'unitIdsComLinhas'>,
    private readonly entradasRepo: Pick<ISimplesEntradasRepository, 'findHistorico' | 'unitIdsComHistorico'>,
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly partnerRepo: Pick<IPartnerRepository, 'list'>,
    private readonly presumidoTeto: Pick<PresumidoTetoService, 'avaliar'>,
    private readonly legalParams: { fotografia(tabelas: readonly string[]): Promise<EntradaElegibilidade['linhas']> },
  ) {}

  /**
   * A entrada do ano, com o que o cadastro diz e nada presumido: campo sem resposta sai `null`, que `elegibilidadeRegimeAno` lê
   * como não conferido. `tx` vale para receita, perfil e sócios; o teto e os parâmetros legais leem fora dela (as assinaturas
   * deles não a recebem).
   */
  public async montar(scope: AccountingScope, ano: number, competenciaCorte: string, tx?: Prisma.TransactionClient): Promise<EntradaElegibilidade> {
    const meses = mesesDaJanela(ano);
    const [comLinhas, comHistorico, perfil, perfilAnterior, socios, tetoPresumido, linhas] = await Promise.all([
      this.receitaRepo.unitIdsComLinhas(scope.ownerUserId, meses, tx),
      this.entradasRepo.unitIdsComHistorico(scope.ownerUserId, meses, tx),
      this.companyProfileRepo.findByYear(scope, ano, tx),
      this.companyProfileRepo.findByYear(scope, ano - 1, tx),
      this.partnerRepo.list(scope, tx),
      this.presumidoTeto.avaliar(scope, ano),
      this.legalParams.fotografia(['SIMPLES_LIMITE', 'TAX_ASSESSMENT']),
    ]);
    const { receitaMensalPj } = await this.coletarReceitaPj(scope, [...comLinhas, ...comHistorico], ano, tx);

    // Vigente = em vigor em algum dia do ano até o corte. `saidaEm` é inclusiva. O dia 31 fecha qualquer mês na ordem do texto.
    const inicioDoAno = `${ano}-01-01`;
    const dezembro = `${ano}-12`;
    const fim = `${competenciaCorte < dezembro ? competenciaCorte : dezembro}-31`;

    return {
      ano,
      regimeAtual: perfil?.regime ?? null,
      inicioAtividade: (perfil?.inicioAtividadeEm ?? perfilAnterior?.inicioAtividadeEm)?.slice(0, 7) ?? null,
      receitaMensalPj,
      competenciaCorte,
      linhas,
      socios: socios.map((p) => ({
        id: p.id,
        nome: p.nome,
        tipoPessoa: p.tipoPessoa as 'PF' | 'PJ',
        residenteBrasil: p.residenteBrasil,
        outrasParticipacoes: (p.outrasParticipacoes as OutraParticipacao[] | null) ?? null,
        vigente: p.entradaEm <= fim && (p.saidaEm === null || p.saidaEm >= inicioDoAno),
      })),
      locacaoImovelProprio: perfil?.declaraLocacaoImovelProprio ?? null,
      tetoPresumido,
      lucroRealObrigatorioDeclarado: perfil?.lucroRealObrigatorio ?? null,
      // F-MU-8: as colunas nascem no PR-1b. Até lá ninguém declarou, e ausência não é "não".
      declaracaoVedacoes: null,
      declaracaoObrigacaoReal: null,
    };
  }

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
