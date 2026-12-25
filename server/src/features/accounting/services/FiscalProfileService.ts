import { ESTOQUES_CODE, PERFIL_FISCAL_PLANO_PADRAO, isContaDoPlanoPadrao } from '../fixtures/ChartOfAccountsFixture';
import { ForbiddenError, PolicyApprovalRequiredError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import { avisoRegimeHerdado, conferirRegimeHerdado, regimeUnidadeEsperado } from '../models/regimeEmpresa';
import type { RegimeEmpresa, RegimeHerdado } from '../models/regimeEmpresa';
import { scopeToday } from '../../platform/public/dates';
import { issAliquotaMaxBp } from '../models/issLimite';
import { isLc116Codigo, listaLc116De } from '../models/lc116ListaNacional';
import { exigirIssNaoExtinto } from '../models/issTransicao';
import { avisosIbsCbsNfseSimples } from '../models/nfseIbsCbsSimples';
import { hojeDateOnly } from '../../legalParameters/models/hoje';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import type { AuditService } from '../../platform/public/audit';
import type { IAccountantAssignmentRepository } from '../repositories/IAccountantAssignmentRepository';
import type { IAccountingPolicyVersionRepository } from '../repositories/IAccountingPolicyVersionRepository';
import { applyDirectInTx, assertNoActiveAccountant } from './policyVersionApply';
import { CONTAS_DO_TIEOUT } from './ReceitaFiscalService';
import { STATEMENT_MAPPING_RULES } from './StatementMappingFixture';
import { FiscalProfilePolicyPayloadSchema, type UpsertFiscalProfileInput, type FiscalProfilePolicyPayload } from '../dtos/FiscalProfileDto';
import type { CostRegime } from '../../../lib/nfeCost';
import type { FiscalProfile, Prisma } from 'generated/prisma';

export const FISCAL_PROFILE_UPDATED = 'fiscal_profile.updated';

/** Grupo das deduções da receita bruta na DRE (tributos sobre a receita): é onde ficam as contas do DAS e do ISS. */
const [GRUPO_DEDUCOES_DA_RECEITA] = STATEMENT_MAPPING_RULES.flatMap((r) => (r.id === 'dre.deductions_taxes' ? [r.match.codePrefix] : []));

/** Contas-padrão do perfil que o kit de setor pode preencher (BE-INCR-KIT-SETOR §3.1, `roleDefaults.fiscalProfile`). */
export type FiscalProfileAccountField =
  | 'icmsRecuperavelAccountId'
  | 'pisCofinsRecuperavelAccountId'
  | 'insumoExpenseAccountId'
  | 'irpjDespesaAccountId'
  | 'csllDespesaAccountId'
  | 'irpjRecolherAccountId'
  | 'csllRecolherAccountId'
  | 'pisDespesaAccountId'
  | 'cofinsDespesaAccountId'
  | 'pisRecolherAccountId'
  | 'cofinsRecolherAccountId'
  | 'ibsRecolherAccountId'
  | 'cbsRecolherAccountId'
  | 'ibsRecuperarAccountId'
  | 'cbsRecuperarAccountId'
  | 'retencaoIrrfRecolherAccountId'
  | 'retencaoCsrfRecolherAccountId'
  | 'retencaoInssRecolherAccountId'
  | 'retencaoIssRecolherAccountId'
  | 'retencaoIrrfCompensarAccountId'
  | 'retencaoCsllCompensarAccountId'
  | 'retencaoInssCompensarAccountId'
  | 'retencaoConciliarAccountId';

/**
 * BE-INCR-DFE (BRIEF item 7) — campos cujo valor vem de resposta pendente do contador (D1f, itens 5a–5f
 * + IBPT), listados em `pendingExternalValidation` até o operador confirmar por PUT (`d1fConfirmado`).
 */
export const D1F_FIELDS = [
  'issAliquotaBp', // 5a
  'issRetidoTomadorPj', // 5b
  'pacoteFatoGerador', // 5c
  'ibsCbsInformar', // 5d
  'ibsCbsCst', // 5d / 1b
  'ibsCbsClassTrib', // 5d / 1b
  'regApTribSN', // 5e
  'pTotTribSNCent', // 5e
  'emissaoForaDoMes', // 5f
  'pTotTribFedCent', // Lei 12.741 / IBPT (linha nova do pedido)
  'pTotTribEstCent',
  'pTotTribMunCent',
  // BE-INCR-DFE-EVENTOS (nó X11, item 2; F-EVT-1 a) — "mesmo padrão dos campos D1f": prazo do município (PV-1), nunca
  // bloqueia emissão.
  'cancelPrazoDias',
  'substPrazoDias',
] as const;

export interface FiscalProfileEmissaoStatus {
  /** true quando a EMISSÃO de NFS-e tem tudo que o perfil da unidade precisa (BRIEF item 14 iii). */
  completo: boolean;
  faltantes: string[];
  pendingExternalValidation: string[];
  /** O que ainda não impede a emissão, mas vai impedir numa data conhecida. */
  avisos: string[];
  /** Regime vigente da EMPRESA (perfil do ano ou o anterior mais próximo); `null` = nenhum aplicável (indeterminado: pode ser MEI). */
  regimeEmpresa: RegimeEmpresa | null;
  /** Preenchido quando `regimeEmpresa` veio de perfil de ano anterior; `null` com perfil do ano ou sem regime. */
  regimeHerdado: RegimeHerdado | null;
  /** [140] Situação perante o Simples na DPS: 1 não optante · 2 MEI (regime da EMPRESA) · 3 ME/EPP. */
  opSimpNac: 1 | 2 | 3;
}

export interface FiscalProfileView extends CostRegime {
  unitId: string;
  regimeTributario: string;
  icmsRecuperavelAccountId: string | null;
  pisCofinsRecuperavelAccountId: string | null;
  insumoExpenseAccountId: string | null;
  insumoStockAccountId: string | null; // INSUMO-INVENTARIO-PERIODICO item 1
  // X7 Fase A (BRIEF item 3, F-TA-6 a)
  irpjDespesaAccountId: string | null;
  csllDespesaAccountId: string | null;
  irpjRecolherAccountId: string | null;
  csllRecolherAccountId: string | null;
  // X8 (BRIEF item 2, F-PCB-1 b)
  pisDespesaAccountId: string | null;
  cofinsDespesaAccountId: string | null;
  pisRecolherAccountId: string | null;
  cofinsRecolherAccountId: string | null;
  pisCofinsCreditoOutrosAccountId: string | null; // X8 PR-3 (L-5)
  pisCofinsRetidoCompensarAccountId: string | null; // X8 PR-3 (retenções)
  pisCofinsRetencaoConciliarAccountId: string | null; // X8 PR-3 (retenções)
  simplesDasDeducaoAccountId: string | null; // X14 PR-3 item 21
  simplesRecolherAccountId: string | null;
  irpjSaldoNegativoAccountId: string | null;
  csllSaldoNegativoAccountId: string | null;
  // IRRF-DISTRIBUICAO PR-1 (item 7)
  dividendosPagarAccountId: string | null;
  jcpPagarAccountId: string | null;
  irrfRecolherAccountId: string | null;
  jcpDespesaAccountId: string | null;
  // IBS-CBS-2027 PR-2 (item 12)
  ibsRecolherAccountId: string | null;
  cbsRecolherAccountId: string | null;
  // IBS-CBS-2027 PR-3 (item 14)
  ibsRecuperarAccountId: string | null;
  cbsRecuperarAccountId: string | null;
  // RETENCOES-FONTE PR-1 (item 8; F-RET-19 a)
  retencaoIrrfRecolherAccountId: string | null;
  retencaoCsrfRecolherAccountId: string | null;
  retencaoInssRecolherAccountId: string | null;
  retencaoIssRecolherAccountId: string | null;
  retencaoIrrfCompensarAccountId: string | null;
  retencaoCsllCompensarAccountId: string | null;
  retencaoInssCompensarAccountId: string | null;
  retencaoConciliarAccountId: string | null;
  // RETENCOES-FONTE item 25: ISS retido pelo tomador na NFS-e
  issDeducaoAccountId: string | null;
  issRetidoTomadorAccountId: string | null;
  partnerAccountRef: string | null;
  codMun: string | null;
  inscricaoMunicipal: string | null;
  cnae: string | null;
  dpsSerie: number;
  inscricaoEstadual: string | null; // BE-INCR-NFCE item 8
  nfeSerie: number; // BE-INCR-NFCE item 9
  nfceSerie: number;
  // BE-INCR-NFCE PR-3 — emitente da NF-e/NFC-e (C03, C06–C13); texto livre, fora do audit
  razaoSocial: string | null;
  enderLogradouro: string | null;
  enderNumero: string | null;
  enderComplemento: string | null;
  enderBairro: string | null;
  enderMunicipio: string | null;
  enderCep: string | null;
  regEspTrib: number;
  regApTribSN: number | null;
  issAliquotaBp: number | null;
  issRetidoTomadorPj: boolean;
  pacoteFatoGerador: string;
  pacoteCTribNac: string | null;
  pacoteCNBS: string | null;
  ibsCbsInformar: boolean;
  ibsCbsCst: string | null;
  ibsCbsClassTrib: string | null;
  pTotTribFedCent: number | null;
  pTotTribEstCent: number | null;
  pTotTribMunCent: number | null;
  pTotTribSNCent: number | null;
  emissaoForaDoMes: string;
  // BE-INCR-DFE-EVENTOS (nó X11, item 2)
  cancelPrazoDias: number | null;
  substPrazoDias: number | null;
  prazoFonte: string | null;
  // BE-INCR-NFCE (nó X10a, item 27; EMENDA 2026-10-11 §3 E3-1)
  nfeCancelPrazoHoras: number | null;
  nfceCancelPrazoMinutos: number | null;
  d1fConfirmado: boolean;
  emissao: FiscalProfileEmissaoStatus;
  updatedAt: string;
}

/** Regime da empresa usado na emissão e, se não é do ano, de onde veio. */
interface RegimeVigente {
  regime: RegimeEmpresa | null;
  herdado: RegimeHerdado | null;
}
const SEM_REGIME: RegimeVigente = { regime: null, herdado: null };

/**
 * Função pura (BRIEF item 7): o que falta no perfil da UNIDADE para emitir NFS-e. Cada linha cita o leiaute
 * (Anexo I v1.01) / RN que a exige. Perfil de serviço e tomador são checados na emissão (item 14), não aqui.
 */
export function fiscalProfileEmissaoStatus(
  row: Pick<FiscalProfile, 'regimeTributario' | 'codMun' | 'ibsCbsInformar' | 'ibsCbsCst' | 'ibsCbsClassTrib' | 'pTotTribFedCent' | 'pTotTribEstCent' | 'pTotTribMunCent' | 'pTotTribSNCent' | 'd1fConfirmado' | 'regEspTrib' | 'issRetidoTomadorPj' | 'regApTribSN' | 'issAliquotaBp'>,
  regimeEmpresa: RegimeEmpresa | null = null,
  regimeHerdado: RegimeHerdado | null = null,
): FiscalProfileEmissaoStatus {
  const faltantes: string[] = [];
  const isMei = regimeEmpresa === 'MEI';
  const conferir = regimeEmpresa ? conferirRegimeHerdado(regimeEmpresa, regimeHerdado) : '';
  if (!row.codMun) faltantes.push('codMun'); // cLocEmi [112] 1-1
  if (isMei) {
    // F-XP-4 → (b) (dono, chat, 29/10/2026, D-2026-10-29-EMISSAO-SIMPLES-E-FINANCEIRO): a DPS do MEI sai com
    // opSimpNac=2. RNs do Anexo I v1.01 (gov.br/nfse, 09/02/2026) que o perfil não pode contrariar — o campo
    // conflitante vira faltante, nunca é ignorado: E0174 regEspTrib = 0; E0583 sem retenção de ISS; E0162 sem
    // regApTribSN; E0600 sem alíquota; IBS/CBS não é destacado pelo MEI (Res. CGSN 140 art. 106 § 1º V, red. Res. CGSN
    // 190/2026). pTotTribSN é proibido (E0710): o totTrib sai como indTotTrib = 0 (Decreto 8.264/2014 art. 8º — a
    // informação é facultativa para o MEI).
    if (row.regEspTrib !== 0) faltantes.push('regEspTrib — MEI exige regime especial "Nenhum" (0) (E0174)' + conferir);
    if (row.issRetidoTomadorPj) faltantes.push('issRetidoTomadorPj — MEI não tem retenção de ISS (E0583): desmarque no perfil' + conferir);
    if (row.ibsCbsInformar) faltantes.push('ibsCbsInformar — MEI não destaca IBS/CBS (Res. CGSN 140 art. 106 § 1º V)' + conferir);
    if (row.regApTribSN != null) faltantes.push('regApTribSN — MEI não informa o regime de apuração do SN (E0162): limpe no perfil' + conferir);
    if (row.issAliquotaBp != null) faltantes.push('issAliquotaBp — MEI não informa alíquota de ISS (E0600): limpe no perfil' + conferir);
    if (row.pTotTribSNCent != null) faltantes.push('pTotTribSNCent — MEI não informa pTotTribSN (E0710): limpe no perfil' + conferir);
  } else if (row.regimeTributario === 'SIMPLES') {
    if (row.pTotTribSNCent == null) faltantes.push('pTotTribSNCent' + conferir); // totTrib [325] 1-1; ME/EPP => pTotTribSN (RN E0712)
  } else {
    // totTrib [325] 1-1 e indTotTrib PROIBIDO para não-optante (RN E0713) => pTotTrib{Fed,Est,Mun}
    if (row.pTotTribFedCent == null) faltantes.push('pTotTribFedCent');
    if (row.pTotTribEstCent == null) faltantes.push('pTotTribEstCent');
    if (row.pTotTribMunCent == null) faltantes.push('pTotTribMunCent');
  }
  if (row.ibsCbsInformar && !isMei) {
    if (!row.ibsCbsCst) faltantes.push('ibsCbsCst'); // gIBSCBS/CST [405] 1-1 quando o grupo é informado
    if (!row.ibsCbsClassTrib) faltantes.push('ibsCbsClassTrib'); // [406]
  }
  return {
    completo: faltantes.length === 0,
    faltantes,
    pendingExternalValidation: row.d1fConfirmado ? [] : [...D1F_FIELDS],
    avisos: [...(regimeEmpresa && regimeHerdado ? [avisoRegimeHerdado(regimeEmpresa, regimeHerdado)] : []), ...avisosIbsCbsNfseSimples(row, regimeEmpresa)],
    regimeEmpresa,
    regimeHerdado,
    opSimpNac: isMei ? 2 : row.regimeTributario === 'SIMPLES' ? 3 : 1,
  };
}

/**
 * BE-INCR-NFE-COST-REGIME (nó X6) — perfil fiscal por escopo (F-X6-1 a). `upsert` é comando idempotente
 * (item 4). As contas "a recuperar" (F-X6-8 a) têm de existir no escopo, aceitar lançamento e ser ATIVO
 * (`nature = Asset`) — o crédito nasce no ativo (BRIEF item 18). Os CÓDIGOS são do contador (§5).
 * BE-INCR-DFE (itens 6–7): campos do emitente + D1f configurável; `ibsCbsInformar` default por regime
 * (SIMPLES => false — leiaute [336]: "para optantes do Simples Nacional … só a partir de 2027"); todo PUT
 * marca `d1fConfirmado = true` (o operador viu os defaults).
 * BE-INCR-ACCOUNTING-POLICY-VERSION (itens 5–6): parâmetro governado — com contador ACTIVE o PUT dá 409 e a mudança
 * vai por proposta; toda aplicação (PUT ou aprovação) passa por `applyInTx` e grava uma versão APPLIED.
 */
export class FiscalProfileService {
  constructor(
    private readonly repo: IFiscalProfileRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    // X13 PR-2 (itens 15/17): regime da EMPRESA no ano corrente — consistência da unidade e bloqueio de emissão MEI.
    private readonly companyRepo: ICompanyFiscalProfileRepository,
    // GOV-CONTADOR política versionada (item 13): gate do PUT com contador ativo + versão APPLIED.
    private readonly assignmentRepo: IAccountantAssignmentRepository,
    private readonly policyVersionRepo: IAccountingPolicyVersionRepository,
    /** MODULE-BOUNDARIES PR-1a (`L6`; dono, questionário, 24/11: "Vai para o service", revoga a L-8 do BE-INCR-LEGAL-PARAMS): fotografia ISS_LIMITE + LC116_SERVICO para o `validate`. */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
  ) {}

  /** Regime da empresa no ano corrente (fuso do escopo), ou `null` sem perfil da empresa naquele ano. */
  private async regimeEmpresaHoje(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<RegimeEmpresa | null> {
    const row = await this.companyRepo.findByYear(scope, Number(scopeToday(scope).slice(0, 4)), tx);
    return (row?.regime as RegimeEmpresa | undefined) ?? null;
  }

  /**
   * Regime da empresa para a EMISSÃO: o do perfil mais recente até o ano corrente. Nada cria a linha do ano novo, e em 01/01 a
   * ausência dela apagaria o aviso e a trava de IBS/CBS da ME/EPP e faria o MEI sair com opSimpNac = 3. O regime herdado que
   * contradiz o da unidade (empresa que mudou de regime na virada) não vale: `null`. Entre MEI e ME/EPP a unidade é SIMPLES nos dois e a
   * mudança não se vê: `herdado` leva o aviso para conferir o cadastro. A consistência do PUT segue pelo ano exato.
   */
  private async regimeEmpresaVigente(scope: AccountingScope, regimeUnidade: string, tx?: Prisma.TransactionClient): Promise<RegimeVigente> {
    const ano = Number(scopeToday(scope).slice(0, 4));
    const row = await this.companyRepo.findLatestUpToYear(scope, ano, tx);
    if (!row) return SEM_REGIME;
    const regime = row.regime as RegimeEmpresa;
    if (row.anoCalendario === ano) return { regime, herdado: null };
    return regimeUnidadeEsperado(regime) === regimeUnidade ? { regime, herdado: { anoPerfil: row.anoCalendario, anoEmissao: ano } } : SEM_REGIME;
  }

  async get(scope: AccountingScope): Promise<FiscalProfileView | null> {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o perfil fiscal.');
    return this.resolveForEmission(scope);
  }

  /** Só a emissão chama, depois da policy do documento fiscal (EMENDA-1 BAL-56). Nenhum controller expõe. */
  async resolveForEmission(scope: AccountingScope): Promise<FiscalProfileView | null> {
    const row = await this.repo.findByScope(scope);
    return row ? this.toView(row, await this.regimeEmpresaVigente(scope, row.regimeTributario)) : null;
  }

  /** F-X6-6 (a): sem perfil o import/preview NÃO inventa default — 400 nomeado. */
  async requireCostRegime(scope: AccountingScope): Promise<FiscalProfileView> {
    const row = await this.repo.findByScope(scope);
    if (!row) {
      throw new ValidationError(
        'fiscal_profile_missing: perfil fiscal da unidade não cadastrado (PUT /api/accounting/fiscal-profile) — nenhum custo é calculado sem ele (F-X6-6 a).',
      );
    }
    // X8 item 1b (F-PCB-5 a): linha gravada antes do refine do item 1 com o par ilegal não credita — 400 até o PUT corrigir.
    if (row.regimeTributario === 'PRESUMIDO' && row.pisCofinsRegime === 'NAO_CUMULATIVO') {
      throw new ValidationError(
        'fiscal_profile_regime_incoerente: o perfil fiscal da unidade está em PRESUMIDO com pisCofinsRegime=NAO_CUMULATIVO — o Presumido é cumulativo (IN RFB 2.121/2022 art. 122) e não credita PIS/COFINS na compra. Corrija com PUT /api/accounting/fiscal-profile (pisCofinsRegime=CUMULATIVO).',
      );
    }
    return this.toView(row, await this.regimeEmpresaVigente(scope, row.regimeTributario));
  }

  async upsert(scope: AccountingScope, input: UpsertFiscalProfileInput): Promise<FiscalProfileView> {
    if (!this.policy.canManageFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal.');
    const { unitId: _unitId, ...payload } = input;
    await assertNoActiveAccountant(this.assignmentRepo, scope); // preflight (item 6)
    return this.repo.runTransaction(async (tx) => {
      await assertNoActiveAccountant(this.assignmentRepo, scope, tx); // autoritativo, dentro da tx
      return applyDirectInTx(this.policyVersionRepo, scope, 'FISCAL_PROFILE', payload, tx, (policyVersionId) =>
        this.applyInTx(scope, payload, tx, policyVersionId),
      );
    });
  }

  /**
   * BE-INCR-KIT-SETOR PR-2 (item 10, passo 3): contas-padrão do kit de setor, **só nos campos nulos** do perfil que
   * já existe (regra Odoo: o modelo preenche, nunca sobrescreve). Sem perfil ⇒ 400 `fiscal_profile_missing` — o kit
   * não inventa regime (emenda E-5: o pré-check do `activate-default` já barra antes). Mesmo caminho de escrita do
   * PUT (policy, gate do contador dentro da tx, versão APPLIED, `fiscal_profile.updated`), com o perfil inteiro
   * relido DENTRO da tx e o `d1fConfirmado` preservado. Devolve os campos gravados.
   */
  async fillNullAccounts(scope: AccountingScope, accountIds: Partial<Record<FiscalProfileAccountField, string>>): Promise<string[]> {
    return this.writeAccounts(scope, accountIds, true);
  }

  /**
   * Lacuna #826-1 (dono 21/10, opção (a)): IBS/CBS a recolher pelas folhas do plano padrão (`PERFIL_FISCAL_PLANO_PADRAO`),
   * só nos campos nulos — complemento do `fillNullAccounts` do kit, como o `ensureCanonicalMappings` é do referencial.
   * Folha ausente/apagada ou que não aceita lançamento ⇒ o campo fica (configuração manual). Contador ativo ⇒ não grava
   * (o complemento de sistema não vira parâmetro governado; o contador configura pela proposta).
   */
  async ensureCanonicalAccounts(scope: AccountingScope): Promise<string[]> {
    const ids: Partial<Record<FiscalProfileAccountField, string>> = {};
    for (const { field, accountCode } of PERFIL_FISCAL_PLANO_PADRAO) {
      const account = await this.accountRepo.findByCode(scope, accountCode);
      if (!account || account.deletedAt || !account.acceptsEntries) continue;
      // Lacuna ad40: conta do usuário com o código canônico (outro nome/natureza) não herda o papel.
      if (!isContaDoPlanoPadrao(account)) {
        logger.warn('Papel do perfil fiscal não preenchido: conta com código do plano padrão diverge no nome ou natureza', { unitId: scope.unitId, field, accountCode });
        continue;
      }
      ids[field] = account.id;
    }
    if (Object.keys(ids).length === 0) return [];
    try {
      return await this.writeAccounts(scope, ids, true);
    } catch (error) {
      if (!(error instanceof PolicyApprovalRequiredError)) throw error;
      logger.warn('IBS/CBS a recolher/a recuperar do plano padrão não preenchidos: contador ativo (configuração pela proposta)', { unitId: scope.unitId });
      return [];
    }
  }

  /**
   * BE-INCR-KIT-SETOR PR-4 (item 37; emenda E-12.3): aceitar a pendência `field_set_by_user` grava o valor do kit
   * POR CIMA do campo preenchido. Mesmo caminho do `fillNullAccounts`, sem o filtro de campo nulo.
   */
  async setAccounts(scope: AccountingScope, accountIds: Partial<Record<FiscalProfileAccountField, string>>): Promise<string[]> {
    return this.writeAccounts(scope, accountIds, false);
  }

  private async writeAccounts(
    scope: AccountingScope,
    accountIds: Partial<Record<FiscalProfileAccountField, string>>,
    onlyNull: boolean,
  ): Promise<string[]> {
    if (!this.policy.canManageFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o perfil fiscal.');
    return this.repo.runTransaction(async (tx) => {
      const row = await this.repo.findByScope(scope, tx);
      if (!row) {
        throw new ValidationError('fiscal_profile_missing: perfil fiscal da unidade não cadastrado (PUT /api/accounting/fiscal-profile).');
      }
      const patch = Object.fromEntries(
        Object.entries(accountIds).filter(([field]) => !onlyNull || row[field as FiscalProfileAccountField] == null),
      );
      const fields = Object.keys(patch);
      if (fields.length === 0) return [];
      // gate do contador DEPOIS de saber que há o que gravar: kit sem campo nulo não vira parâmetro governado
      await assertNoActiveAccountant(this.assignmentRepo, scope, tx);
      const { unitId: _unitId, d1fConfirmado, emissao: _emissao, updatedAt: _updatedAt, ...current } = this.toView(row, SEM_REGIME);
      const payload = FiscalProfilePolicyPayloadSchema.parse({ ...current, ...patch });
      await applyDirectInTx(this.policyVersionRepo, scope, 'FISCAL_PROFILE', payload, tx, (policyVersionId) =>
        this.applyInTx(scope, payload, tx, policyVersionId, { d1fConfirmado, deducoesMantidas: true }),
      );
      return fields;
    });
  }

  /**
   * Asserções do perfil (contas do escopo + regime da empresa), só leitura. A proposta usa sem `tx` (item 7.3, erro
   * rápido para o dono); `applyInTx` reusa dentro da tx. `deducoesMantidas`: o kit regrava o perfil inteiro sem mexer nas
   * contas de dedução do DAS e do ISS, então as já gravadas não barram a instalação.
   */
  async validate(
    scope: AccountingScope,
    input: FiscalProfilePolicyPayload,
    tx?: Prisma.TransactionClient,
    opts: { deducoesMantidas?: boolean } = {},
  ): Promise<void> {
    await this.assertParametrosLegais(input);
    if (input.icmsRecuperavelAccountId) await this.assertAssetAccount(scope, input.icmsRecuperavelAccountId, 'ICMS a recuperar', tx);
    if (input.pisCofinsRecuperavelAccountId) await this.assertAssetAccount(scope, input.pisCofinsRecuperavelAccountId, 'PIS/COFINS a recuperar', tx);
    // Lacuna 038d (dono 21/11, D-2026-11-21-DRE-INSUMO-PELO-PAPEL item 3): qualquer folha de despesa serve — a DRE classifica o
    // insumo pelo papel (insumoExpenseAccountId), não pelo prefixo; a recusa fora de 4.2/4.7 do #1302 saiu.
    if (input.insumoExpenseAccountId) await this.assertExpenseAccount(scope, input.insumoExpenseAccountId, 'insumo do serviço', tx);
    if (input.insumoStockAccountId) await this.assertInsumoStockAccount(scope, input.insumoStockAccountId, tx);
    // X7 item 3 (F-TA-6 a): provisão D despesa / C a recolher (item 15) — despesa = Expense, a recolher = Liability.
    if (input.irpjDespesaAccountId) await this.assertExpenseAccount(scope, input.irpjDespesaAccountId, 'despesa de IRPJ', tx);
    if (input.csllDespesaAccountId) await this.assertExpenseAccount(scope, input.csllDespesaAccountId, 'despesa de CSLL', tx);
    if (input.irpjRecolherAccountId) await this.assertLiabilityAccount(scope, input.irpjRecolherAccountId, 'IRPJ a recolher', tx);
    if (input.csllRecolherAccountId) await this.assertLiabilityAccount(scope, input.csllRecolherAccountId, 'CSLL a recolher', tx);
    // F-PCB-1R (a), dono 13/10 (DL 1.598/77 art. 12 §1º III): PIS/Cofins sobre o faturamento é DEDUÇÃO da receita
    // (folha Revenue, saldo devedor, fora do gate de receita bruta); a recolher = Liability. O nome do campo é histórico.
    if (input.pisDespesaAccountId) await this.assertRevenueAccount(scope, input.pisDespesaAccountId, 'PIS sobre a receita — dedução da receita', tx);
    if (input.cofinsDespesaAccountId) await this.assertRevenueAccount(scope, input.cofinsDespesaAccountId, 'COFINS sobre a receita — dedução da receita', tx);
    if (input.pisRecolherAccountId) await this.assertLiabilityAccount(scope, input.pisRecolherAccountId, 'PIS a recolher', tx);
    if (input.cofinsRecolherAccountId) await this.assertLiabilityAccount(scope, input.cofinsRecolherAccountId, 'COFINS a recolher', tx);
    // X8 PR-3 (L-5, dono 06/10): contrapartida dos outros créditos — redutora de despesa (Expense), fora do gate da ECF (F-PCB-1 b).
    if (input.pisCofinsCreditoOutrosAccountId) await this.assertExpenseAccount(scope, input.pisCofinsCreditoOutrosAccountId, 'créditos de PIS/COFINS sobre despesas', tx);
    // X8 PR-3 (retenções, dono 06/10): retido a compensar = ativo; retenções a conciliar = ativo redutor de clientes.
    if (input.pisCofinsRetidoCompensarAccountId) await this.assertAssetAccount(scope, input.pisCofinsRetidoCompensarAccountId, 'PIS/COFINS retido a compensar', tx);
    if (input.pisCofinsRetencaoConciliarAccountId) await this.assertAssetAccount(scope, input.pisCofinsRetencaoConciliarAccountId, 'retenções de PIS/COFINS a conciliar com clientes', tx);
    // X14 PR-3 item 21: o DAS é dedução da receita (folha de natureza Revenue, saldo devedor) / passivo a recolher.
    if (input.simplesDasDeducaoAccountId) {
      await this.assertRevenueAccount(scope, input.simplesDasDeducaoAccountId, 'Simples Nacional (DAS) — dedução da receita', tx);
      if (!opts.deducoesMantidas) await this.assertForaDoTieOut(scope, input.simplesDasDeducaoAccountId, 'DAS', tx);
    }
    if (input.simplesRecolherAccountId) await this.assertLiabilityAccount(scope, input.simplesRecolherAccountId, 'Simples Nacional a recolher', tx);
    // X7 Fase B item 16 (F-TB-3 a): o ajuste anual negativo debita o saldo negativo a compensar — ativo (Asset).
    if (input.irpjSaldoNegativoAccountId) await this.assertAssetAccount(scope, input.irpjSaldoNegativoAccountId, 'saldo negativo de IRPJ a compensar', tx);
    if (input.csllSaldoNegativoAccountId) await this.assertAssetAccount(scope, input.csllSaldoNegativoAccountId, 'saldo negativo de CSLL a compensar', tx);
    // IRRF-DISTRIBUICAO PR-1 (item 7, molde F-TA-7): passivos com o sócio e o IRRF retido (Liability); despesa de JCP (Expense).
    if (input.dividendosPagarAccountId) await this.assertLiabilityAccount(scope, input.dividendosPagarAccountId, 'dividendos a pagar', tx);
    if (input.jcpPagarAccountId) await this.assertLiabilityAccount(scope, input.jcpPagarAccountId, 'JCP a pagar', tx);
    if (input.irrfRecolherAccountId) await this.assertLiabilityAccount(scope, input.irrfRecolherAccountId, 'IRRF a recolher', tx);
    if (input.jcpDespesaAccountId) await this.assertExpenseAccount(scope, input.jcpDespesaAccountId, 'despesa de juros sobre o capital próprio', tx);
    // IBS-CBS-2027 PR-2 (item 12): o passivo da reclassificação receita → IBS/CBS a recolher.
    if (input.ibsRecolherAccountId) await this.assertLiabilityAccount(scope, input.ibsRecolherAccountId, 'IBS a recolher', tx);
    if (input.cbsRecolherAccountId) await this.assertLiabilityAccount(scope, input.cbsRecolherAccountId, 'CBS a recolher', tx);
    // IBS-CBS-2027 PR-3 (item 14): o crédito da NF-e de entrada (ativo), compensado na apuração mensal.
    if (input.ibsRecuperarAccountId) await this.assertAssetAccount(scope, input.ibsRecuperarAccountId, 'IBS a recuperar', tx);
    if (input.cbsRecuperarAccountId) await this.assertAssetAccount(scope, input.cbsRecuperarAccountId, 'CBS a recuperar', tx);
    // RETENCOES-FONTE PR-1 (item 8; F-RET-19 a): retenções feitas a recolher (Liability) e sofridas a compensar (Asset).
    if (input.retencaoIrrfRecolherAccountId) await this.assertLiabilityAccount(scope, input.retencaoIrrfRecolherAccountId, 'IRRF retido a recolher', tx);
    if (input.retencaoCsrfRecolherAccountId) await this.assertLiabilityAccount(scope, input.retencaoCsrfRecolherAccountId, 'CSRF retida a recolher', tx);
    if (input.retencaoInssRecolherAccountId) await this.assertLiabilityAccount(scope, input.retencaoInssRecolherAccountId, 'INSS retido a recolher', tx);
    if (input.retencaoIssRecolherAccountId) await this.assertLiabilityAccount(scope, input.retencaoIssRecolherAccountId, 'ISS retido a recolher', tx);
    if (input.retencaoIrrfCompensarAccountId) await this.assertAssetAccount(scope, input.retencaoIrrfCompensarAccountId, 'IRRF retido a compensar', tx);
    if (input.retencaoCsllCompensarAccountId) await this.assertAssetAccount(scope, input.retencaoCsllCompensarAccountId, 'CSLL retida a compensar', tx);
    if (input.retencaoInssCompensarAccountId) await this.assertAssetAccount(scope, input.retencaoInssCompensarAccountId, 'INSS retido a compensar', tx);
    if (input.retencaoConciliarAccountId) await this.assertAssetAccount(scope, input.retencaoConciliarAccountId, 'retenções de IRRF, CSLL e INSS a conciliar', tx);
    if (input.issDeducaoAccountId) {
      await this.assertRevenueAccount(scope, input.issDeducaoAccountId, 'ISS sobre serviços — dedução da receita', tx);
      if (!opts.deducoesMantidas) await this.assertForaDoTieOut(scope, input.issDeducaoAccountId, 'ISS', tx);
    }
    if (input.issRetidoTomadorAccountId) await this.assertAssetAccount(scope, input.issRetidoTomadorAccountId, 'ISS retido a receber do tomador', tx);
    // X13 PR-2 item 15 (F-OBP-1 a): a unidade segue o regime da EMPRESA no ano corrente (MEI/SIMPLES → SIMPLES).
    const regimeEmpresa = await this.regimeEmpresaHoje(scope, tx);
    if (regimeEmpresa && regimeUnidadeEsperado(regimeEmpresa) !== input.regimeTributario) {
      throw new ValidationError(
        `regime_divergente_da_empresa: a empresa está em ${regimeEmpresa} no ano corrente — a unidade deve ser ${regimeUnidadeEsperado(regimeEmpresa)}, não ${input.regimeTributario}.`,
      );
    }
  }

  /**
   * MODULE-BOUNDARIES PR-1a (`L6`; dono, questionário, 24/11: "Vai para o service", revoga a L-8 do BE-INCR-LEGAL-PARAMS) — o que o DTO estático lia do cache síncrono, agora pela fotografia (F-LP-4 a), na mesma data
   * (`hojeDateOnly`) e com as mesmas mensagens: `issAliquotaBp` ≤ máximo vigente da ISS_LIMITE (pAliq [312], RN E0595;
   * de 2033 em diante o DTO já recusou com `ISS_EXTINTO_MENSAGEM`) e `pacoteCTribNac` na lista nacional (Anexo I).
   */
  private async assertParametrosLegais(input: FiscalProfilePolicyPayload): Promise<void> {
    const hoje = hojeDateOnly();
    if (input.issAliquotaBp != null) {
      // Onda 3.2 #4 (ISS-TRANSICAO-IBS PR-1 item 4; F-ISS-5 a): a partir do fim do ISS (a linha de ISS_LIMITE, não literal) ⇒ 400
      // nomeado; sem linha vigente do teto fora disso ⇒ fail-closed. A mesma fotografia serve às duas checagens.
      const limite = await this.legalParams.fotografia(['ISS_LIMITE']);
      exigirIssNaoExtinto(limite, hoje);
      if (input.issAliquotaBp > issAliquotaMaxBp(limite, hoje)) {
        throw new ValidationError('issAliquotaBp acima do máximo da tabela ISS_LIMITE (pAliq [312]; RN E0595)');
      }
    }
    if (input.pacoteCTribNac != null) {
      const lista = listaLc116De(await this.legalParams.fotografia(['LC116_SERVICO']), hoje);
      if (!isLc116Codigo(input.pacoteCTribNac, lista)) {
        throw new ValidationError('pacoteCTribNac fora da lista nacional de serviços (Anexo I MUN.INCID_INFO.SERV.)');
      }
    }
  }

  /**
   * BE-INCR-ACCOUNTING-POLICY-VERSION item 5: o único caminho de escrita — `PUT` sem contador e aprovação do contador.
   * Re-valida dentro da tx (conta apagada ou regime da empresa mudado entre proposta e aprovação → 400, tx volta).
   * O `actor` do `fiscal_profile.updated` é o ator do escopo (o contador, na aprovação); o `scopeUserId`, o dono.
   */
  async applyInTx(
    scope: AccountingScope,
    input: FiscalProfilePolicyPayload,
    tx: Prisma.TransactionClient,
    policyVersionId: string,
    /** BE-INCR-KIT-SETOR PR-2: o kit preenche contas sem o operador ver os defaults D1f, então não os confirma. */
    opts: { d1fConfirmado?: boolean; deducoesMantidas?: boolean } = {},
  ): Promise<FiscalProfileView> {
    await this.validate(scope, input, tx, opts);
    const { ibsCbsInformar, ...rest } = input;
    const data = {
      ...rest,
      ibsCbsInformar: ibsCbsInformar ?? input.regimeTributario !== 'SIMPLES',
      d1fConfirmado: opts.d1fConfirmado ?? true,
    };
    const row = await this.repo.upsert(scope, data, tx);
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType: FISCAL_PROFILE_UPDATED,
      targetType: 'fiscal_profile',
      targetId: row.id,
      payload: {
        regimeTributario: row.regimeTributario,
        icmsContribuinte: String(row.icmsContribuinte),
        pisCofinsRegime: row.pisCofinsRegime,
        pisCofinsCreditExcludesIcms: String(row.pisCofinsCreditExcludesIcms),
        pisCofinsCreditIncludesIpi: String(row.pisCofinsCreditIncludesIpi),
        pisCofinsCreditFromSimplesSupplier: String(row.pisCofinsCreditFromSimplesSupplier),
        pisCofinsCreditMonofasicoInsumo: String(row.pisCofinsCreditMonofasicoInsumo), // lacuna c516
        icmsRecuperavelAccountId: row.icmsRecuperavelAccountId ?? '',
        pisCofinsRecuperavelAccountId: row.pisCofinsRecuperavelAccountId ?? '',
        insumoExpenseAccountId: row.insumoExpenseAccountId ?? '', // ITEM-DESTINATION item 20 (decisão do dono 02/10)
        insumoStockAccountId: row.insumoStockAccountId ?? '', // INSUMO-INVENTARIO-PERIODICO item 1
        // X7 item 3 (F-TA-6 a): contas da provisão — só ids
        irpjDespesaAccountId: row.irpjDespesaAccountId ?? '',
        csllDespesaAccountId: row.csllDespesaAccountId ?? '',
        irpjRecolherAccountId: row.irpjRecolherAccountId ?? '',
        csllRecolherAccountId: row.csllRecolherAccountId ?? '',
        // X8 item 2: contas da provisão de PIS/Cofins — só ids
        pisDespesaAccountId: row.pisDespesaAccountId ?? '',
        cofinsDespesaAccountId: row.cofinsDespesaAccountId ?? '',
        pisRecolherAccountId: row.pisRecolherAccountId ?? '',
        cofinsRecolherAccountId: row.cofinsRecolherAccountId ?? '',
        pisCofinsCreditoOutrosAccountId: row.pisCofinsCreditoOutrosAccountId ?? '', // X8 PR-3 (L-5)
        pisCofinsRetidoCompensarAccountId: row.pisCofinsRetidoCompensarAccountId ?? '', // X8 PR-3 (retenções)
        pisCofinsRetencaoConciliarAccountId: row.pisCofinsRetencaoConciliarAccountId ?? '',
        simplesDasDeducaoAccountId: row.simplesDasDeducaoAccountId ?? '', // X14 PR-3 item 21
        simplesRecolherAccountId: row.simplesRecolherAccountId ?? '',
        irpjSaldoNegativoAccountId: row.irpjSaldoNegativoAccountId ?? '',
        csllSaldoNegativoAccountId: row.csllSaldoNegativoAccountId ?? '',
        dividendosPagarAccountId: row.dividendosPagarAccountId ?? '', // IRRF-DISTRIBUICAO item 7
        jcpPagarAccountId: row.jcpPagarAccountId ?? '',
        irrfRecolherAccountId: row.irrfRecolherAccountId ?? '',
        jcpDespesaAccountId: row.jcpDespesaAccountId ?? '',
        ibsRecolherAccountId: row.ibsRecolherAccountId ?? '', // IBS-CBS-2027 PR-2 item 12
        cbsRecolherAccountId: row.cbsRecolherAccountId ?? '',
        ibsRecuperarAccountId: row.ibsRecuperarAccountId ?? '', // IBS-CBS-2027 PR-3 item 14
        cbsRecuperarAccountId: row.cbsRecuperarAccountId ?? '',
        retencaoIrrfRecolherAccountId: row.retencaoIrrfRecolherAccountId ?? '', // RETENCOES-FONTE PR-1 item 8
        retencaoCsrfRecolherAccountId: row.retencaoCsrfRecolherAccountId ?? '',
        retencaoInssRecolherAccountId: row.retencaoInssRecolherAccountId ?? '',
        retencaoIssRecolherAccountId: row.retencaoIssRecolherAccountId ?? '',
        retencaoIrrfCompensarAccountId: row.retencaoIrrfCompensarAccountId ?? '',
        retencaoCsllCompensarAccountId: row.retencaoCsllCompensarAccountId ?? '',
        retencaoInssCompensarAccountId: row.retencaoInssCompensarAccountId ?? '',
        retencaoConciliarAccountId: row.retencaoConciliarAccountId ?? '',
        issDeducaoAccountId: row.issDeducaoAccountId ?? '', // RETENCOES-FONTE item 25
        issRetidoTomadorAccountId: row.issRetidoTomadorAccountId ?? '',
        // BE-INCR-DFE (item 9): enum/boolean/int como string — sem texto livre (IM/CNAE ficam fora do evento)
        codMun: row.codMun ?? '',
        dpsSerie: String(row.dpsSerie),
        inscricaoEstadual: row.inscricaoEstadual ?? '', // BE-INCR-NFCE item 8: só algarismos (C17), sem texto livre
        nfeSerie: String(row.nfeSerie),
        nfceSerie: String(row.nfceSerie),
        regEspTrib: String(row.regEspTrib),
        regApTribSN: row.regApTribSN == null ? '' : String(row.regApTribSN),
        issAliquotaBp: row.issAliquotaBp == null ? '' : String(row.issAliquotaBp),
        issRetidoTomadorPj: String(row.issRetidoTomadorPj),
        pacoteFatoGerador: row.pacoteFatoGerador,
        // BE-INCR-PACOTE-VALIDADE 13a: códigos da lista nacional/NBS — sem texto livre
        pacoteCTribNac: row.pacoteCTribNac ?? '',
        pacoteCNBS: row.pacoteCNBS ?? '',
        ibsCbsInformar: String(row.ibsCbsInformar),
        ibsCbsCst: row.ibsCbsCst ?? '',
        ibsCbsClassTrib: row.ibsCbsClassTrib ?? '',
        pTotTribFedCent: row.pTotTribFedCent == null ? '' : String(row.pTotTribFedCent),
        pTotTribEstCent: row.pTotTribEstCent == null ? '' : String(row.pTotTribEstCent),
        pTotTribMunCent: row.pTotTribMunCent == null ? '' : String(row.pTotTribMunCent),
        pTotTribSNCent: row.pTotTribSNCent == null ? '' : String(row.pTotTribSNCent),
        emissaoForaDoMes: row.emissaoForaDoMes,
        policyVersionId, // GOV-CONTADOR (item 14): a versão que aplicou esta escrita
      },
    });
    return this.toView(row, await this.regimeEmpresaVigente(scope, row.regimeTributario, tx));
  }

  private async assertAssetAccount(scope: AccountingScope, id: string, label: string, tx?: Prisma.TransactionClient): Promise<void> {
    const account = await this.accountRepo.findById(scope, id, tx);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${label} '${id}' não existe neste escopo.`);
    if (!account.acceptsEntries) throw new ValidationError(`Conta de ${label} '${account.code}' não aceita lançamentos (não é folha).`);
    if (account.nature !== 'Asset') {
      throw new ValidationError(`Conta de ${label} '${account.code}' tem natureza ${account.nature}; esperado Asset (crédito a recuperar é ativo — BRIEF X6 item 18).`);
    }
  }

  /**
   * INSUMO-INVENTARIO-PERIODICO item 1 (F-ID-3 c, dono 21/11): o estoque de insumo é folha de ATIVO do escopo e NÃO é
   * a conta `Estoques` da revenda (`ESTOQUES_CODE`) — lá o tie-out LAC-E exige Σ InventoryItem = saldo, e o insumo
   * não tem InventoryItem.
   */
  private async assertInsumoStockAccount(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<void> {
    await this.assertAssetAccount(scope, id, 'estoque de insumo do serviço', tx);
    const account = await this.accountRepo.findById(scope, id, tx);
    if (account?.code === ESTOQUES_CODE) {
      throw new ValidationError(
        `Conta de estoque de insumo '${account.code}' é o estoque de revenda (tie-out do subrazão de estoque) — use uma conta de ativo própria para o insumo do serviço.`,
      );
    }
  }

  /** ITEM-DESTINATION item 20 (F-ID-5 a): análogo ao `assertAssetAccount` — o insumo do serviço vai para
   *  DESPESA na entrada (F-ID-3 a), então a conta é folha de resultado `nature = Expense` do escopo. */
  private async assertExpenseAccount(scope: AccountingScope, id: string, label: string, tx?: Prisma.TransactionClient): Promise<{ code: string; nature: string }> {
    const account = await this.accountRepo.findById(scope, id, tx);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${label} '${id}' não existe neste escopo.`);
    if (!account.acceptsEntries) throw new ValidationError(`Conta de ${label} '${account.code}' não aceita lançamentos (não é folha).`);
    if (account.nature !== 'Expense') {
      throw new ValidationError(`Conta de ${label} '${account.code}' tem natureza ${account.nature}; esperado Expense (insumo vai para despesa na entrada — ITEM-DESTINATION F-ID-3 a).`);
    }
    return account;
  }

  /** A provisão do DAS e o ISS retido debitam a conta de dedução: numa das que o `tieOut` soma, a conferência subrazão × razão diverge. */
  private async assertForaDoTieOut(scope: AccountingScope, id: string, tributo: 'DAS' | 'ISS', tx?: Prisma.TransactionClient): Promise<void> {
    const account = await this.accountRepo.findById(scope, id, tx);
    if (!account || !CONTAS_DO_TIEOUT.includes(account.code)) return;
    const motivo =
      tributo === 'DAS'
        ? 'a conferência da receita do Simples soma essa conta e a provisão do DAS faria a conferência divergir'
        : 'ela guarda a receita ou a devolução das vendas, e o ISS retido lançado nela mudaria a receita e faria a conferência do Simples divergir';
    throw new ValidationError(
      `A conta '${account.code} ${account.name}' não pode ser a dedução do ${tributo}: ${motivo}. ` +
        `Use uma conta própria para o ${tributo}, que aceite lançamentos, no grupo ${GRUPO_DEDUCOES_DA_RECEITA} (deduções da receita bruta).`,
    );
  }

  /** X14 PR-3 item 21 / F-PCB-1R: a dedução da receita (DAS; PIS/COFINS) é folha de natureza Revenue com saldo devedor,
   *  como 3.2 Devoluções. */
  private async assertRevenueAccount(scope: AccountingScope, id: string, label: string, tx?: Prisma.TransactionClient): Promise<void> {
    const account = await this.accountRepo.findById(scope, id, tx);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${label} '${id}' não existe neste escopo.`);
    if (!account.acceptsEntries) throw new ValidationError(`Conta de ${label} '${account.code}' não aceita lançamentos (não é folha).`);
    if (account.nature !== 'Revenue') {
      throw new ValidationError(`Conta de ${label} '${account.code}' tem natureza ${account.nature}; esperado Revenue (dedução da receita bruta — BRIEF X14 item 21 / F-PCB-1R).`);
    }
  }

  /** X7 item 3 (F-TA-6 a): análogo ao `assertAssetAccount` — o imposto a recolher é passivo (`nature = Liability`). */
  private async assertLiabilityAccount(scope: AccountingScope, id: string, label: string, tx?: Prisma.TransactionClient): Promise<void> {
    const account = await this.accountRepo.findById(scope, id, tx);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${label} '${id}' não existe neste escopo.`);
    if (!account.acceptsEntries) throw new ValidationError(`Conta de ${label} '${account.code}' não aceita lançamentos (não é folha).`);
    if (account.nature !== 'Liability') {
      throw new ValidationError(`Conta de ${label} '${account.code}' tem natureza ${account.nature}; esperado Liability (imposto a recolher é passivo — BRIEF X7 item 3 / X8 item 2).`);
    }
  }

  private toView(row: FiscalProfile, vigente: RegimeVigente): FiscalProfileView {
    return {
      unitId: row.unitId,
      regimeTributario: row.regimeTributario,
      icmsContribuinte: row.icmsContribuinte,
      pisCofinsRegime: row.pisCofinsRegime as CostRegime['pisCofinsRegime'],
      pisCofinsCreditExcludesIcms: row.pisCofinsCreditExcludesIcms,
      pisCofinsCreditIncludesIpi: row.pisCofinsCreditIncludesIpi,
      pisCofinsCreditFromSimplesSupplier: row.pisCofinsCreditFromSimplesSupplier,
      pisCofinsCreditMonofasicoInsumo: row.pisCofinsCreditMonofasicoInsumo,
      icmsRecuperavelAccountId: row.icmsRecuperavelAccountId,
      pisCofinsRecuperavelAccountId: row.pisCofinsRecuperavelAccountId,
      insumoExpenseAccountId: row.insumoExpenseAccountId,
      insumoStockAccountId: row.insumoStockAccountId,
      irpjDespesaAccountId: row.irpjDespesaAccountId,
      csllDespesaAccountId: row.csllDespesaAccountId,
      irpjRecolherAccountId: row.irpjRecolherAccountId,
      csllRecolherAccountId: row.csllRecolherAccountId,
      pisDespesaAccountId: row.pisDespesaAccountId,
      cofinsDespesaAccountId: row.cofinsDespesaAccountId,
      pisRecolherAccountId: row.pisRecolherAccountId,
      cofinsRecolherAccountId: row.cofinsRecolherAccountId,
      pisCofinsCreditoOutrosAccountId: row.pisCofinsCreditoOutrosAccountId,
      pisCofinsRetidoCompensarAccountId: row.pisCofinsRetidoCompensarAccountId,
      pisCofinsRetencaoConciliarAccountId: row.pisCofinsRetencaoConciliarAccountId,
      simplesDasDeducaoAccountId: row.simplesDasDeducaoAccountId, // X14 PR-3 item 21
      simplesRecolherAccountId: row.simplesRecolherAccountId,
      irpjSaldoNegativoAccountId: row.irpjSaldoNegativoAccountId,
      csllSaldoNegativoAccountId: row.csllSaldoNegativoAccountId,
      dividendosPagarAccountId: row.dividendosPagarAccountId, // IRRF-DISTRIBUICAO item 7
      jcpPagarAccountId: row.jcpPagarAccountId,
      irrfRecolherAccountId: row.irrfRecolherAccountId,
      jcpDespesaAccountId: row.jcpDespesaAccountId,
      ibsRecolherAccountId: row.ibsRecolherAccountId, // IBS-CBS-2027 PR-2 item 12
      cbsRecolherAccountId: row.cbsRecolherAccountId,
      ibsRecuperarAccountId: row.ibsRecuperarAccountId, // IBS-CBS-2027 PR-3 item 14
      cbsRecuperarAccountId: row.cbsRecuperarAccountId,
      retencaoIrrfRecolherAccountId: row.retencaoIrrfRecolherAccountId, // RETENCOES-FONTE PR-1 item 8
      retencaoCsrfRecolherAccountId: row.retencaoCsrfRecolherAccountId,
      retencaoInssRecolherAccountId: row.retencaoInssRecolherAccountId,
      retencaoIssRecolherAccountId: row.retencaoIssRecolherAccountId,
      retencaoIrrfCompensarAccountId: row.retencaoIrrfCompensarAccountId,
      retencaoCsllCompensarAccountId: row.retencaoCsllCompensarAccountId,
      retencaoInssCompensarAccountId: row.retencaoInssCompensarAccountId,
      retencaoConciliarAccountId: row.retencaoConciliarAccountId,
      issDeducaoAccountId: row.issDeducaoAccountId, // RETENCOES-FONTE item 25
      issRetidoTomadorAccountId: row.issRetidoTomadorAccountId,
      partnerAccountRef: row.partnerAccountRef,
      codMun: row.codMun,
      inscricaoMunicipal: row.inscricaoMunicipal,
      cnae: row.cnae,
      dpsSerie: row.dpsSerie,
      inscricaoEstadual: row.inscricaoEstadual,
      nfeSerie: row.nfeSerie,
      nfceSerie: row.nfceSerie,
      razaoSocial: row.razaoSocial,
      enderLogradouro: row.enderLogradouro,
      enderNumero: row.enderNumero,
      enderComplemento: row.enderComplemento,
      enderBairro: row.enderBairro,
      enderMunicipio: row.enderMunicipio,
      enderCep: row.enderCep,
      regEspTrib: row.regEspTrib,
      regApTribSN: row.regApTribSN,
      issAliquotaBp: row.issAliquotaBp,
      issRetidoTomadorPj: row.issRetidoTomadorPj,
      pacoteFatoGerador: row.pacoteFatoGerador,
      pacoteCTribNac: row.pacoteCTribNac,
      pacoteCNBS: row.pacoteCNBS,
      ibsCbsInformar: row.ibsCbsInformar,
      ibsCbsCst: row.ibsCbsCst,
      ibsCbsClassTrib: row.ibsCbsClassTrib,
      pTotTribFedCent: row.pTotTribFedCent,
      pTotTribEstCent: row.pTotTribEstCent,
      pTotTribMunCent: row.pTotTribMunCent,
      pTotTribSNCent: row.pTotTribSNCent,
      emissaoForaDoMes: row.emissaoForaDoMes,
      cancelPrazoDias: row.cancelPrazoDias,
      substPrazoDias: row.substPrazoDias,
      prazoFonte: row.prazoFonte,
      nfeCancelPrazoHoras: row.nfeCancelPrazoHoras,
      nfceCancelPrazoMinutos: row.nfceCancelPrazoMinutos,
      d1fConfirmado: row.d1fConfirmado,
      emissao: fiscalProfileEmissaoStatus(row, vigente.regime, vigente.herdado),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
