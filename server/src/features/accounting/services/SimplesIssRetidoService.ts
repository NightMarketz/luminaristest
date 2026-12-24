/**
 * SimplesIssRetidoService — RETENCOES-FONTE item 25 (P1): preenche a receita com ISS retido na segregação do Simples e exige a
 * confirmação da pessoa antes do DAS (dono, 24/12/2026: "Preencher e confirmar").
 *
 * O sistema sabe que a nota saiu com retenção, não que o tomador recolheu o imposto. A LC 123 art. 21 § 4º VII só dá o valor
 * por definitivo quando "devidamente recolhido"; por isso nada sai do DAS sozinho.
 */
import { ForbiddenError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../models/AccountingScope';
import { receitaIssRetidoDoMes, type ReceitaIssRetido } from '../models/simplesIssRetido';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { SimplesDasRegistro, SimplesIssRetidoView, SimplesSegregacaoParcela } from '../dtos/SimplesDto';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalDocumentRepository } from '../repositories/IFiscalDocumentRepository';
import type { IReceitaFiscalRecebimentoRepository } from '../repositories/IReceitaFiscalRecebimentoRepository';
import type { IReceitaFiscalRepository } from '../repositories/IReceitaFiscalRepository';
import type { ISimplesEntradasRepository } from '../repositories/ISimplesEntradasRepository';
import type { AuditService } from './AuditService';
import type { SimplesApuracaoService } from './SimplesApuracaoService';

export const SIMPLES_DAS_ISS_RETIDO_CONFIRMADO = 'tax.simples_das.iss_retido_confirmado';

const ehIssRetido = (p: SimplesSegregacaoParcela) => p.natureza === 'SERVICO' && p.motivo === 'ISS_RETIDO';
const somar = (ps: readonly SimplesSegregacaoParcela[]) => ps.reduce((s, p) => s + p.receitaCents, 0);

interface Leitura extends ReceitaIssRetido {
  regimeApuracao: 'COMPETENCIA' | 'CAIXA';
  declaradas: SimplesSegregacaoParcela[];
}

export class SimplesIssRetidoService {
  constructor(
    private readonly documentRepo: Pick<IFiscalDocumentRepository, 'listNfseIssRetido'>,
    private readonly receitaRepo: Pick<IReceitaFiscalRepository, 'findByCompetencia' | 'findLinhasDasVendas'>,
    private readonly recebimentoRepo: Pick<IReceitaFiscalRecebimentoRepository, 'findByCompetenciaCaixa' | 'findEstornadosNoMes'>,
    private readonly entradasRepo: Pick<ISimplesEntradasRepository, 'findSegregacao' | 'runTransaction'>,
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly apuracao: Pick<SimplesApuracaoService, 'obter'>,
    private readonly auditService: Pick<AuditService, 'append'>,
    private readonly policy: IAccountingPolicy,
  ) {}

  /** O valor calculado pelas notas, o declarado e as parcelas prontas para salvar. Não grava nada. */
  async obter(scope: AccountingScope, competencia: string): Promise<SimplesIssRetidoView> {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Sem permissão para ver a apuração de tributos desta unidade.');
    const l = await this.ler(scope, competencia);
    if (!l) throw new ValidationError(`Cadastre o perfil fiscal de ${competencia.slice(0, 4)} com regime SIMPLES: o MEI não segrega receita.`);
    const { calculadoCents, parcelas } = l.notas > 0 ? await this.sugerir(scope, competencia, l) : { calculadoCents: 0, parcelas: l.declaradas };
    return {
      competencia,
      regimeApuracao: l.regimeApuracao,
      calculadoCents,
      declaradoCents: somar(l.declaradas.filter(ehIssRetido)),
      notas: l.notas,
      conferir: l.conferir,
      parcelasSugeridas: parcelas,
      exigeConfirmacao: exige(l),
    };
  }

  /**
   * Antes do DAS: havendo nota retida ou valor declarado, a pessoa confirma o valor que está fora do DAS. O valor vai no pedido
   * para que a confirmação de um número não valha para outro.
   */
  async confirmarAntesDoDas(scope: AccountingScope, competencia: string, input: SimplesDasRegistro): Promise<void> {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Sem permissão para gerir a apuração de tributos desta unidade.');
    const l = await this.ler(scope, competencia);
    if (!l || !exige(l)) return;
    const declarado = somar(l.declaradas.filter(ehIssRetido));
    if (input.issRetidoConfirmadoCents !== declarado) {
      throw new ValidationError(
        `Há ISS retido em ${competencia}: confira a receita retirada do DAS por ISS retido (R$ ${(declarado / 100).toFixed(2).replace('.', ',')}) e confirme antes de registrar.`,
        { declaradoCents: declarado },
        'iss_retido_das_sem_confirmacao',
      );
    }
    await this.entradasRepo.runTransaction((tx) =>
      this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: SIMPLES_DAS_ISS_RETIDO_CONFIRMADO,
        targetType: 'simples_segregacao',
        targetId: `${scope.unitId}:${competencia}`,
        payload: { competencia, declaradoCents: String(declarado), calculadoCents: String(l.calculadoCents), notas: l.notas, aConferir: l.conferir.length },
      }),
    );
  }

  private async ler(scope: AccountingScope, competencia: string): Promise<Leitura | null> {
    const perfil = await this.companyProfileRepo.findByYear(scope, Number(competencia.slice(0, 4)));
    if (!perfil || perfil.regime !== 'SIMPLES') return null;
    const caixa = perfil.simplesRegimeApuracao === 'CAIXA';
    const [recebidos, estornados, doMes, segregacao] = await Promise.all([
      caixa ? this.recebimentoRepo.findByCompetenciaCaixa(scope, competencia) : [],
      caixa ? this.recebimentoRepo.findEstornadosNoMes(scope, competencia) : [],
      caixa ? [] : this.receitaRepo.findByCompetencia(scope, competencia),
      this.entradasRepo.findSegregacao(scope, competencia),
    ]);
    const recebimentos = [...new Map([...recebidos, ...estornados].map((r) => [r.id, r])).values()];
    const vendas = [...new Set([...recebimentos, ...doMes].map((x) => x.saleId))];
    // Na competência, a nota do mês cuja venda não tem receita nele também aparece, para a pessoa conferir.
    const notas = await this.documentRepo.listNfseIssRetido(scope, vendas, caixa ? null : competencia);
    const linhas = await this.receitaRepo.findLinhasDasVendas(scope, [...new Set(notas.map((n) => n.saleId))]);
    return {
      ...receitaIssRetidoDoMes({
        competencia,
        regime: caixa ? 'CAIXA' : 'COMPETENCIA',
        notas: notas.map((n) => ({ id: n.id, saleId: n.saleId, numero: n.nNFSe ?? n.numero?.toString() ?? null, dCompet: n.dCompet, valorCents: n.vServCents - n.vDescIncondCents })),
        linhas,
        recebimentos,
      }),
      regimeApuracao: caixa ? 'CAIXA' : 'COMPETENCIA',
      declaradas: (segregacao?.parcelas ?? []) as SimplesSegregacaoParcela[],
    };
  }

  /**
   * As parcelas do mês com o ISS retido no valor calculado. A declaração manual vale pelo mês inteiro e desliga a segregação que o
   * sistema deriva do NCM: sem declaração anterior, essas parcelas vão junto, senão salvar o ISS aumentaria o DAS da revenda.
   */
  private async sugerir(scope: AccountingScope, competencia: string, l: Leitura): Promise<{ calculadoCents: number; parcelas: SimplesSegregacaoParcela[] }> {
    const a = await this.apuracao.obter(scope, competencia);
    if (a.regime !== 'SIMPLES') return { calculadoCents: 0, parcelas: l.declaradas };
    const outras = l.declaradas.length > 0 ? l.declaradas.filter((p) => !ehIssRetido(p)) : a.espelho.flatMap((e) => (e.item === '1' ? e.parcelas.flatMap(parcelaDerivada) : []));
    const servico = a.atividades.filter((x) => x.natureza === 'SERVICO').reduce((s, x) => s + x.receitaCents, 0);
    const livre = Math.max(0, servico - somar(outras.filter((p) => p.natureza === 'SERVICO')));
    const calculadoCents = Math.min(l.calculadoCents, livre);
    return { calculadoCents, parcelas: calculadoCents > 0 ? [...outras, { natureza: 'SERVICO', receitaCents: calculadoCents, motivo: 'ISS_RETIDO' }] : outras };
  }
}

const exige = (l: Leitura) => l.notas > 0 || l.conferir.length > 0 || l.declaradas.some(ehIssRetido);

/** A parcela de revenda do espelho com o motivo que tira os mesmos tributos. */
function parcelaDerivada(p: { receitaCents: number; qualificacoes: Partial<Record<string, string>> }): SimplesSegregacaoParcela[] {
  const [monofasico, st] = ['PIS' in p.qualificacoes, 'ICMS' in p.qualificacoes];
  if (!monofasico && !st) return [];
  return [{ natureza: 'REVENDA', receitaCents: p.receitaCents, motivo: monofasico ? (st ? 'MONOFASICO_E_ICMS_ST' : 'MONOFASICO') : 'ICMS_ST' }];
}
