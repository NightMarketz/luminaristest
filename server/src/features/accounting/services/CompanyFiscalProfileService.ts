import { Prisma } from 'generated/prisma';
import type { CompanyFiscalProfile } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, UnitDeletedError, UnitNotFoundError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { UnitRowPort } from '../ports/OriginPorts';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { ICompanyFiscalProfileRepository, CompanyFiscalProfileData } from '../repositories/ICompanyFiscalProfileRepository';
import type { ICompanySignerRepository } from '../repositories/ICompanySignerRepository';
import type { IAccountingContactRepository } from '../repositories/IAccountingContactRepository';
import type { AuditService } from '../../platform/public/audit';
import type { AccountingReportService } from './AccountingReportService';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { ILalurRepository } from '../paises/br/repositories/ILalurRepository';
import { LALUR_MESES, LALUR_QUARTERS } from '../paises/br/models/Lalur.model';
import { ehDoSimples, formaEfetiva } from '../paises/br/models/periodosEsperados';
import { scopeToday } from '../../platform/public/dates';
import { regimeUnidadeEsperado } from '../models/regimeEmpresa';
import type { PerfilParaPrefill } from '../models/spedPerfilPrefill';
import type { CompanyDeclarante, IBS_CBS_OPCOES, JcpBaseContas, SIMPLES_REGIMES_APURACAO, UpsertCompanyFiscalProfileInput } from '../dtos/CompanyFiscalProfileDto';
import { JCP_BASE_GRUPOS } from '../dtos/CompanyFiscalProfileDto';
import type { IAccountRepository } from '../repositories/IAccountRepository';

export type IbsCbsOpcao = (typeof IBS_CBS_OPCOES)[number];
export type SimplesRegimeApuracao = (typeof SIMPLES_REGIMES_APURACAO)[number];
import { ingressoComReceitasAnteriores, matrizObrigacoesDe, resolverObrigacoes, type Entrega, type ObrigacaoResolvida, type PerfilParaObrigacoes } from '../models/obrigacoesPorRegime';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import type { CondicoesPerfil, ObrigacaoSped, StatusObrigacao } from '../models/obrigacoesPorRegime';
import type { RegimeEmpresa } from '../models/regimeEmpresa';
import { TABELA_ANEXO_XI, chavesInexistentes } from '../models/meiAnexoXi';
import { anoComecaNoOuDepoisDoMarco, anoTerminaAntesDoMarco, dataDoMarco, inicioOpcaoIbsCbsDasCompetencia, rotuloDoMarco } from '../models/marcoLegal';
import type { LinhaLegal } from '../../legalParameters/models/legalParameter';
import type { PresumidoTetoService } from './PresumidoTetoService';
import { motivosDoTeto } from '../paises/br/domain/elegibilidadeRegimeAno';

export const COMPANY_FISCAL_PROFILE_UPDATED = 'company_fiscal_profile.updated';
export const COMPANY_FISCAL_PROFILE_DELETED = 'company_fiscal_profile.deleted';
export const COMPANY_FISCAL_PROFILE_ECF_TRANSMITTED = 'company_fiscal_profile.ecf_transmitted';

/** Lei 11.638/2007 art. 3º p.ú. — grande porte: ativo total > R$ 240 mi OU receita bruta anual > R$ 300 mi, no exercício anterior. */
const GRANDE_PORTE_ATIVO_CENTS = 240_000_000_00;
const GRANDE_PORTE_RECEITA_CENTS = 300_000_000_00;

/** Ano-calendário corrente no fuso do escopo (ADR do fuso) — nunca `new Date().getFullYear()`. */
export function anoCorrente(scope: AccountingScope): number {
  return Number(scopeToday(scope).slice(0, 4));
}

export interface CompanyFiscalProfileView {
  ano: number;
  regime: RegimeEmpresa;
  grandePorte: boolean | null;
  inativa: boolean;
  condicoes: CondicoesPerfil;
  declarante: CompanyDeclarante | null;
  ecd: { indNire: string; nire: string | null; numOrd: string | null; natLivr: string | null } | null;
  ecf: { indAliqCsll: string | null; indRecReceita: string | null } | null;
  contadorContactId: string | null;
  representanteLegalSignerId: string | null;
  ecfRecibo: string | null;
  regimeTravadoEm: string | null;
  // X7 Fase A (BRIEF itens 1, 2, 2b)
  formaApuracaoIrpjCsll: string | null;
  formaApuracaoTravadaEm: string | null;
  lucroRealObrigatorio: boolean | null;
  inicioAtividadeEm: string | null;
  encerramentoAtividadeEm: string | null;
  lc224AcrescimoSuspenso: boolean;
  lc224LiminarReferencia: string | null;
  // X7 Fase B (BRIEF B item 3b)
  prestadoraExclusivaServicos: boolean;
  declaraNaoProfissaoRegulamentada: boolean; // BE-INCR-TAX-PRESUMIDO-16 (F-P16-1 a)
  meiContribuinteIcms: boolean | null; // X14 PR-4 item 25
  meiContribuinteIss: boolean | null;
  meiTransportadorCargas: boolean | null;
  meiOcupacoes: string[] | null; // SIMPLES-PISO-ANEXO-XI item 12
  simplesRegimeApuracao: SimplesRegimeApuracao; // X14 F-PR4-12 (b)
  simplesExclusaoEfeitosEm: string | null; // X14-CAIXA item 7 (F-CX-3 a)
  simplesCaixaPrazoCartaoDebitoDias: number | null; // X14-CAIXA item 7a
  simplesCaixaPrazoCartaoCreditoDias: number | null;
  jcpBaseContas: JcpBaseContas | null; // IRRF-DISTRIBUICAO item 8 (F-IRD-15)
  receitaTotalAnoAnteriorCents: string | null; // PRESUMIDO-TETO-78MI item 5: centavos (bigint) como string
  reinfClassTrib: string | null; // EFD-REINF PR-1 (item 4): Tabela 08 do optante (01–03)
  sociedadeEmpresaria: boolean; // EFICIENCIA-FISCAL PR-5 item 25 (checklist hospitalar)
  alvaraSanitarioValidoAte: string | null;
  alvaraSourceDocumentId: string | null;
  declaraLocacaoImovelProprio: boolean | null; // EFICIENCIA-FISCAL PR-5 item 30
  declaraCessaoMaoDeObraMedica: boolean | null;
  ibsCbsOpcaoS1: IbsCbsOpcao | null; // X14 PR-2 item 14
  ibsCbsOpcaoS2: IbsCbsOpcao | null;
  complianceAutoConfirmFamilies: string[]; // CICLO-FISCAL item 16
  complianceAutoConfirmSince: Record<string, string>; // item 17: família → dia em que foi ligada
  complianceCutoffBusinessDay: number;
  assessmentUnitId: string | null;
  complianceTrackingSince: string | null; // AAAA-MM; o calendário começa neste mês
  baixaCnpjEm: string | null; // só no Simples e no MEI: a baixa encerra as obrigações
  updatedAt: string;
}

/** PUT (F-XP-8 a): o perfil salvo + unidades cujo `FiscalProfile.regimeTributario` diverge do regime do ano corrente. */
export interface CompanyFiscalProfileUpsertView extends CompanyFiscalProfileView {
  unidadesDivergentes: string[];
}

export interface ObrigacaoComFaltantes {
  obrigacao: ObrigacaoSped;
  status: StatusObrigacao;
  fonte: string;
  perguntaPendente?: string;
  /** L-7694: prazos da obrigação de calendário (RECEITAS_ANTERIORES_OPCAO). */
  entregas?: Entrega[];
  faltantes: string[];
}

/** L-7694: o que o chamador de `resolverObrigacoesEm` dá — as condições derivadas o serviço calcula. */
export type PerfilBaseParaObrigacoes = Omit<PerfilParaObrigacoes, 'derivadas'> & { inicioAtividadeEm: string | null };

export interface CompanyObligationsView {
  ano: number;
  perfil: 'COMPLETO' | 'INCOMPLETO' | 'AUSENTE';
  regime?: RegimeEmpresa;
  obrigacoes: ObrigacaoComFaltantes[];
  avisos: string[];
}

/**
 * Campos exigidos por arquivo, espelhando o que os DTOs de geração obrigam HOJE (fonte = o próprio contrato de
 * entrada, que já cita o manual): ECD 0000 → `SpedEcdDto.DeclarantSchema` (nome/cnpj/uf/codMun obrigatórios; ie/im
 * opcionais) + `BookSchema` + `indGrandePorte`; ECF 0000/0030 → `SpedEcfDto.DeclarantSchema`.
 */
const DECLARANTE_ECD: (keyof CompanyDeclarante)[] = ['nome', 'cnpj', 'uf', 'codMun'];
const DECLARANTE_ECF: (keyof CompanyDeclarante)[] = ['cnpj', 'nome', 'codNat', 'cnaeFiscal', 'endereco', 'bairro', 'uf', 'codMun', 'cep', 'email'];

export interface CicloDeObrigacoes {
  /** As famílias que algum tratador do ciclo declara. */
  families(): readonly string[];
  units: UnitRowPort;
}

/**
 * BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, BRIEF itens 6, 7, 9, 10; F-XP-2/3 → a) — perfil fiscal da EMPRESA por
 * ano. Chave (dono, ano) — instância = CNPJ raiz (R8). Policy = a do perfil fiscal (item 6).
 *
 * Referências (item 7) resolvidas DENTRO da tx do upsert, com `tx` propagado (gate autoritativo dentro da tx):
 * contador = `AccountingContact` vivo do escopo; representante legal = `CompanySigner` vivo do dono. Id de outro
 * escopo → 404 (nunca 403, mesma regra de `expandSignerContacts`).
 *
 * Obrigações (item 9): faltantes só para obrigação OBRIGATORIA ou CONDICIONAL — FACULTATIVA não cobra dado de quem
 * não é obrigado a entregar; CONDICIONAL também cobra a resposta pendente (`condicoes.<chave>`).
 */
export class CompanyFiscalProfileService {
  constructor(
    private readonly repo: ICompanyFiscalProfileRepository,
    private readonly signerRepo: ICompanySignerRepository,
    private readonly contactRepo: IAccountingContactRepository,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    // PR-2: unidades do dono (F-XP-8 a) e BP/DRE do exercício anterior para o aviso de grande porte (F-XP-6 a).
    private readonly fiscalProfileRepo: IFiscalProfileRepository,
    private readonly reportService: AccountingReportService,
    // X7 Fase B PR-4 (BRIEF B item 2, F-TB-6 a): o e-Lalur do ano, em todas as unidades do dono — só leitura.
    private readonly lalurRepo: Pick<ILalurRepository, 'countByOwnerYearPeriods'>,
    /** BE-INCR-LEGAL-PARAMS PR-2 (F-LP-4 a): fotografia `OBRIGACAO_REGIME` (matriz regime × obrigação). */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    /** BE-INCR-IRRF-DISTRIBUICAO PR-1 (item 8): contas do mapa do PL na base do JCP — escopo e natureza. */
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    /** PRESUMIDO-TETO-78MI item 9a (F-PT-1 c) e item 10 (F-PT-5 a): o teto do Presumido nos avisos das obrigações. */
    private readonly presumidoTeto: Pick<PresumidoTetoService, 'avaliar'>,
    /** CICLO-FISCAL PR-2 (item 16): o que a política do ciclo aceita. Sem ele, nenhuma família nem unidade passa. */
    private readonly ciclo: CicloDeObrigacoes = { families: () => [], units: { findUnitRowState: async () => null } },
  ) {}

  /**
   * PR-2 — a matriz vigente em `data` aplicada ao perfil. Também é o que o onboarding chama (SystemProvisioningService)
   * para não montar a fotografia por conta própria. Os chamadores passam HOJE (fuso do escopo): a matriz em código não
   * lia vigência, e filtrar pelo ano do perfil tiraria a DCTFWEB (vigente desde 2025) de um perfil de 2024 — mudança
   * de comportamento que esta cópia não decide (relatório do PR-2, "Lacunas de spec").
   */
  async resolverObrigacoesEm(scope: AccountingScope, ano: number, perfil: PerfilBaseParaObrigacoes): Promise<ObrigacaoResolvida[]> {
    // L-7694: a condição derivada (Res. CGSN 140 art. 144-D) lê o perfil do ano anterior — aqui, para que nenhum chamador
    // (onboarding incluso) resolva a matriz sem ela.
    const anterior = await this.repo.findByYear(scope, ano - 1);
    const derivadas = {
      ingressoComReceitasAnteriores: ingressoComReceitasAnteriores(
        { ano, regime: perfil.regime, inicioAtividadeEm: perfil.inicioAtividadeEm, simplesExclusaoEfeitosEm: null },
        anterior ? { ano: anterior.anoCalendario, regime: anterior.regime as RegimeEmpresa, inicioAtividadeEm: anterior.inicioAtividadeEm, simplesExclusaoEfeitosEm: anterior.simplesExclusaoEfeitosEm } : null,
      ),
    };
    return resolverObrigacoes({ ...perfil, derivadas }, matrizObrigacoesDe(await this.legalParams.fotografia(['OBRIGACAO_REGIME']), scopeToday(scope)));
  }

  async get(scope: AccountingScope, ano: number): Promise<CompanyFiscalProfileView | null> {
    this.assertRead(scope);
    const row = await this.repo.findByYear(scope, ano);
    return row ? toView(row) : null;
  }

  /**
   * PR-2 item 16 (F-XP-5 a): depois de `ecf-transmitida`, mudar o regime do ano → 409 REGIME_TRAVADO — a ECF
   * retificadora não pode mudar o regime (IN RFB 2.004/2021 art. 7º §2º). Os demais campos seguem editáveis.
   * F-XP-8 (a): no ano corrente, devolve as unidades cujo perfil diverge do regime (aceita, não bloqueia).
   */
  async upsert(scope: AccountingScope, ano: number, input: UpsertCompanyFiscalProfileInput): Promise<CompanyFiscalProfileUpsertView> {
    this.assertManage(scope);
    const data = toData(input);
    // X14 PR-2 item 14: a opção do IBS/CBS no DAS existe a partir do marco INICIO_OPCAO_IBS_CBS_DAS (LC 214 art. 517 + 544 III;
    // LC 123 art. 13 §§ 9º a 11). Onda 3.2 (#1363): o marco vem da tabela MARCO_LEGAL, lido só quando há opção no payload.
    if (data.ibsCbsOpcaoS1 !== null || data.ibsCbsOpcaoS2 !== null) {
      const inicioOpcao = dataDoMarco(await this.legalParams.fotografia(['MARCO_LEGAL']), 'INICIO_OPCAO_IBS_CBS_DAS', `${ano}-01-01`);
      if (anoTerminaAntesDoMarco(ano, inicioOpcao)) {
        throw new ValidationError(`A opção do IBS/CBS por semestre só existe a partir de ${rotuloDoMarco(inicioOpcao)} (perfil de ${ano}).`);
      }
    }
    if (data.simplesRegimeApuracao === 'CAIXA') {
      assertCaixaAntesDoFim(ano, data, dataDoMarco(await this.legalParams.fotografia(['MARCO_LEGAL']), 'FIM_REGIME_CAIXA_SIMPLES', `${ano}-01-01`));
    }
    // SIMPLES-PISO-ANEXO-XI item 12 (decisões 2 e 4 do dono, chat, 10/10): campo opcional, mas chave que veio e não existe
    // no Anexo XI (Res. CGSN 140 art. 100 caput e § 1º-C I) ⇒ 400. A vigência na competência é checada na apuração.
    if (input.meiOcupacoes) {
      const inexistentes = chavesInexistentes(await this.legalParams.fotografia([TABELA_ANEXO_XI]), input.meiOcupacoes);
      if (inexistentes.length > 0) {
        throw new ValidationError(`Ocupação do MEI fora do Anexo XI da Res. CGSN 140: ${inexistentes.join(', ')}.`, { meiOcupacoes: inexistentes });
      }
    }
    if (data.complianceTrackingSince && !data.complianceTrackingSince.startsWith(`${ano}-`)) {
      throw new ValidationError(`O mês de início do acompanhamento tem de ser de ${ano}.`, { complianceTrackingSince: data.complianceTrackingSince });
    }
    return this.repo.runTransaction(async (tx) => {
      const atual = await this.repo.findByYear(scope, ano, tx);
      if (atual?.regimeTravadoEm && atual.regime !== data.regime) {
        throw new ConflictError(
          `REGIME_TRAVADO: a ECF de ${ano} foi transmitida (recibo ${atual.ecfRecibo}) — o regime não muda depois disso (IN RFB 2.004/2021 art. 7º §2º).`,
        );
      }
      if (atual) assertFormaNaoTravada(atual, data, ano);
      assertBaixaCoerente({ ...data, baixaCnpjEm: data.baixaCnpjEm === undefined ? (atual?.baixaCnpjEm ?? null) : data.baixaCnpjEm });
      await this.assertTrocaDeFormaSemLalur(scope, ano, atual, data, tx);
      await this.assertRefs(scope, data, tx);
      // Sem perfil vivo, a linha apagada é reaproveitada: a política antiga não volta junto.
      const politicaPadrao = {
        complianceAutoConfirmFamilies: data.complianceAutoConfirmFamilies ?? [],
        complianceCutoffBusinessDay: data.complianceCutoffBusinessDay ?? 5,
        assessmentUnitId: data.assessmentUnitId ?? null,
        complianceTrackingSince: data.complianceTrackingSince ?? null,
        baixaCnpjEm: data.baixaCnpjEm ?? null,
      };
      const gravar = atual ? data : { ...data, ...politicaPadrao };
      const row = await this.repo.upsert(scope, ano, { ...gravar, ...(await this.confirmaDesde(scope, ano, gravar, atual, tx)) }, tx);
      await this.auditUpdated(tx, scope, row);
      const esperado = regimeUnidadeEsperado(data.regime as RegimeEmpresa);
      const unidadesDivergentes =
        ano === anoCorrente(scope)
          ? (await this.fiscalProfileRepo.findManyByOwner(scope.ownerUserId, tx)).filter((u) => u.regimeTributario !== esperado).map((u) => u.unitId)
          : [];
      return { ...toView(row), unidadesDivergentes };
    });
  }

  /**
   * X7 Fase B PR-4 (BRIEF B item 2, F-TB-6 a): trocar `TRIMESTRAL ↔ ANUAL` com o e-Lalur do ano preenchido nos períodos
   * da forma antiga ⇒ 400, listando período, livro e quantidade — a linha ficaria órfã e a ECF a recusaria (item 21).
   * A forma comparada é a do e-Lalur: `ANUAL` só com a forma efetiva `ANUAL`; qualquer outro caso, inclusive sem perfil,
   * é `TRIMESTRAL` (D-2026-10-05-X7-FASE-B-PR2-LACUNAS §1). Olha todas as unidades do dono (lacuna 2 do PR-4). Roda
   * dentro da tx de quem troca: o upsert, a cópia de outro ano e a exclusão (perfil ausente = TRIMESTRAL) — os dois
   * últimos pelo achado do review independente (decisão do dono, 05/10). Depois da trava, o item 1 já recusou a troca.
   */
  private async assertTrocaDeFormaSemLalur(
    scope: AccountingScope,
    ano: number,
    atual: Pick<CompanyFiscalProfile, 'regime' | 'formaApuracaoIrpjCsll'> | null,
    novo: Pick<CompanyFiscalProfileData, 'regime' | 'formaApuracaoIrpjCsll'> | null,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const formaLalur = (p: { regime: string; formaApuracaoIrpjCsll: string | null } | null) =>
      p && formaEfetiva(p.regime, p.formaApuracaoIrpjCsll) === 'ANUAL' ? 'ANUAL' : 'TRIMESTRAL';
    const antiga = formaLalur(atual);
    if (antiga === formaLalur(novo)) return;
    const periodos = antiga === 'ANUAL' ? ['A00', ...LALUR_MESES] : [...LALUR_QUARTERS];
    const achados = await this.lalurRepo.countByOwnerYearPeriods(scope.ownerUserId, ano, periodos, tx);
    if (achados.length > 0) {
      const lista = achados.map((a) => `${a.periodo} ${a.livro}: ${a.quantidade}`).join('; ');
      throw new ValidationError(
        `FORMA_COM_LALUR: ${ano} tem e-Lalur na forma ${antiga} (${lista}) — arquive as linhas e os movimentos e reabra os fechamentos antes de trocar a forma (X7 BRIEF B item 2).`,
      );
    }
  }

  /** PR-2 item 16 (F-XP-5 a): o operador informa o recibo da ECF transmitida no PVA; o regime do ano trava. */
  async marcarEcfTransmitida(scope: AccountingScope, ano: number, recibo: string): Promise<CompanyFiscalProfileView> {
    this.assertManage(scope);
    return this.repo.runTransaction(async (tx) => {
      const atual = await this.repo.findByYear(scope, ano, tx);
      if (!atual) throw new NotFoundError(`company_fiscal_profile_missing: sem perfil fiscal da empresa para ${ano}.`);
      // Retificadora = recibo novo; a trava mantém a data da PRIMEIRA transmissão.
      const row = await this.repo.setEcfTransmitida(scope, ano, recibo, atual.regimeTravadoEm ?? new Date(), tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: COMPANY_FISCAL_PROFILE_ECF_TRANSMITTED,
        targetType: 'company_fiscal_profile',
        targetId: row.id,
        payload: { anoCalendario: String(ano), ecfRecibo: recibo, regime: row.regime },
      });
      return toView(row);
    });
  }

  /** PR-2 item 12 — o que a geração SPED lê do perfil do ano (`null` = sem perfil; F-XP-1 c decide o que fazer). */
  async perfilParaGeracao(scope: AccountingScope, ano: number): Promise<PerfilParaPrefill | null> {
    this.assertRead(scope);
    const row = await this.repo.findByYear(scope, ano);
    if (!row) return null;
    const rep = row.representanteLegalSignerId ? await this.signerRepo.findById(scope, row.representanteLegalSignerId) : null;
    return {
      regime: row.regime as RegimeEmpresa,
      grandePorte: row.grandePorte,
      declarante: (row.declarante as Record<string, unknown> | null) ?? null,
      ecdIndNire: row.ecdIndNire,
      ecdNire: row.ecdNire,
      ecdNumOrd: row.ecdNumOrd,
      ecdNatLivr: row.ecdNatLivr,
      ecfIndAliqCsll: row.ecfIndAliqCsll,
      ecfIndRecReceita: row.ecfIndRecReceita,
      contadorContactId: row.contadorContactId,
      representante: rep ? { nome: rep.nome, cpf: rep.cpf, qualifEcd: rep.qualifEcd, qualifEcf: rep.qualifEcf, email: rep.email, fone: rep.fone } : null,
    };
  }

  /**
   * PR-2 item 14 (F-OBP-5 c; F-XP-6 a) — aviso, nunca bloqueio: ativo total (BP) e receita bruta (DRE) do escopo no fim
   * do exercício N-1, pelo mapeamento de demonstrativos já existente (`AccountingReportService`, reuso). Relatório
   * INVALID (mapeamento ausente/incompleto) ⇒ sem aviso. Limites declarados: o "conjunto sob controle comum" da lei não
   * é visível ao sistema, e o número é o da unidade do escopo, não a soma das filiais.
   */
  async avisoGrandePorte(scope: AccountingScope, ano: number): Promise<string | null> {
    const fimAnterior = new Date(Date.UTC(ano - 1, 11, 31, 23, 59, 59, 999));
    const [bp, dre] = await Promise.all([this.reportService.balanceSheet(scope, fimAnterior), this.reportService.incomeStatement(scope, fimAnterior)]);
    if (bp.reportStatus === 'INVALID' || dre.reportStatus === 'INVALID') return null;
    const ativo = Math.abs(Number(bp.assets.totalCents));
    const receita = Math.abs(Number(dre.grossRevenue.totalCents));
    if (ativo <= GRANDE_PORTE_ATIVO_CENTS && receita <= GRANDE_PORTE_RECEITA_CENTS) return null;
    const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return (
      `grande porte provável em ${ano - 1}: ativo total ${brl(ativo)}, receita bruta ${brl(receita)} ` +
      `(limites R$ 240 mi / R$ 300 mi, Lei 11.638/2007 art. 3º p.ú.) — o perfil de ${ano} não marca grande porte; confira o IND_GRANDE_PORTE.`
    );
  }

  async remove(scope: AccountingScope, ano: number): Promise<void> {
    this.assertManage(scope);
    await this.repo.runTransaction(async (tx) => {
      // Lacuna de spec L2 (registrada no relatório do PR-2): apagar um perfil TRAVADO e recriá-lo com outro regime
      // contornaria o item 16 — recusado pelo mesmo fundamento (IN RFB 2.004/2021 art. 7º §2º).
      const atual = await this.repo.findByYear(scope, ano, tx);
      if (atual?.regimeTravadoEm) {
        throw new ConflictError(`REGIME_TRAVADO: o perfil de ${ano} tem ECF transmitida e não pode ser excluído.`);
      }
      // X7 item 1 (D2, F-X7-5 a): apagar o perfil travado trocaria forma/regime/obrigatoriedade pela porta dos fundos.
      if (atual?.formaApuracaoTravadaEm) {
        throw new ValidationError(`FORMA_TRAVADA: o perfil de ${ano} tem apuração de IRPJ/CSLL confirmada e não pode ser excluído (ADR-INCR-TAX-ASSESSMENT D2).`);
      }
      // X7 Fase B PR-4 (item 2 + achado do review, decisão do dono 05/10): sem perfil o e-Lalur volta a TRIMESTRAL.
      await this.assertTrocaDeFormaSemLalur(scope, ano, atual, null, tx);
      const n = await this.repo.softDelete(scope, ano, tx);
      if (n === 0) throw new NotFoundError(`company_fiscal_profile_missing: sem perfil fiscal da empresa para ${ano}.`);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: COMPANY_FISCAL_PROFILE_DELETED,
        targetType: 'company_fiscal_profile',
        targetId: `${scope.ownerUserId}:${ano}`,
        payload: { anoCalendario: String(ano) },
      });
    });
  }

  /**
   * F-XP-2/3 → (a): copia o perfil de `anoAnterior` para `ano`. NÃO copia o nº de ordem do livro (muda todo ano,
   * BRIEF F-XP-3) nem o recibo/trava da ECF (estado do ano de origem, F-XP-5). Origem ausente → 404; destino já
   * existente → 409 (a cópia nunca sobrescreve — para editar use o PUT).
   */
  async copyFrom(scope: AccountingScope, ano: number, anoAnterior: number): Promise<CompanyFiscalProfileView> {
    this.assertManage(scope);
    // Onda 3.2 (#1363): a fotografia dos marcos é lida ANTES da tx (leitura de dado legal, fora do SQLite em escrita); só vira erro se o perfil copiado usar o caixa.
    const marcos = await this.legalParams.fotografia(['MARCO_LEGAL']);
    return this.repo.runTransaction(async (tx) => {
      const origem = await this.repo.findByYear(scope, anoAnterior, tx);
      if (!origem) throw new NotFoundError(`company_fiscal_profile_missing: sem perfil fiscal da empresa para ${anoAnterior}.`);
      if (await this.repo.findByYear(scope, ano, tx)) {
        throw new ConflictError(`company_fiscal_profile_exists: já existe perfil fiscal da empresa para ${ano} — edite pelo PUT.`);
      }
      // PRESUMIDO-TETO-78MI item 5 (invariante 7): a receita declarada é do ano de origem — nunca se copia.
      const data: CompanyFiscalProfileData = { ...rowToData(origem), ecdNumOrd: null, receitaTotalAnoAnteriorCents: null, complianceTrackingSince: null };
      // Unidade apagada depois do ano de origem = não escolhida: a cópia não a leva (o PUT continua recusando).
      if (data.assessmentUnitId && (await this.ciclo.units.findUnitRowState(scope.ownerUserId, data.assessmentUnitId)) !== 'live') data.assessmentUnitId = null;
      if (data.simplesRegimeApuracao === 'CAIXA') assertCaixaAntesDoFim(ano, data, dataDoMarco(marcos, 'FIM_REGIME_CAIXA_SIMPLES', `${ano}-01-01`));
      // X7 Fase B PR-4 (item 2 + achado do review, decisão do dono 05/10): o ano sem perfil é TRIMESTRAL no e-Lalur.
      await this.assertTrocaDeFormaSemLalur(scope, ano, null, data, tx);
      await this.assertRefs(scope, data, tx);
      const row = await this.repo.upsert(scope, ano, { ...data, ...(await this.confirmaDesde(scope, ano, data, null, tx)) }, tx);
      await this.auditUpdated(tx, scope, row, anoAnterior);
      return toView(row);
    });
  }

  async obligations(scope: AccountingScope, ano: number): Promise<CompanyObligationsView> {
    this.assertRead(scope);
    const row = await this.repo.findByYear(scope, ano);
    if (!row) return { ano, perfil: 'AUSENTE', obrigacoes: [], avisos: [] };
    const view = toView(row);
    const contadorVivo = view.contadorContactId ? !!(await this.contactRepo.findById(scope, view.contadorContactId)) : false;
    const representanteVivo = view.representanteLegalSignerId ? !!(await this.signerRepo.findById(scope, view.representanteLegalSignerId)) : false;

    const obrigacoes = (await this.resolverObrigacoesEm(scope, ano, { regime: view.regime, inativa: view.inativa, condicoes: view.condicoes, inicioAtividadeEm: view.inicioAtividadeEm })).map((o) => {
      const cobra = o.status === 'OBRIGATORIA' || o.status === 'CONDICIONAL';
      const faltantes: string[] = [];
      if (o.obrigacao === 'DCTFWEB') {
        // BRIEF X9 item 14: nunca herda condicoes.* nem DECLARANTE_ECF; cobra só o que o arquivo do MIT exige (itens 7–8),
        // e só em REAL/PRESUMIDO — no SIMPLES/MEI o X9 não gera arquivo (D10).
        // L-X9-1 (a, dono 07/10): inativa não tem apuração ⇒ o X9 não gera arquivo, nada a cobrar.
        if (cobra && !view.inativa && (view.regime === 'REAL' || view.regime === 'PRESUMIDO')) {
          if (view.declarante?.cnpj === undefined) faltantes.push('declarante.cnpj');
          if (!contadorVivo) faltantes.push('contadorContactId');
        }
      } else if (cobra && (o.obrigacao === 'ECD' || o.obrigacao === 'ECF')) {
        // X14 PR-3: PGDAS-D, DEFIS e DASN-SIMEI saem da apuração do Simples, não dos campos SPED do perfil — sem faltantes.
        if (o.status === 'CONDICIONAL') {
          for (const [k, v] of Object.entries(view.condicoes)) if (v === null) faltantes.push(`condicoes.${k}`);
        }
        const dec = view.declarante ?? {};
        for (const k of o.obrigacao === 'ECD' ? DECLARANTE_ECD : DECLARANTE_ECF) if (dec[k] === undefined) faltantes.push(`declarante.${k}`);
        if (o.obrigacao === 'ECD') {
          if (view.grandePorte === null) faltantes.push('grandePorte');
          if (!view.ecd) faltantes.push('ecd.indNire', 'ecd.numOrd', 'ecd.natLivr');
          else {
            if (!view.ecd.numOrd) faltantes.push('ecd.numOrd');
            if (!view.ecd.natLivr) faltantes.push('ecd.natLivr');
            if (view.ecd.indNire === '1' && !view.ecd.nire) faltantes.push('ecd.nire');
          }
          // J930: exatamente 1 responsável legal + ao menos 1 contador (SpedEcdDto superRefine, REGRA_OBRIGATORIO_ASSIN_CONTADOR)
          if (!representanteVivo) faltantes.push('representanteLegalSignerId');
          if (!contadorVivo) faltantes.push('contadorContactId');
        } else {
          if (!view.ecf?.indAliqCsll) faltantes.push('ecf.indAliqCsll');
          if (!view.ecf?.indRecReceita) faltantes.push('ecf.indRecReceita');
          // 0930: ao menos 1 signatário (SpedEcfDto) — o manual não obriga contador aqui
          if (!representanteVivo && !contadorVivo) faltantes.push('representanteLegalSignerId');
        }
      }
      return { ...o, faltantes };
    });
    const completo = obrigacoes.every((o) => o.faltantes.length === 0);
    return { ano, perfil: completo ? 'COMPLETO' : 'INCOMPLETO', regime: view.regime, obrigacoes, avisos: await this.avisosDoTeto(scope, ano, view) };
  }

  /**
   * PRESUMIDO-TETO-78MI item 9a (F-PT-1 c): no PRESUMIDO, os avisos do teto (EXCEDIDO / NAO_CONFERIDO, e os de divergência
   * e de meses dos itens 3 e 6) — só aviso, o bloqueio é na confirmação da apuração. Item 10 (F-PT-5 a): REAL com
   * `lucroRealObrigatorio = false` e receita de Y−1 acima do teto ⇒ aviso do código de receita (0220 de obrigada, não 3373).
   * O inverso (`true` com receita dentro) é válido — a obrigação pode vir dos outros incisos do art. 14 — e não avisa.
   * MEI/SIMPLES nunca leem o teto (invariante 8).
   * MONTADOR-UNICO item 7 (F-PBA-5): quem decide se o REAL é obrigatório pela receita é a elegibilidade (`motivosDoTeto`),
   * não uma comparação daqui. Os avisos do PRESUMIDO seguem os do teto: divergência e meses faltantes não são motivo de regime.
   */
  private async avisosDoTeto(scope: AccountingScope, ano: number, view: CompanyFiscalProfileView): Promise<string[]> {
    if (view.regime === 'PRESUMIDO') return (await this.presumidoTeto.avaliar(scope, ano)).avisos;
    if (view.regime === 'REAL' && view.lucroRealObrigatorio === false) {
      const motivos = motivosDoTeto('REAL', { ano, tetoPresumido: await this.presumidoTeto.avaliar(scope, ano) });
      if (motivos.some((m) => m.code === 'OBRIGACAO_REAL_RECEITA_ACIMA_DO_TETO')) {
        return [
          `lucroRealObrigatorio = false, mas a receita total de ${ano - 1} passou do teto do Presumido — a empresa é obrigada ao Lucro Real (Lei 9.718/1998 art. 14 I) e o código de receita do DARF é o 0220, não o 3373.`,
        ];
      }
    }
    return [];
  }

  private async assertRefs(scope: AccountingScope, data: CompanyFiscalProfileData, tx: Prisma.TransactionClient): Promise<void> {
    if (data.contadorContactId && !(await this.contactRepo.findById(scope, data.contadorContactId, tx))) {
      throw new NotFoundError(`Contador '${data.contadorContactId}' não encontrado neste escopo.`);
    }
    if (data.representanteLegalSignerId && !(await this.signerRepo.findById(scope, data.representanteLegalSignerId, tx))) {
      throw new NotFoundError(`Signatário '${data.representanteLegalSignerId}' não encontrado.`);
    }
    // CICLO-FISCAL item 16: família sem tratador ⇒ 400; a unidade escolhida tem de ser da própria PJ.
    const familias = this.ciclo.families();
    const estranhas = ((data.complianceAutoConfirmFamilies ?? []) as string[]).filter((f) => !familias.includes(f));
    if (estranhas.length > 0) {
      throw new ValidationError(`Família fora da confirmação automática: ${estranhas.join(', ')}.`, { complianceAutoConfirmFamilies: estranhas });
    }
    if (data.assessmentUnitId) {
      const unidade = await this.ciclo.units.findUnitRowState(scope.ownerUserId, data.assessmentUnitId);
      if (unidade === null) throw new UnitNotFoundError();
      if (unidade === 'deleted') throw new UnitDeletedError();
    }
    // IRRF-DISTRIBUICAO item 8 (F-IRD-15): toda conta do mapa é do escopo (senão 404) e de natureza Equity (senão 400).
    if (data.jcpBaseContas !== Prisma.DbNull) {
      const mapa = data.jcpBaseContas as JcpBaseContas;
      for (const grupo of JCP_BASE_GRUPOS) {
        for (const id of mapa[grupo]) {
          const conta = await this.accountRepo.findById(scope, id, tx);
          if (!conta || conta.deletedAt) throw new NotFoundError(`Conta '${id}' do mapa do PL (${grupo}) não encontrada neste escopo.`);
          if (conta.nature !== 'Equity') {
            throw new ValidationError(`Conta '${conta.code}' do mapa do PL (${grupo}) tem natureza ${conta.nature}; esperado Equity (IN 1.700 art. 75 I–V).`);
          }
        }
      }
    }
  }

  /**
   * CICLO-FISCAL item 17 (dono, 23/12/2026: "só dali em diante"): o dia em que cada família foi ligada. Quem entra conta de
   * hoje; quem já estava mantém o seu; quem sai o perde. Perfil que nasce herda o do ano anterior: a virada não religa nada.
   */
  private async confirmaDesde(
    scope: AccountingScope,
    ano: number,
    data: CompanyFiscalProfileData,
    atual: CompanyFiscalProfile | null,
    tx: Prisma.TransactionClient,
  ): Promise<Pick<CompanyFiscalProfileData, 'complianceAutoConfirmSince'>> {
    const familias = data.complianceAutoConfirmFamilies as string[] | undefined;
    if (!familias) return {};
    const antes = atual ?? (await this.repo.findByYear(scope, ano - 1, tx));
    const ligadas = (antes?.complianceAutoConfirmFamilies as string[] | null | undefined) ?? [];
    const desde = (antes?.complianceAutoConfirmSince as Record<string, string> | null | undefined) ?? {};
    const hoje = scopeToday(scope);
    return { complianceAutoConfirmSince: Object.fromEntries(familias.map((f) => [f, (ligadas.includes(f) && desde[f]) || hoje])) };
  }

  private async auditUpdated(tx: Prisma.TransactionClient, scope: AccountingScope, row: CompanyFiscalProfile, copiadoDe?: number): Promise<void> {
    const b = (v: boolean | null) => (v === null ? '' : String(v));
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType: COMPANY_FISCAL_PROFILE_UPDATED,
      targetType: 'company_fiscal_profile',
      targetId: row.id,
      payload: {
        anoCalendario: String(row.anoCalendario),
        regime: row.regime,
        grandePorte: b(row.grandePorte),
        inativa: String(row.inativa),
        aporteInvestidorAnjo: b(row.aporteInvestidorAnjo),
        livroCaixaSemEscrituracao: b(row.livroCaixaSemEscrituracao),
        distribuicaoAcimaBase: b(row.distribuicaoAcimaBase),
        ecdIndNire: row.ecdIndNire ?? '',
        ecfIndAliqCsll: row.ecfIndAliqCsll ?? '',
        ecfIndRecReceita: row.ecfIndRecReceita ?? '',
        contadorContactId: row.contadorContactId ?? '',
        representanteLegalSignerId: row.representanteLegalSignerId ?? '',
        // X7 itens 1 e 2b — a referência da liminar (texto livre) e as datas de atividade ficam FORA do evento
        formaApuracaoIrpjCsll: row.formaApuracaoIrpjCsll ?? '',
        formaApuracaoTravadaEm: row.formaApuracaoTravadaEm ? row.formaApuracaoTravadaEm.toISOString() : '',
        lucroRealObrigatorio: b(row.lucroRealObrigatorio),
        lc224AcrescimoSuspenso: String(row.lc224AcrescimoSuspenso),
        prestadoraExclusivaServicos: String(row.prestadoraExclusivaServicos), // X7 Fase B item 3b
        declaraNaoProfissaoRegulamentada: String(row.declaraNaoProfissaoRegulamentada), // PRESUMIDO-16 (F-P16-1 a)
        ibsCbsOpcaoS1: row.ibsCbsOpcaoS1 ?? '', // X14 PR-2 item 14 (enum)
        ibsCbsOpcaoS2: row.ibsCbsOpcaoS2 ?? '',
        meiContribuinteIcms: b(row.meiContribuinteIcms), // X14 PR-4 item 25
        meiContribuinteIss: b(row.meiContribuinteIss),
        meiTransportadorCargas: b(row.meiTransportadorCargas),
        meiOcupacoes: ((row.meiOcupacoes as string[] | null) ?? []).join(','), // SIMPLES-PISO-ANEXO-XI item 12: chaves A-0001…
        simplesRegimeApuracao: row.simplesRegimeApuracao, // X14 F-PR4-12 (b) (enum)
        simplesExclusaoEfeitosEm: row.simplesExclusaoEfeitosEm ?? '', // X14-CAIXA item 7 (date-only)
        jcpBaseContas: row.jcpBaseContas === null ? '' : JSON.stringify(row.jcpBaseContas), // IRRF-DISTRIBUICAO item 8: só ids de conta
        receitaTotalAnoAnteriorCents: row.receitaTotalAnoAnteriorCents === null ? '' : row.receitaTotalAnoAnteriorCents.toString(), // PRESUMIDO-TETO item 5
        reinfClassTrib: row.reinfClassTrib ?? '', // EFD-REINF PR-1 item 4 (enum 01–03)
        sociedadeEmpresaria: String(row.sociedadeEmpresaria), // EFICIENCIA-FISCAL PR-5 item 25: boolean, data e id
        alvaraSanitarioValidoAte: row.alvaraSanitarioValidoAte ?? '',
        alvaraSourceDocumentId: row.alvaraSourceDocumentId ?? '',
        declaraLocacaoImovelProprio: b(row.declaraLocacaoImovelProprio), // item 30
        declaraCessaoMaoDeObraMedica: b(row.declaraCessaoMaoDeObraMedica),
        // CICLO-FISCAL item 16: códigos de família, número e id
        complianceAutoConfirmFamilies: ((row.complianceAutoConfirmFamilies as string[] | null) ?? []).join(','),
        complianceAutoConfirmSince: Object.entries((row.complianceAutoConfirmSince as Record<string, string> | null) ?? {}).map(([f, d]) => `${f}:${d}`).join(','),
        complianceCutoffBusinessDay: String(row.complianceCutoffBusinessDay),
        assessmentUnitId: row.assessmentUnitId ?? '',
        complianceTrackingSince: row.complianceTrackingSince ?? '',
        baixaCnpjEm: row.baixaCnpjEm ?? '',
        ...(copiadoDe === undefined ? {} : { copiadoDe: String(copiadoDe) }),
      },
    });
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o perfil fiscal da empresa.');
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal da empresa.');
  }
}

/**
 * X14 PR-2 item 14 (F-SN-11 → a) — IBS e CBS entram no DAS da competência? Antes de 2027 não existem; a partir daí,
 * sim, salvo opção REGULAR no semestre (LC 123 art. 13 §§ 9º–10, red. LC 214). Lido pela apuração (PR-3).
 */
export function ibsCbsNoDas(perfil: { ibsCbsOpcaoS1: string | null; ibsCbsOpcaoS2: string | null } | null, competencia: string, marcos: readonly LinhaLegal[]): boolean {
  // marco INICIO_OPCAO_IBS_CBS_DAS (LC 214 art. 517 + 544 III); sem linha ⇒ PARAMETRO_LEGAL_AUSENTE, nunca um default em código
  if (competencia < inicioOpcaoIbsCbsDasCompetencia(marcos, `${competencia}-01`)) return false;
  const opcao = Number(competencia.slice(5, 7)) <= 6 ? perfil?.ibsCbsOpcaoS1 : perfil?.ibsCbsOpcaoS2;
  return opcao !== 'REGULAR';
}

/** Mora na borda (`periodosEsperados`, BE-INCR-CICLO-FISCAL PR-0); reexportada para quem já a lê daqui. */
export { formaEfetiva };

/**
 * X7 item 1 (D2, F-X7-5 a): com `formaApuracaoTravadaEm` preenchido, o PUT não troca forma, regime nem
 * obrigatoriedade do Real — as apurações confirmadas copiam o regime (item 12). A chave da liminar (item 2b) e as
 * demais colunas seguem editáveis. Fase B item 3b (F-TB-5 b): `prestadoraExclusivaServicos` também trava — os meses
 * confirmados copiam a premissa do 16%, mesma razão do `regime`. Fase B PR-3 (achado 1 do review independente; decisão
 * do dono 05/10): as datas de atividade também travam — mudá-las cria ou some com períodos em atividade depois de
 * confirmações (ex.: antecipar o início e confirmar o A10 com A11, A12 e o A00 já confirmados, sem o A00 contá-lo).
 */
function assertFormaNaoTravada(atual: CompanyFiscalProfile, data: CompanyFiscalProfileData, ano: number): void {
  if (!atual.formaApuracaoTravadaEm) return;
  const trocou: string[] = [];
  if (atual.regime !== data.regime) trocou.push('regime');
  if (formaEfetiva(atual.regime, atual.formaApuracaoIrpjCsll) !== formaEfetiva(data.regime, data.formaApuracaoIrpjCsll)) trocou.push('formaApuracaoIrpjCsll');
  if (atual.lucroRealObrigatorio !== data.lucroRealObrigatorio) trocou.push('lucroRealObrigatorio');
  if (atual.prestadoraExclusivaServicos !== data.prestadoraExclusivaServicos) trocou.push('prestadoraExclusivaServicos');
  // PRESUMIDO-16 (F-P16-1 a): a confirmação é condição do 16% já confirmado — trava junto com a flag (review independente).
  if (atual.declaraNaoProfissaoRegulamentada !== data.declaraNaoProfissaoRegulamentada) trocou.push('declaraNaoProfissaoRegulamentada');
  if (atual.inicioAtividadeEm !== data.inicioAtividadeEm) trocou.push('inicioAtividadeEm');
  if (atual.encerramentoAtividadeEm !== data.encerramentoAtividadeEm) trocou.push('encerramentoAtividadeEm');
  if (trocou.length > 0) {
    throw new ValidationError(
      `FORMA_TRAVADA: ${ano} tem apuração de IRPJ/CSLL confirmada desde ${atual.formaApuracaoTravadaEm.toISOString().slice(0, 10)} — ${trocou.join(', ')} não muda(m) no ano (ADR-INCR-TAX-ASSESSMENT D2; IN RFB 1.700/2017 art. 54).`,
    );
  }
}

/** CICLO-FISCAL (dono, 24/12/2026): a baixa vale no Simples e no MEI, e vem no dia em que a atividade parou ou depois. */
function assertBaixaCoerente(p: { regime: string; encerramentoAtividadeEm: string | null; baixaCnpjEm: string | null }): void {
  if (p.baixaCnpjEm === null) return;
  const { baixaCnpjEm, encerramentoAtividadeEm } = p;
  if (!ehDoSimples(p.regime)) {
    throw new ValidationError('A data da baixa do CNPJ só é usada no Simples e no MEI. No Lucro Presumido e no Real, informe o encerramento da atividade e deixe a baixa vazia.', { baixaCnpjEm });
  }
  if (encerramentoAtividadeEm === null || encerramentoAtividadeEm > baixaCnpjEm) {
    throw new ValidationError('Com a baixa do CNPJ, informe também o dia em que a atividade parou, igual à baixa ou anterior a ela.', { baixaCnpjEm, encerramentoAtividadeEm });
  }
}

/**
 * X14-CAIXA item 2 — o regime de caixa acaba no marco `FIM_REGIME_CAIXA_SIMPLES` (01/01/2027): a Res. CGSN 190/2026 dá ao art. 16
 * caput da Res. CGSN 140 a redação "receita bruta total mensal auferida" (art. 1º) e revoga o art. 16 § 1º e os arts. 19 e 20
 * (art. 8º IX e XII), com efeitos pelo art. 9º II (red. Res. CGSN 196/2026). O marco vem da tabela (Onda 3.2, #1363).
 */
function assertCaixaAntesDoFim(ano: number, data: CompanyFiscalProfileData, fimCaixa: string): void {
  if (anoComecaNoOuDepoisDoMarco(ano, fimCaixa) && data.simplesRegimeApuracao === 'CAIXA') {
    throw new ValidationError(
      `O regime de caixa do Simples Nacional não existe a partir de ${rotuloDoMarco(fimCaixa)} (perfil de ${ano}): a Res. CGSN 190/2026 dá ao art. 16 da Res. CGSN 140 a redação "receita bruta total mensal auferida" (art. 1º) e revoga o art. 16 § 1º e os arts. 19 e 20 (art. 8º IX e XII), com efeitos pelo art. 9º II (red. Res. CGSN 196/2026).`,
    );
  }
}

function toData(input: UpsertCompanyFiscalProfileInput): CompanyFiscalProfileData {
  return {
    regime: input.regime,
    grandePorte: input.grandePorte,
    inativa: input.inativa,
    aporteInvestidorAnjo: input.condicoes.aporteInvestidorAnjo,
    livroCaixaSemEscrituracao: input.condicoes.livroCaixaSemEscrituracao,
    distribuicaoAcimaBase: input.condicoes.distribuicaoAcimaBase,
    declarante: input.declarante ? (input.declarante as Prisma.InputJsonValue) : Prisma.DbNull,
    ecdIndNire: input.ecd?.indNire ?? null,
    ecdNire: input.ecd?.nire ?? null,
    ecdNumOrd: input.ecd?.numOrd ?? null,
    ecdNatLivr: input.ecd?.natLivr ?? null,
    ecfIndAliqCsll: input.ecf?.indAliqCsll ?? null,
    ecfIndRecReceita: input.ecf?.indRecReceita ?? null,
    contadorContactId: input.contadorContactId ?? null,
    representanteLegalSignerId: input.representanteLegalSignerId ?? null,
    formaApuracaoIrpjCsll: input.formaApuracaoIrpjCsll,
    lucroRealObrigatorio: input.lucroRealObrigatorio,
    inicioAtividadeEm: input.inicioAtividadeEm,
    encerramentoAtividadeEm: input.encerramentoAtividadeEm,
    lc224AcrescimoSuspenso: input.lc224AcrescimoSuspenso,
    lc224LiminarReferencia: input.lc224LiminarReferencia,
    prestadoraExclusivaServicos: input.prestadoraExclusivaServicos,
    declaraNaoProfissaoRegulamentada: input.declaraNaoProfissaoRegulamentada,
    ibsCbsOpcaoS1: input.ibsCbsOpcaoS1,
    ibsCbsOpcaoS2: input.ibsCbsOpcaoS2,
    meiContribuinteIcms: input.meiContribuinteIcms,
    meiContribuinteIss: input.meiContribuinteIss,
    meiTransportadorCargas: input.meiTransportadorCargas,
    meiOcupacoes: input.meiOcupacoes ?? Prisma.DbNull,
    simplesRegimeApuracao: input.simplesRegimeApuracao,
    simplesExclusaoEfeitosEm: input.simplesExclusaoEfeitosEm,
    simplesCaixaPrazoCartaoDebitoDias: input.simplesCaixaPrazoCartaoDebitoDias,
    simplesCaixaPrazoCartaoCreditoDias: input.simplesCaixaPrazoCartaoCreditoDias,
    jcpBaseContas: input.jcpBaseContas ?? Prisma.DbNull,
    receitaTotalAnoAnteriorCents: input.receitaTotalAnoAnteriorCents === null ? null : BigInt(input.receitaTotalAnoAnteriorCents),
    reinfClassTrib: input.reinfClassTrib,
    sociedadeEmpresaria: input.sociedadeEmpresaria,
    alvaraSanitarioValidoAte: input.alvaraSanitarioValidoAte,
    alvaraSourceDocumentId: input.alvaraSourceDocumentId,
    declaraLocacaoImovelProprio: input.declaraLocacaoImovelProprio,
    declaraCessaoMaoDeObraMedica: input.declaraCessaoMaoDeObraMedica,
    complianceAutoConfirmFamilies: input.complianceAutoConfirmFamilies && [...new Set(input.complianceAutoConfirmFamilies)],
    complianceCutoffBusinessDay: input.complianceCutoffBusinessDay,
    assessmentUnitId: input.assessmentUnitId,
    complianceTrackingSince: input.complianceTrackingSince,
    baixaCnpjEm: input.baixaCnpjEm,
  };
}

function rowToData(row: CompanyFiscalProfile): CompanyFiscalProfileData {
  return {
    regime: row.regime,
    grandePorte: row.grandePorte,
    inativa: row.inativa,
    aporteInvestidorAnjo: row.aporteInvestidorAnjo,
    livroCaixaSemEscrituracao: row.livroCaixaSemEscrituracao,
    distribuicaoAcimaBase: row.distribuicaoAcimaBase,
    declarante: row.declarante === null ? Prisma.DbNull : (row.declarante as Prisma.InputJsonValue),
    ecdIndNire: row.ecdIndNire,
    ecdNire: row.ecdNire,
    ecdNumOrd: row.ecdNumOrd,
    ecdNatLivr: row.ecdNatLivr,
    ecfIndAliqCsll: row.ecfIndAliqCsll,
    ecfIndRecReceita: row.ecfIndRecReceita,
    contadorContactId: row.contadorContactId,
    representanteLegalSignerId: row.representanteLegalSignerId,
    formaApuracaoIrpjCsll: row.formaApuracaoIrpjCsll,
    lucroRealObrigatorio: row.lucroRealObrigatorio,
    inicioAtividadeEm: row.inicioAtividadeEm,
    encerramentoAtividadeEm: row.encerramentoAtividadeEm,
    baixaCnpjEm: row.baixaCnpjEm,
    lc224AcrescimoSuspenso: row.lc224AcrescimoSuspenso,
    lc224LiminarReferencia: row.lc224LiminarReferencia,
    prestadoraExclusivaServicos: row.prestadoraExclusivaServicos,
    declaraNaoProfissaoRegulamentada: row.declaraNaoProfissaoRegulamentada,
    ibsCbsOpcaoS1: row.ibsCbsOpcaoS1,
    ibsCbsOpcaoS2: row.ibsCbsOpcaoS2,
    meiContribuinteIcms: row.meiContribuinteIcms,
    meiContribuinteIss: row.meiContribuinteIss,
    meiTransportadorCargas: row.meiTransportadorCargas,
    meiOcupacoes: row.meiOcupacoes === null ? Prisma.DbNull : (row.meiOcupacoes as Prisma.InputJsonValue),
    simplesRegimeApuracao: row.simplesRegimeApuracao,
    simplesExclusaoEfeitosEm: row.simplesExclusaoEfeitosEm,
    simplesCaixaPrazoCartaoDebitoDias: row.simplesCaixaPrazoCartaoDebitoDias,
    simplesCaixaPrazoCartaoCreditoDias: row.simplesCaixaPrazoCartaoCreditoDias,
    jcpBaseContas: row.jcpBaseContas === null ? Prisma.DbNull : (row.jcpBaseContas as Prisma.InputJsonValue),
    receitaTotalAnoAnteriorCents: row.receitaTotalAnoAnteriorCents,
    reinfClassTrib: row.reinfClassTrib,
    sociedadeEmpresaria: row.sociedadeEmpresaria,
    alvaraSanitarioValidoAte: row.alvaraSanitarioValidoAte,
    alvaraSourceDocumentId: row.alvaraSourceDocumentId,
    declaraLocacaoImovelProprio: row.declaraLocacaoImovelProprio,
    declaraCessaoMaoDeObraMedica: row.declaraCessaoMaoDeObraMedica,
    complianceAutoConfirmFamilies: (row.complianceAutoConfirmFamilies as Prisma.InputJsonValue | null) ?? [],
    complianceCutoffBusinessDay: row.complianceCutoffBusinessDay,
    assessmentUnitId: row.assessmentUnitId,
  };
}

function toView(row: CompanyFiscalProfile): CompanyFiscalProfileView {
  return {
    ano: row.anoCalendario,
    regime: row.regime as RegimeEmpresa,
    grandePorte: row.grandePorte,
    inativa: row.inativa,
    condicoes: {
      aporteInvestidorAnjo: row.aporteInvestidorAnjo,
      livroCaixaSemEscrituracao: row.livroCaixaSemEscrituracao,
      distribuicaoAcimaBase: row.distribuicaoAcimaBase,
    },
    declarante: (row.declarante as CompanyDeclarante | null) ?? null,
    ecd: row.ecdIndNire ? { indNire: row.ecdIndNire, nire: row.ecdNire, numOrd: row.ecdNumOrd, natLivr: row.ecdNatLivr } : null,
    ecf: row.ecfIndAliqCsll || row.ecfIndRecReceita ? { indAliqCsll: row.ecfIndAliqCsll, indRecReceita: row.ecfIndRecReceita } : null,
    contadorContactId: row.contadorContactId,
    representanteLegalSignerId: row.representanteLegalSignerId,
    ecfRecibo: row.ecfRecibo,
    regimeTravadoEm: row.regimeTravadoEm ? row.regimeTravadoEm.toISOString() : null,
    formaApuracaoIrpjCsll: row.formaApuracaoIrpjCsll,
    formaApuracaoTravadaEm: row.formaApuracaoTravadaEm ? row.formaApuracaoTravadaEm.toISOString() : null,
    lucroRealObrigatorio: row.lucroRealObrigatorio,
    inicioAtividadeEm: row.inicioAtividadeEm,
    encerramentoAtividadeEm: row.encerramentoAtividadeEm,
    lc224AcrescimoSuspenso: row.lc224AcrescimoSuspenso,
    lc224LiminarReferencia: row.lc224LiminarReferencia,
    prestadoraExclusivaServicos: row.prestadoraExclusivaServicos,
    declaraNaoProfissaoRegulamentada: row.declaraNaoProfissaoRegulamentada,
    ibsCbsOpcaoS1: row.ibsCbsOpcaoS1 as IbsCbsOpcao | null,
    ibsCbsOpcaoS2: row.ibsCbsOpcaoS2 as IbsCbsOpcao | null,
    meiContribuinteIcms: row.meiContribuinteIcms,
    meiContribuinteIss: row.meiContribuinteIss,
    meiTransportadorCargas: row.meiTransportadorCargas,
    meiOcupacoes: (row.meiOcupacoes as string[] | null) ?? null,
    simplesRegimeApuracao: row.simplesRegimeApuracao as SimplesRegimeApuracao,
    simplesExclusaoEfeitosEm: row.simplesExclusaoEfeitosEm,
    simplesCaixaPrazoCartaoDebitoDias: row.simplesCaixaPrazoCartaoDebitoDias,
    simplesCaixaPrazoCartaoCreditoDias: row.simplesCaixaPrazoCartaoCreditoDias,
    jcpBaseContas: (row.jcpBaseContas as JcpBaseContas | null) ?? null,
    receitaTotalAnoAnteriorCents: row.receitaTotalAnoAnteriorCents === null ? null : row.receitaTotalAnoAnteriorCents.toString(),
    reinfClassTrib: row.reinfClassTrib,
    sociedadeEmpresaria: row.sociedadeEmpresaria,
    alvaraSanitarioValidoAte: row.alvaraSanitarioValidoAte,
    alvaraSourceDocumentId: row.alvaraSourceDocumentId,
    declaraLocacaoImovelProprio: row.declaraLocacaoImovelProprio,
    declaraCessaoMaoDeObraMedica: row.declaraCessaoMaoDeObraMedica,
    complianceAutoConfirmFamilies: (row.complianceAutoConfirmFamilies as string[] | null) ?? [],
    complianceAutoConfirmSince: (row.complianceAutoConfirmSince as Record<string, string> | null) ?? {},
    complianceCutoffBusinessDay: row.complianceCutoffBusinessDay,
    assessmentUnitId: row.assessmentUnitId,
    complianceTrackingSince: row.complianceTrackingSince,
    baixaCnpjEm: row.baixaCnpjEm,
    updatedAt: row.updatedAt.toISOString(),
  };
}
