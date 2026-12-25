import type { IssRetidoContabilService } from './IssRetidoContabilService';
import { eventoAliquotaLiberada, type AliquotaIssLiberada, type DivergenciaAliquotaIss, type IssRetidoAliquotaService, type LiberacaoAliquotaIss } from './IssRetidoAliquotaService';
import type { FiscalDocument, NfceContingencia } from 'generated/prisma';
import { Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, PackageExpiryNfsePendingError, ValidationError } from '../../../lib/errors';
import { getFactory } from '../../../lib/factory';
import logger from '../../../lib/logger';
import { classifyTaxId, isValidCnpj, stripCnpjMask } from '../../../lib/cnpj';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { FiscalProfileService, FiscalProfileView } from './FiscalProfileService';
import type { ServiceFiscalProfileService, ServiceFiscalProfileView } from './ServiceFiscalProfileService';
import type { AuditService } from '../../platform/public/audit';
import { attemptRef } from '../repositories/FiscalDocumentRepository';
import { AUTHORIZED_STATUSES, FISCAL_DOCUMENT_KINDS } from '../repositories/IFiscalDocumentRepository';
import type {
  FiscalDocumentKind,
  FiscalDocumentStatus,
  FiscalDocumentWithAttempts,
  IFiscalDocumentRepository,
} from '../repositories/IFiscalDocumentRepository';
import { loadSalePackageInfo, loadSaleProductLines, loadSaleServiceLines } from './bridges/saleItems';
import type { SaleServiceLine } from './bridges/saleItems';
import { RESALE_REVENUE_ACCOUNT, SERVICE_REVENUE_ACCOUNT } from '../domain/mappers/revenueSplit';
import { splitCents } from '../domain/splitCents';
import { decimalTextToScaled } from '../../../lib/decimalMoney';
import { DpsManualPayloadSchema, DpsPayloadSchema, toManualDps } from '../dtos/DpsPayloadDto';
import type { DpsManualPayload, DpsPayload } from '../dtos/DpsPayloadDto';
import { NfePayloadSchema, NfePayloadSemNumeracaoSchema } from '../dtos/NfePayloadDto';
import { issuesIbsCbs } from '../dtos/NfeIbsCbsDto';
import type { NfePayload, NfePayloadSemNumeracao } from '../dtos/NfePayloadDto';
import { crtDoRegime, faltantesDosItens } from '../models/nfePrecondicoes';
import { itemDoCatalogo } from '../models/nfeItemCatalogo';
import { CRT3_ICMS_SEM_SPEC, ibsCbsDoProduto } from '../models/nfeIbsCbsMontagem';
import { TABELAS_IBS_CBS, tabelasIbsCbsDe } from '../models/ibsCbsTabelas';
import {
  RTC_SIMPLES_DESDE,
  RTC_SIMPLES_NAO_TRANSCRITO,
  clienteDaVenda,
  destNfce,
  dhEmiNoFuso,
  gerarCnf,
  limitesNfce,
  montarNfe,
  numerarNfe,
  pisCofinsSimples,
  tPagDoMetodo,
  ufDoCodMun,
  type ItemParaMontagem,
} from '../models/nfeMontagem';
import type { ProductFiscalProfileService } from './ProductFiscalProfileService';
import { selectDfeEmissor, type DfeSelection } from '../adapters/dfe/selectDfeEmissor';
import { assertTpAmb, tpAmbFor } from '../ports/DfeEmissorPort';
import type { CscDaUnidade, DfeAmbiente, DfeCallContext, DfeEmissorPort, DfeKind, EmitirInput, NfceSupl } from '../ports/DfeEmissorPort';
import { bloqueioDaAssinatura, impressaoDigitalDaAssinatura, type AssinaturaDaUnidade, type DfeAssinaturaResolver } from './DfeAssinaturaResolver';
import { enviarTentativa, type DfeContingenciaHandler, type DfeResultApplier } from './dfeEnvio';
import { prazoTransmissao } from '../models/nfceContingencia';
import { scopeToday } from '../../platform/public/dates';
import { IND_OP_DEFAULT_SALAO } from '../models/indOp';
import { RECEITA_NAO_USO_CODE, A_RECEBER_CODE } from '../fixtures/ChartOfAccountsFixture';
import { expiryCompetence, parseExpiryMovementKey } from '../models/expiryKey';
import { centsFromDb } from '../../platform/public/money';
import { faltanteIbsCbsNfseSimples } from '../models/nfseIbsCbsSimples';
import { enderecoDoTomador, tpRetIssqn, type TomadorDaNota } from '../models/enderecoTomador';
import { conferirRegimeHerdado } from '../models/regimeEmpresa';
import { fatorReducaoIssBp, issAliquotaNaTransicaoBp } from '../models/issTransicao';
import type { LinhaLegal } from '../../legalParameters/models/legalParameter';
import { findLc116, listaLc116De, type ListaLc116 } from '../models/lc116ListaNacional';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import type { ReleituraJson } from '../../../lib/nfseReadback';
import type { JanelaEventos } from '../dtos/FiscalDocumentDto';
import { janelaEventos } from '../models/janelaEventos';
import { cancelamentoSemResposta } from '../models/eventosNfse';

type GrupoNfse = { cTribNac: string; payload: DpsPayload };

export const DFE_EMITTED_EVENT = 'dfe.emitted';

const PACKAGE_RECEIVABLE_ACCOUNT = A_RECEBER_CODE; // A Receber (item 21 — débito do lançamento sale.package.sold)
const DPS_VERAPLIC = 'luminaris-1.0';

/** Grupo de linhas de serviço da venda, uma por `cTribNac` (F-DFE-16 b — a DPS é mono-serviço). */
interface ServiceLineGroup {
  cTribNac: string;
  lines: SaleServiceLine[];
  profile: ServiceFiscalProfileView;
}

export interface PreviewResult {
  ok: boolean;
  faltantes: string[];
  competenciaAlerta: boolean;
  /** EMISSAO-NATIVA-A1 (EN-9) — não barra a emissão: o certificado da unidade vence em até 30 dias. */
  avisos?: string[];
  /** DPS (NFS-e) ou NF-e/NFC-e sem numeração (BE-INCR-NFCE item 22: a numeração e a chave nascem na tx do envio). */
  payloads: Array<DpsPayload | NfePayloadSemNumeracao>;
  /** RETENCOES-FONTE item 25 (P2): alíquota do ISS retido diferente da calculada — emitir pede `liberacaoAliquotaIss`. */
  divergenciasAliquotaIss?: DivergenciaAliquotaIss[];
  tieOut: { vServCents: string; ledgerCents: string; matches: boolean };
}

export interface FiscalDocumentView {
  id: string;
  kind: string;
  status: string;
  saleId: string;
  cTribNac: string;
  anchorEntryId: string;
  ambiente: string;
  partner: string;
  partnerRef: string | null;
  serie: number;
  numero: string | null;
  nNFSe: string | null;
  chaveOuCodigo: string | null;
  dCompet: string;
  vServCents: string;
  tpRetISSQN: number;
  vIssCents: string | null;
  vIbsCents: string | null;
  vCbsCents: string | null;
  currentAttemptNo: number;
  authorizedAt: string | null;
  cancelledAt: string | null;
  errors: Array<{ code: string; message: string }>;
  sourceDocumentId: string | null;
  attempts: Array<{ attemptNo: number; ref: string; sentAt: string; resultStatus: string | null }>;
  /** BE-INCR-DFE (item 30) — pendências que exigem ação humana; nunca resolvidas automaticamente. */
  pendencias: string[];
  /** FE-INCR-DFE PR-1 (item 10) — ids dos anexos (só existem em produção); `null` em homologação. */
  xmlAttachmentId: string | null;
  pdfAttachmentId: string | null;
  /** A tela só oferece o XML a quem a rota de anexos deixa baixar; quem recusa é a rota. */
  podeBaixarXml: boolean;
  /** FE-INCR-DFE PR-1 (item 10) — releitura da tentativa corrente (retorno manual); `null` sem retorno ou sem releitura. Sem PII (toReleituraJson). */
  releitura: ReleituraJson['releitura'] | null;
  /** BE-INCR-DFE-EVENTOS (nó X11, item 4) — janela calculada (item 3) e vínculos da substituição. */
  janela: JanelaEventos;
  substitutesDocumentId: string | null;
  substitutedByDocumentId: string | null;
  substMotivo: string | null;
  /** X10a PR-9 (E-9) — NFC-e emitida em contingência off-line (tpEmis=9): dados do DANFE e o prazo de transmissão. */
  contingencia: { dhCont: string; prazoTransmissao: string; qrCode: string | null; urlChave: string | null } | null;
  /**
   * Lacunas cf36/6e13 (dono 25/11) — estado do polling (`dfe_poll_pending`) do documento: `gaveUpAt` preenchido = o job parou de
   * consultar (teto de tentativas) até o re-arme (`POST …/rearmar-polling`) — o job também re-arma sozinho a cada 6 h até a nota
   * completar 7 dias (lacuna 3cf5), então `gaveUpAt` pode ficar preenchido e `attempts` passar de 8 enquanto ele ainda tenta; `deferredSince` =
   * adiamento por transporte indisponível (assinador local fora). `alertedAt`: com `deferredSince`, o alerta de 1 h do episódio; com
   * `gaveUpAt`, o alerta final de ABANDONO DEFINITIVO (o job não re-arma mais) — só este indica que o job desistiu de vez. ISO 8601 ou `null`. `lastError` é a mensagem da última falha: erro de transporte leva `código: mensagem`; os demais devolvem `error.message` cru (até 500 caracteres, p.ex. `ZodError.message`) — dado do próprio tenant, nunca de outra conta.
   */
  poll: { attempts: number; gaveUpAt: string | null; lastError: string | null; deferredSince: string | null; alertedAt: string | null };
}

/** `resultJson` nulo, inválido ou sem `releitura` ⇒ `null` (nunca lança — a view não pode quebrar por dado legado). */
function readReleitura(resultJson: string | null | undefined): ReleituraJson['releitura'] | null {
  if (!resultJson) return null;
  try {
    const parsed = JSON.parse(resultJson) as { releitura?: ReleituraJson['releitura'] } | null;
    return parsed?.releitura ?? null;
  } catch {
    return null;
  }
}

/** GET /api/nfe/dfe/status — o estado de UMA seleção (um tipo de documento). */
export interface DfeStatusView {
  enabled: boolean;
  partner: string | null;
  ambiente: DfeAmbiente | null;
  reason?: string;
  capabilities?: DfeEmissorPort['capabilities'];
}

function statusView(selection: DfeSelection): DfeStatusView {
  return {
    enabled: selection.enabled,
    partner: selection.enabled ? selection.port.name : null,
    ambiente: selection.ambiente,
    reason: selection.reason,
    capabilities: selection.enabled ? selection.port.capabilities : undefined,
  };
}

function centsToMoneyString(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

function bpToPctString(bp: number): string {
  return (bp / 100).toFixed(2);
}

/** [102]: "DPS" + cMun7 + tpInsc1 + insc14 + serie5 + nDPS15 (42 posições após o prefixo, `NFSE_DPS_ID_REGEX`); tpInsc 2 = CNPJ (1 = CPF). */
function buildDpsId(cMun: string, cnpj: string, serie: number, nDPS: number): string {
  return `DPS${cMun}2${cnpj.padStart(14, '0')}${String(serie).padStart(5, '0')}${String(nDPS).padStart(15, '0')}`;
}

/**
 * BE-INCR-DFE (nó X10b, BRIEF Fase B+C, itens 10-23) — porta+adaptadores e montagem/envio da DPS
 * (NFS-e). Autorização citável: `docs/accounting/BE-INCR-DFE-brief.md` §4 "RATIFICAÇÃO — 2026-09-17"
 * (F-DFE-12..19). Fase E (NF-e 55) é [pendente-insumo] — `kind='NFE'` recusa loud.
 *
 * Fronteira Fase C / Fase D (item 20 vs item 24): este serviço cria o documento em `SENT` + tentativa 1
 * numa tx, audita `dfe.emitted` IN-TX, e chama `porta.emitir` PÓS-COMMIT. O RESULTADO dessa chamada
 * síncrona não é aplicado aqui — `transition()` (item 24, máquina de estados) é escopo do PR-3; só a
 * FALHA de rede é gravada (mesmo status SENT, `errorsJson` via o primitivo `repo.transition`, sem
 * decisão de máquina de estados — é uma atualização de MESMO estado). Um resultado imediato bem-
 * sucedido (ex.: NullEmissor) fica para o job de polling (item 27, PR-3) aplicar.
 *
 * X10a PR-7: o adaptador com `capabilities.resultadoSincrono` (SEFAZ, `indSinc=1`) tem o retorno aplicado na hora pelo
 * `applyResult` do ciclo (F-ADN-5 a); o que assina pelo PSC passa pelo pré-voo da credencial ANTES de consumir número
 * (F-PSC-5 a) e, com o token vencido, a nota nasce `PENDING_SIGNATURE` sem número (F-PSC-6 a).
 */
export class FiscalDocumentEmissionService {
  constructor(
    private readonly repo: IFiscalDocumentRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly journalEntryRepo: IJournalEntryRepository,
    private readonly fiscalProfileService: FiscalProfileService,
    private readonly serviceFiscalProfileService: ServiceFiscalProfileService,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    /** BE-INCR-LEGAL-PARAMS PR-2 (F-LP-4 a): fotografia `LC116_SERVICO` (cTribNac na lista nacional). */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    // BE-INCR-NFCE (nó X10a, item 11): perfis fiscais dos produtos para a montagem da NF-e/NFC-e.
    private readonly productFiscalProfileService: Pick<ProductFiscalProfileService, 'resolveForEmission'>,
    /**
     * EFICIENCIA-FISCAL PR-1 item 6 (ADR-INCR-EFICIENCIA-FISCAL D4.2): guarda fiscal da venda como pré-condição da emissão —
     * cada violação BLOCK vira pendência `fiscal_guard: <código> (<base legal>)` no 400 `emissao_bloqueada` existente.
     * Porta estrutural (o `SaleFiscalGuardService` de `features/sales`), injetada pela factory.
     */
    private readonly fiscalGuard?: {
      check(
        scope: AccountingScope,
        saleId: string,
        opts: { forEmission?: boolean; persistSnapshot?: boolean; sale?: Record<string, unknown> },
      ): Promise<{ violations: Array<{ code: string; severity: string; legalBasis: string }> }>;
    },
    /** X10a PR-7 (EMENDA-PSC E-6/E-12): credencial do PSC da unidade para o adaptador que assina remotamente. */
    private readonly assinatura?: DfeAssinaturaResolver,
  ) {}

  private resultApplier: DfeResultApplier | null = null;
  private contingencia: ContingenciaDaEmissao | null = null;

  /** Liga o `applyResult` do ciclo (late-bound na factory: o ciclo depende deste serviço, não o contrário). */
  setResultApplier(fn: DfeResultApplier): void {
    this.resultApplier = fn;
  }

  /** X10a PR-9 (E-9) — liga a contingência off-line da NFC-e (late-bound: ela depende deste serviço para a assinatura). */
  setContingencia(svc: ContingenciaDaEmissao): void {
    this.contingencia = svc;
  }

  private issRetidoPendencias: IssRetidoContabilService['pendenciasDe'] | null = null;

  /** RETENCOES-FONTE item 25 — avisos do ISS retido na leitura da nota, derivados do razão (late-bound na factory). */
  setIssRetidoPendencias(fn: IssRetidoContabilService['pendenciasDe']): void {
    this.issRetidoPendencias = fn;
  }

  private issRetidoAliquota: Pick<IssRetidoAliquotaService, 'divergencias' | 'exigirLiberacao'> | null = null;

  /** RETENCOES-FONTE item 25 (P2) — conferência da alíquota do ISS retido contra a do Simples (late-bound na factory). */
  setIssRetidoAliquota(svc: Pick<IssRetidoAliquotaService, 'divergencias' | 'exigirLiberacao'>): void {
    this.issRetidoAliquota = svc;
  }

  /** X10a PR-9 (decisão 4) — o handler da falha de comunicação para o `enviarTentativa` (o reenvio do ciclo também usa). */
  contingenciaHandler(): DfeContingenciaHandler | null {
    const c = this.contingencia;
    return c ? (scope, doc, port, input) => c.aoFalharComunicacao(scope, doc, port, input) : null;
  }

  /** X10a PR-8 (E-3) — o CSC da unidade para o QR Code v2 da NFC-e; sem resolvedor ou sem cadastro ⇒ `undefined`. */
  async cscDaUnidade(scope: AccountingScope, port: DfeEmissorPort, kind: FiscalDocumentKind, ambiente: DfeAmbiente): Promise<CscDaUnidade | undefined> {
    return this.assinatura ? this.assinatura.cscDaUnidade(scope, port, kind, ambiente) : undefined;
  }

  /** E-6/E-12 — pré-voo da assinatura pela unidade do escopo; sem o resolvedor, adaptador que assina fica SEM_CREDENCIAL. */
  async assinaturaDaUnidade(scope: AccountingScope, port: DfeEmissorPort): Promise<AssinaturaDaUnidade> {
    if (this.assinatura) return this.assinatura.paraUnidade(scope, port);
    return port.capabilities.assinaturaRemota ? { ok: false, motivo: 'SEM_CREDENCIAL' } : { ok: true };
  }

  private async lc116(scope: AccountingScope): Promise<ListaLc116> {
    return listaLc116De(await this.legalParams.fotografia(['LC116_SERVICO']), scopeToday(scope));
  }

  /**
   * GET /api/nfe/dfe/status (item 13). BE-INCR-NFCE (nó X10a, item 5): o estado é POR TIPO em `porTipo`; os campos de
   * topo continuam sendo os da NFS-e, que é o que o FE lê hoje (botão "Emitir NFS-e").
   */
  getStatus(): DfeStatusView & { porTipo: Record<FiscalDocumentKind, DfeStatusView> } {
    const porTipo = Object.fromEntries(
      FISCAL_DOCUMENT_KINDS.map((kind) => [kind, statusView(selectDfeEmissor(process.env, kind))]),
    ) as Record<FiscalDocumentKind, DfeStatusView>;
    return { ...porTipo.NFSE, porTipo };
  }

  /** POST /api/nfe/dfe/preview (item 23) — roda as pré-condições e a montagem SEM persistir nem chamar a porta. */
  async preview(scope: AccountingScope, saleId: string, kind: FiscalDocumentKind): Promise<PreviewResult> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para emitir documento fiscal.');
    }
    try {
      const ambiente = selectDfeEmissor(process.env, kind).ambiente;
      // Review do #913: a prévia só LÊ — a guarda roda sem gravar o custo nem a trilha de bloqueio.
      const assembly =
        kind === 'NFSE' ? await this.assemble(scope, saleId, kind, ambiente, false, 'preview') : await this.assembleNfe(scope, saleId, kind, ambiente, false, 'preview');
      // F-EF-16 a: o tie-out da NFS-e é Σ (vServ − vDescIncond) = crédito 3.1 (a NF-e não destaca — sem a coluna no grupo).
      // Item 25 (P2): a prévia mostra os dois números e a tela pede o motivo; quem barra é o `emit`.
      const divergenciasAliquotaIss = kind === 'NFSE' ? ((await this.issRetidoAliquota?.divergencias(scope, assembly.groups as GrupoNfse[])) ?? []) : [];
      const totalServiceCents = assembly.groups.reduce((sum, g) => sum + g.vServCents - ('vDescIncondCents' in g ? g.vDescIncondCents : 0), 0);
      return {
        ok: true,
        faltantes: [],
        competenciaAlerta: assembly.competenciaAlerta,
        ...('avisos' in assembly && assembly.avisos.length ? { avisos: assembly.avisos } : {}),
        payloads: assembly.groups.map((g) => g.payload),
        ...(divergenciasAliquotaIss.length ? { divergenciasAliquotaIss } : {}),
        tieOut: {
          vServCents: String(totalServiceCents),
          ledgerCents: String(assembly.ledgerCents),
          matches: totalServiceCents === assembly.ledgerCents,
        },
      };
    } catch (error) {
      if (error instanceof ValidationError) {
        const faltantes = Array.isArray((error.details as { faltantes?: string[] } | null)?.faltantes)
          ? ((error.details as { faltantes: string[] }).faltantes)
          : [error.message];
        return {
          ok: false,
          faltantes,
          competenciaAlerta: false,
          payloads: [],
          tieOut: { vServCents: '0', ledgerCents: '0', matches: false },
        };
      }
      throw error;
    }
  }

  /**
   * POST /api/nfe/dfe/documents (itens 14-21) — emite UM `FiscalDocument` por `cTribNac` distinto
   * entre as linhas de serviço da venda (F-DFE-16 b). Todas as pré-condições são checadas ANTES de
   * qualquer tx/porta ser tocada (item 14 — 400 agregado com a lista completa).
   */
  async emit(scope: AccountingScope, saleId: string, kind: FiscalDocumentKind, liberacaoAliquotaIss?: LiberacaoAliquotaIss): Promise<FiscalDocumentView[]> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para emitir documento fiscal.');
    }
    const selection = selectDfeEmissor(process.env, kind);
    const assembly =
      kind === 'NFSE' ? await this.assemble(scope, saleId, kind, selection.ambiente) : await this.assembleNfe(scope, saleId, kind, selection.ambiente);
    if (!selection.enabled) {
      throw new ValidationError(`dfe_disabled: ${selection.reason}`, { faltantes: [selection.reason ?? 'porta desabilitada'] });
    }

    // Item 25 (P2): confere TODAS as notas da venda antes de consumir número ou chamar a porta.
    const liberadas =
      kind === 'NFSE' ? ((await this.issRetidoAliquota?.exigirLiberacao(scope, assembly.groups as GrupoNfse[], liberacaoAliquotaIss)) ?? []) : [];
    const created: FiscalDocumentWithAttempts[] = [];
    for (const group of assembly.groups) {
      const aliquotaIssLiberada = liberadas.find((l) => l.cTribNac === group.cTribNac);
      created.push(await this.createAndSend(scope, selection, kind, { ...assembly, saleId, group, aliquotaIssLiberada }));
    }
    const prazos = await this.fiscalProfileService.resolveForEmission(scope);
    const feriados = await this.feriadosSeContingencia(created); // X10a PR-9: a NFC-e que saiu off-line já tem prazo
    return created.map((d) => this.toView(scope, d, [], prazos, feriados));
  }

  /**
   * BE-INCR-PACOTE-VALIDADE (§5.2 itens 14a e 9.5; F-PV-9 b, 9b a, 9c b, 9d a) — a NFS-e do saldo de pacote
   * VENCIDO, emitida pelo passe do job (não pelo operador), só quando o perfil da unidade é
   * `pacoteFatoGerador = 'CONSUMO'` (em `VENDA` a nota já saiu cheia na venda — P11). Âncora = o lançamento
   * `('sale.package.expired', movementKey)`; `saleId` = a venda de origem mais recente do saldo; `saleKey` =
   * `movementKey` (uma nota por vencimento); `dCompet` = `expiresOn + 1` (F-PV-5 a); `vServCents` = o valor
   * vencido, com tie-out exato contra o crédito 3.4.
   *
   * Desfechos: `not_applicable` (sem perfil, ou perfil ≠ CONSUMO), `exists` (já há documento com este
   * `saleKey` — inclusive em corrida, P2002), `emitted`. Faltante (perfil sem `pacoteCTribNac`, cliente sem
   * CPF/CNPJ, porta desabilitada…) → `PackageExpiryNfsePendingError` com o motivo nomeado: o vencimento e o
   * lançamento FICAM, a nota é efeito posterior, não gate. Risco declarado no BRIEF (PE-4): sem o
   * `pacoteCTribNac` que o contador põe no perfil, nada sai — é o ponto de controle.
   *
   * L1 (dono, 03/10 — letra do §5.2): o re-drive procura documento por `saleKey`; o cancelamento renomeia o
   * `saleKey` (`FiscalDocumentLifecycleService`), então uma nota de vencido CANCELADA é reemitida no tick seguinte.
   */
  async emitPackageExpiry(scope: AccountingScope, movementKey: string): Promise<'emitted' | 'exists' | 'not_applicable'> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para emitir documento fiscal.');
    }
    const fiscalProfile = await this.fiscalProfileService.resolveForEmission(scope);
    if (!fiscalProfile || fiscalProfile.pacoteFatoGerador !== 'CONSUMO') return 'not_applicable';
    if (await this.repo.findBySaleKey(scope, movementKey, 'NFSE')) return 'exists';

    const selection = selectDfeEmissor(process.env, 'NFSE');
    let assembly: Awaited<ReturnType<FiscalDocumentEmissionService['assembleExpiry']>>;
    try {
      assembly = await this.assembleExpiry(scope, movementKey, selection.ambiente);
    } catch (error) {
      if (error instanceof ValidationError) {
        const faltantes = (error.details as { faltantes?: string[] } | null)?.faltantes;
        throw new PackageExpiryNfsePendingError(movementKey, Array.isArray(faltantes) ? faltantes : [error.message]);
      }
      throw error;
    }
    try {
      await this.createAndSend(scope, selection, 'NFSE', assembly);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return 'exists';
      throw error;
    }
    return 'emitted';
  }

  /**
   * BE-INCR-DFE-EVENTOS (nó X11, item 11) — cria o documento SUBSTITUTO pelo MESMO caminho da emissão (`createAndSend`:
   * SENT + tentativa 1 + `dfe.emitted` na tx; numeração NOVA quando local — é outra DPS, RN E0010; porta pós-commit).
   * `saleKey` temporária `subst:<originalId>:<saleId>` (F-EVT-3 a): o `@@unique` fecha a corrida de dois pedidos e a
   * substituta só assume o `saleId` na tx da autorização (item 14). As guardas são de quem chama
   * (`FiscalDocumentLifecycleService.substituir`); aqui só se monta e persiste.
   */
  async createSubstitute(
    scope: AccountingScope,
    original: FiscalDocument,
    args: {
      payload: DpsPayload;
      vServCents: number;
      cnpjEmitente: string;
      partnerAccountRef: string | null;
      subst: { cMotivo: string; xMotivo: string | null };
      aliquotaIssLiberada?: AliquotaIssLiberada;
    },
  ): Promise<FiscalDocumentWithAttempts> {
    const selection = selectDfeEmissor(process.env, original.kind as FiscalDocumentKind);
    const { infDPS } = args.payload;
    return this.createAndSend(scope, selection, original.kind as FiscalDocumentKind, {
      saleId: original.saleId,
      saleKey: `subst:${original.id}:${original.saleId}`,
      group: { cTribNac: original.cTribNac, vServCents: args.vServCents, payload: args.payload },
      anchorEntryId: original.anchorEntryId,
      serie: infDPS.serie,
      dCompet: infDPS.dCompet,
      tpRetISSQN: infDPS.valores.trib.tribMun.tpRetISSQN,
      cnpjEmitente: args.cnpjEmitente,
      partnerAccountRef: args.partnerAccountRef,
      substitutes: { documentId: original.id, cMotivo: args.subst.cMotivo, xMotivo: args.subst.xMotivo },
      aliquotaIssLiberada: args.aliquotaIssLiberada,
    });
  }

  /**
   * Cria o documento em SENT + tentativa 1 + `dfe.emitted` numa tx e chama a porta PÓS-COMMIT (extraído do
   * laço de `emit`, sem mudança de comportamento, para servir também a `emitPackageExpiry`).
   */
  private async createAndSend(
    scope: AccountingScope,
    selection: ReturnType<typeof selectDfeEmissor>,
    kind: FiscalDocumentKind,
    args: {
      saleId: string;
      saleKey?: string;
      group: { cTribNac: string; vServCents: number; payload: DpsPayload | NfePayloadSemNumeracao };
      anchorEntryId: string;
      serie: number;
      dCompet: string;
      tpRetISSQN: number;
      cnpjEmitente: string;
      partnerAccountRef: string | null;
      /** BE-INCR-DFE-EVENTOS (item 11) — só no documento substituto. */
      substitutes?: { documentId: string; cMotivo: string; xMotivo: string | null };
      /** RETENCOES-FONTE item 25 (P2) — alíquota divergente liberada com motivo: vai à trilha na tx da nota. */
      aliquotaIssLiberada?: AliquotaIssLiberada;
    },
  ): Promise<FiscalDocumentWithAttempts> {
    const { group } = args;
    // F-PSC-5 a (E-6): o pré-voo da assinatura roda ANTES da tx que consome o número. Sem credencial ou com o certificado
    // vencido ⇒ 400; token vencido ⇒ a nota nasce PENDING_SIGNATURE sem número (E-13, F-PSC-6 a).
    // X10a PR-8: o que o adaptador não consegue enviar na UF/ambiente do emitente (webservice, URL do QR Code) também
    // barra aqui, antes do número.
    if (kind !== 'NFSE' && selection.port.faltantesDoEnvio) {
      const faltantes = selection.port.faltantesDoEnvio(kind, String((group.payload as NfePayloadSemNumeracao).infNFe.ide.cUF), selection.ambiente as DfeAmbiente);
      if (faltantes.length) throw new ValidationError(`emissao_bloqueada: ${faltantes.length} pendência(s) — ver 'faltantes'.`, { faltantes });
    }
    const assinatura = await this.assinaturaDaUnidade(scope, selection.port);
    if (!assinatura.ok && (assinatura.motivo !== 'TOKEN_EXPIRADO' || kind === 'NFSE')) throw bloqueioDaAssinatura(assinatura);
    const aguardaAssinatura = !assinatura.ok;
    // X10a PR-9 (E-9, decisão 8): com a unidade em contingência no ambiente, a NFC-e sai off-line direto (tpEmis=9).
    const contingenciaAtiva = kind === 'NFCE' && selection.port.capabilities.contingenciaOffline === true && this.contingencia !== null;
    let offline = false;
    const doc = await this.repo.runTransaction(async (tx) => {
      // X11 review M1: a original é relida DENTRO da tx do insert — gate autoritativo (E0046: cancelada não substitui).
      if (args.substitutes) {
        const original = await this.repo.findById(scope, args.substitutes.documentId, tx);
        if (!original || !AUTHORIZED_STATUSES.includes(original.status as FiscalDocumentStatus)) {
          throw new ConflictError('dfe_status_invalido: a original deixou de estar autorizada antes da substituição (E0046).', 'DFE_STATUS_INVALIDO');
        }
      }
      let numero: bigint | null = null;
      if (!selection.port.capabilities.numbersDps && !aguardaAssinatura) {
        // BE-INCR-NFCE item 23 (F-NFCE-4 a): NF-e/NFC-e numeram por ambiente; a NFS-e segue sem ('' — lacuna no GAP-MAP).
        numero = await this.repo.nextNumber(scope, kind, kind === 'NFSE' ? '' : (selection.ambiente as DfeAmbiente), args.serie, tx);
      }
      let payload: DpsPayload | DpsManualPayload | NfePayloadSemNumeracao;
      if (kind !== 'NFSE') {
        // BE-INCR-NFCE item 21: chave de acesso montada aqui, com o número da tx, só quando o Luminaris numera.
        let semNumero = group.payload as NfePayloadSemNumeracao;
        const estado = numero != null && contingenciaAtiva ? await this.contingencia!.estadoAtivo(scope, selection.ambiente as DfeAmbiente, tx) : null;
        if (estado) {
          semNumero = this.contingencia!.paraContingencia(scope, estado, semNumero);
          offline = true;
        }
        payload =
          numero != null
            ? NfePayloadSchema.parse(numerarNfe(semNumero, Number(numero), gerarCnf(Number(numero))))
            : NfePayloadSemNumeracaoSchema.parse(semNumero);
        if (payload.infNFe.ide.tpAmb !== tpAmbFor(selection.ambiente as DfeAmbiente)) {
          throw new Error(`dfe_tpamb_invariant: NF-e com tpAmb=${payload.infNFe.ide.tpAmb} num documento de ${selection.ambiente}.`);
        }
      } else if (selection.port.capabilities.numbersDps) {
        // BE-INCR-DFE-MANUAL (item 8, F-MAN-4 a): quem numera é o adaptador/portal — a DPS sai SEM id/serie/nDPS.
        payload = DpsManualPayloadSchema.parse(toManualDps(group.payload as DpsPayload));
        assertTpAmb(payload, selection.ambiente as DfeAmbiente);
      } else {
        const numerada = { ...(group.payload as DpsPayload) };
        if (numero != null) {
          numerada.infDPS = { ...numerada.infDPS, nDPS: Number(numero), id: numerada.infDPS.id.slice(0, -15) + String(numero).padStart(15, '0') };
        }
        payload = DpsPayloadSchema.parse(numerada); // valida ANTES de persistir (payload inválido = bug nosso, não 400)
        assertTpAmb(payload, selection.ambiente as DfeAmbiente);
      }
      const createdDoc = await this.repo.createSent(
        scope,
        {
          kind,
          saleId: args.saleId,
          ...(args.saleKey ? { saleKey: args.saleKey } : {}),
          cTribNac: group.cTribNac,
          anchorEntryId: args.anchorEntryId,
          ambiente: selection.ambiente as DfeAmbiente,
          partner: selection.port.name,
          serie: args.serie,
          numero,
          dCompet: args.dCompet,
          vServCents: BigInt(group.vServCents),
          // F-EF-16 a (reabre F-DFE-15 a): a coluna reservada recebe o desconto destacado no payload.
          vDescIncondCents: decimalTextToScaled(('infDPS' in payload ? payload.infDPS.valores.vDescCondIncond?.vDescIncond : undefined) ?? '0', 2),
          tpRetISSQN: args.tpRetISSQN,
          payloadJson: JSON.stringify(payload),
          certFingerprintSha256: assinatura.ok ? impressaoDigitalDaAssinatura(assinatura.assinatura) : null,
          ...(aguardaAssinatura ? { initialStatus: 'PENDING_SIGNATURE' as const } : offline ? { initialStatus: 'CONTINGENCY' as const } : {}),
          ...(args.substitutes
            ? {
                substitutesDocumentId: args.substitutes.documentId,
                substMotivo: args.substitutes.cMotivo,
                substReason: args.substitutes.xMotivo,
              }
            : {}),
        },
        tx,
      );
      if (args.aliquotaIssLiberada) await this.auditService.append(tx, scope, eventoAliquotaLiberada(scope, createdDoc.id, 1, args.aliquotaIssLiberada));
      // `dfe.emitted` registra o ENVIO: a nota que espera a assinatura o ganha quando sair (reenviar / callback OAuth).
      if (aguardaAssinatura) return createdDoc;
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: DFE_EMITTED_EVENT,
        targetType: 'fiscal_document',
        targetId: createdDoc.id,
        payload: {
          documentId: createdDoc.id,
          kind,
          attemptNo: 1,
          ref: attemptRef(createdDoc.id, 1),
          vServCents: String(group.vServCents),
          ambiente: selection.ambiente ?? '',
        },
      });
      return createdDoc;
    });

    if (aguardaAssinatura) return doc;
    // Pós-commit (mesma regra do AccountingSyncPort): chama a porta fora da tx.
    const payload: unknown = JSON.parse(doc.attempts[0].payloadJson);
    const csc = await this.cscDaUnidade(scope, selection.port, kind, selection.ambiente as DfeAmbiente);
    if (offline) {
      // E-9: nada vai à SEFAZ agora — o DANFE sai com o QR Code off-line e o job transmite (decisão 7).
      if (assinatura.ok && assinatura.assinatura) {
        await this.contingencia!.gerarSupl(scope, doc.id, selection.port, payload as NfePayload, {
          ambiente: selection.ambiente as DfeAmbiente,
          assinatura: assinatura.assinatura,
          payload,
          ...(csc ? { csc } : {}),
        });
      }
      return (await this.repo.findById(scope, doc.id)) ?? doc;
    }
    await enviarTentativa(
      this.repo,
      this.resultApplier,
      scope,
      doc,
      selection.port,
      {
        kind,
        ref: attemptRef(doc.id, 1),
        ambiente: selection.ambiente as DfeAmbiente,
        cnpjEmitente: args.cnpjEmitente,
        partnerAccountRef: args.partnerAccountRef,
        payload: payload as EmitirInput['payload'],
        ...(assinatura.ok && assinatura.assinatura
          ? { ctx: { ambiente: selection.ambiente as DfeAmbiente, assinatura: assinatura.assinatura, payload, ...(csc ? { csc } : {}) } }
          : {}),
      },
      'dfe_emitir_failed',
      this.contingenciaHandler(),
    );
    // Só o adaptador síncrono / do PSC muda o documento no envio (applyResult, PENDING_SIGNATURE): relê para a view.
    const { capabilities } = selection.port;
    return capabilities.resultadoSincrono || capabilities.assinaturaRemota ? ((await this.repo.findById(scope, doc.id)) ?? doc) : doc;
  }

  /**
   * GET /api/nfe/dfe/documents?unitId&saleId?&status?&pendencias? (item 38). Exige pelo menos um
   * de `saleId`/`status` — o repositório não expõe um "listar tudo" e um dump sem filtro não está
   * no contrato do BRIEF. `pendencias=true` (item 30) filtra por CIMA de um dos dois, nunca
   * sozinho — não vira um "listar tudo com pendência" que o repositório não sabe fazer.
   * `status` some `saleId`: filtra a lista da venda em memória (a lista de uma venda é sempre
   * pequena — N documentos, um por `cTribNac`); sem `saleId`, delega a `listByStatus`.
   */
  async list(scope: AccountingScope, filter: { saleId?: string; status?: FiscalDocumentStatus; pendencias?: boolean }): Promise<FiscalDocumentView[]> {
    if (!this.policy.canReadFiscalDocument(scope)) throw new ForbiddenError('Você não tem permissão para ler documentos fiscais.');
    let views: FiscalDocumentView[];
    if (filter.saleId) {
      const rows = await this.repo.listBySale(scope, filter.saleId);
      const target = filter.status ? rows.filter((r) => r.status === filter.status) : rows;
      // `rows` (não filtrado) já é o conjunto de irmãos completo desta venda — evita um 2º round-trip.
      views = await this.attachPendencias(scope, target, new Map([[filter.saleId, rows]]));
    } else if (filter.status) {
      const rows = await this.repo.listByStatus(scope, filter.status);
      views = await this.attachPendencias(scope, rows.map((r) => ({ ...r, attempts: [] })));
    } else {
      throw new ValidationError('Informe ao menos um filtro: saleId ou status.', { faltantes: ['saleId ou status'] });
    }
    return filter.pendencias ? views.filter((v) => v.pendencias.length > 0) : views;
  }

  /**
   * GET …/documents/:id/ficha (BE-INCR-DFE-MANUAL item 14) — a DPS da tentativa corrente, CRUA (sem máscara, vírgula
   * decimal ou ordem das etapas do portal: isso é da tela, FE-INCR-DFE). Contém dado do tomador: só com
   * `canReadFiscalDocument`, nunca em audit.
   */
  async ficha(scope: AccountingScope, id: string): Promise<{ documentId: string; status: string; currentAttemptNo: number; payload: unknown }> {
    if (!this.policy.canReadFiscalDocument(scope)) throw new ForbiddenError('Você não tem permissão para ler documentos fiscais.');
    const doc = await this.repo.findById(scope, id);
    if (!doc) throw new NotFoundError(`Documento fiscal '${id}' não encontrado.`);
    const attempt = doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo);
    if (!attempt) throw new Error(`fiscal_document_attempt_not_found: ${doc.id}:${doc.currentAttemptNo}`);
    return { documentId: doc.id, status: doc.status, currentAttemptNo: doc.currentAttemptNo, payload: JSON.parse(attempt.payloadJson) };
  }

  async getById(scope: AccountingScope, id: string): Promise<FiscalDocumentView> {
    if (!this.policy.canReadFiscalDocument(scope)) throw new ForbiddenError('Você não tem permissão para ler documentos fiscais.');
    const row = await this.repo.findById(scope, id);
    if (!row) throw new NotFoundError(`Documento fiscal '${id}' não encontrado.`);
    const [view] = await this.attachPendencias(scope, [row]);
    return view;
  }

  /**
   * BE-INCR-DFE (item 30) — pendências que exigem ação humana: venda cancelada/devolvida com
   * documento AUTHORIZED ainda vivo (`sale_cancelled_with_live_document`), ou documento CANCELLED
   * sem substituto vivo no mesmo `cTribNac` (`cancelled_without_replacement`). Nada é resolvido
   * automaticamente — só sinalizado (item 30: "nada automático").
   */
  private async attachPendencias(
    scope: AccountingScope,
    docs: FiscalDocumentWithAttempts[],
    siblingsSeed?: Map<string, FiscalDocument[]>,
  ): Promise<FiscalDocumentView[]> {
    const dynamicTableRepo = getFactory().getDynamicTableRepository();
    const salesTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'sales');
    const saleStatusCache = new Map<string, string | undefined>();
    const siblingsCache = new Map<string, FiscalDocument[]>(siblingsSeed ?? []);
    // BE-INCR-DFE-EVENTOS (item 3): os prazos do município vêm do perfil da unidade (F-EVT-1 a).
    const prazos = docs.length ? await this.fiscalProfileService.resolveForEmission(scope) : null;
    // X10a PR-9: a órfã que o job não resolveu vira pendência; o prazo da NFC-e off-line usa os feriados nacionais.
    const orfas = this.contingencia ? await this.contingencia.pendenciasDe(scope, docs.map((d) => d.id)) : new Map<string, string[]>();
    const issRetido = this.issRetidoPendencias ? await this.issRetidoPendencias(scope, docs) : new Map<string, string[]>();
    const feriados = await this.feriadosSeContingencia(docs);
    const views: FiscalDocumentView[] = [];
    const agora = new Date();
    for (const doc of docs) {
      if (!saleStatusCache.has(doc.saleId)) {
        const row = salesTable ? await dynamicTableRepo.findDataById(doc.saleId) : null;
        saleStatusCache.set(doc.saleId, (row?.data as Record<string, unknown> | undefined)?.status as string | undefined);
      }
      if (!siblingsCache.has(doc.saleId)) {
        siblingsCache.set(doc.saleId, await this.repo.listBySale(scope, doc.saleId));
      }
      const saleStatus = saleStatusCache.get(doc.saleId);
      const siblings = siblingsCache.get(doc.saleId)!;
      const pendencias: string[] = [];
      // BE-INCR-DFE-MANUAL F-MAN-2 (c): a nota divergente também é nota viva no ambiente nacional.
      if ((saleStatus === 'Cancelled' || saleStatus === 'Returned') && AUTHORIZED_STATUSES.includes(doc.status as FiscalDocumentStatus)) {
        pendencias.push('sale_cancelled_with_live_document');
      }
      // F-MAN-2 (c) efeito 4 + F-MAN-2b (b): a releitura achou divergência — só sai cancelando e reemitindo.
      if (doc.status === 'AUTHORIZED_DIVERGENT') {
        pendencias.push('releitura_divergente');
      }
      if (doc.status === 'CANCELLED') {
        const hasReplacement = siblings.some((d) => d.id !== doc.id && d.cTribNac === doc.cTribNac && d.status !== 'CANCELLED' && d.status !== 'REJECTED');
        // BE-INCR-DFE-EVENTOS PR-2 (item 18; Q2): o fisco registrou um e105102 cuja substituta o Luminaris não conhece —
        // a substituta existe, fora daqui; a pendência é essa, não "cancelada sem substituta".
        const substituidaFora = doc.cancelEvento === 'e105102' && !doc.substitutedByDocumentId;
        if (substituidaFora) pendencias.push('substituida_fora_do_luminaris');
        else if (!hasReplacement) pendencias.push('cancelled_without_replacement');
        // BE-INCR-DFE-EVENTOS item 14 / F-EVT-6 (a): o fisco autorizou a substituta de uma nota que o Luminaris já tinha
        // como cancelada pelo emitente (cancelMotivo do e101101 gravado) — o registro local está errado ou é de outra nota.
        if (doc.substitutedByDocumentId && doc.cancelMotivo != null) pendencias.push('substituicao_sobre_cancelada');
      }
      // BE-INCR-DFE-EVENTOS item 15: a substituta foi rejeitada e a original segue viva — o operador reenvia a substituta
      // (o reenvio recoloca o grupo subst, review B1).
      if (AUTHORIZED_STATUSES.includes(doc.status as FiscalDocumentStatus)) {
        const substituta = siblings.find((d) => d.substitutesDocumentId === doc.id);
        if (substituta?.status === 'REJECTED') pendencias.push('substituicao_rejeitada');
        // BE-INCR-DFE-EVENTOS PR-2 (item 19; Q1): o cancelamento pedido está em voo há 24 h ou mais, sem evento.
        if (cancelamentoSemResposta(doc.cancelRequestedAt, agora)) pendencias.push('cancelamento_sem_resposta');
      }
      // BE-INCR-DFE-EVENTOS PR-3 (item 20): a análise fiscal do cancelamento (e101103) espera o e105104 / e105105.
      if (doc.status === 'CANCEL_ANALYSIS') pendencias.push('cancelamento_em_analise');
      pendencias.push(...(orfas.get(doc.id) ?? []), ...(issRetido.get(doc.id) ?? []));
      views.push(this.toView(scope, doc, pendencias, prazos, feriados));
    }
    return views;
  }

  /**
   * BE-INCR-DFE (nó X10b, PR-3, item 26) — remonta o payload de UM grupo (`cTribNac`) já existente,
   * para o reenvio de um documento `REJECTED`. Roda as MESMAS pré-condições da emissão original
   * ("payload remontado (perfil/venda corrigidos)" — se o operador corrigiu o perfil fiscal ou a
   * venda desde a rejeição, a remontagem reflete a correção). É `FiscalDocumentLifecycleService`
   * (PR-3) quem chama isto e decide o que fazer com o resultado (nova tentativa, não um novo
   * documento) — este serviço só sabe montar payload, nunca decide sobre `status`/tentativas.
   */
  async reassembleGroupForReenvio(
    scope: AccountingScope,
    saleId: string,
    kind: FiscalDocumentKind,
    cTribNac: string,
    ambiente: DfeAmbiente,
    saleKey?: string,
    liberacaoAliquotaIss?: LiberacaoAliquotaIss,
  ): Promise<{ vServCents: number; payload: DpsPayload; cnpjEmitente: string; partnerAccountRef: string | null; aliquotaIssLiberada?: AliquotaIssLiberada }> {
    // BE-INCR-PACOTE-VALIDADE (L2, dono 03/10): a nota de saldo vencido (saleKey = chave do movimento) remonta
    // pelo vencimento, nunca pela venda de origem (que é 100% pacote e recusaria em CONSUMO).
    if (saleKey && parseExpiryMovementKey(saleKey)) {
      const expiry = await this.assembleExpiry(scope, saleKey, ambiente);
      if (expiry.group.cTribNac !== cTribNac) {
        throw new ValidationError(
          `emissao_bloqueada: o cTribNac do pacote no perfil mudou desde a emissão original ('${cTribNac}' → '${expiry.group.cTribNac}').`,
          { faltantes: [`cTribNac '${cTribNac}' ausente na remontagem`] },
        );
      }
      return { ...expiry.group, cnpjEmitente: expiry.cnpjEmitente, partnerAccountRef: expiry.partnerAccountRef };
    }
    const assembly = await this.assemble(scope, saleId, kind, ambiente, true);
    const group = assembly.groups.find((g) => g.cTribNac === cTribNac);
    if (!group) {
      throw new ValidationError(
        `emissao_bloqueada: grupo cTribNac '${cTribNac}' não existe mais na montagem atual da venda (linhas de serviço mudaram desde a emissão original?).`,
        { faltantes: [`cTribNac '${cTribNac}' ausente na remontagem`] },
      );
    }
    // Item 25 (P2): a nota remontada passa pela mesma conferência; a liberação de uma tentativa não vale para a seguinte.
    const [aliquotaIssLiberada] = (await this.issRetidoAliquota?.exigirLiberacao(scope, [group], liberacaoAliquotaIss)) ?? [];
    return { ...group, cnpjEmitente: assembly.cnpjEmitente, partnerAccountRef: assembly.partnerAccountRef, aliquotaIssLiberada };
  }

  /**
   * BE-INCR-NFCE (nó X10a, PR-4; EMENDA-3 F-NFCE-E3-2 a) — remonta a NF-e/NFC-e de um documento `REJECTED` para o reenvio,
   * pelas MESMAS pré-condições da emissão (`assembleNfe`), menos a de "documento vivo já existe" (o vivo é o próprio
   * rejeitado). Devolve SEM numeração: quem numera é o `reenviar`, com o número do documento (a nota rejeitada é
   * descartada e "pode ser corrigida e novamente transmitida", MOC VG §5.1.6 — `[VG-REJ-DESCARTADA]`). O `dhEmi` é o do
   * reenvio (F-NFCE-6 a; na NFC-e a SEFAZ rejeita atraso > 5 min, B09-40 rej. 704).
   */
  async reassembleNfeForReenvio(
    scope: AccountingScope,
    saleId: string,
    kind: 'NFE' | 'NFCE',
    ambiente: DfeAmbiente,
  ): Promise<{ vServCents: number; payload: NfePayloadSemNumeracao; cnpjEmitente: string; partnerAccountRef: string | null }> {
    const assembly = await this.assembleNfe(scope, saleId, kind, ambiente, true);
    return { ...assembly.groups[0], cnpjEmitente: assembly.cnpjEmitente, partnerAccountRef: assembly.partnerAccountRef };
  }

  // ---- Montagem interna (itens 14-19) — compartilhada por preview e emit ----

  private async assemble(
    scope: AccountingScope,
    saleId: string,
    kind: FiscalDocumentKind,
    ambiente: DfeAmbiente | null,
    reenvio = false,
    /** EFICIENCIA-FISCAL PR-1: 'preview' roda a guarda fiscal sem efeito (sem gravar custo nem trilha); 'emit' com. */
    guardMode: 'preview' | 'emit' = 'emit',
  ): Promise<{
    groups: Array<{ cTribNac: string; vServCents: number; vDescIncondCents: number; payload: DpsPayload }>;
    ledgerCents: number;
    anchorEntryId: string;
    serie: number;
    dCompet: string;
    tpRetISSQN: number;
    cnpjEmitente: string;
    partnerAccountRef: string | null;
    competenciaAlerta: boolean;
  }> {
    if (kind !== 'NFSE') {
      // BE-INCR-NFCE: NF-e/NFC-e montam por `assembleNfe` (emissão, prévia e, desde o PR-4, o reenvio) — chegar aqui é bug.
      throw new Error(`dfe_assemble_kind_invariant: a montagem da DPS recebeu ${kind}.`);
    }

    const faltantes: string[] = [];
    const lc116 = await this.lc116(scope);

    // (i) venda existe e está Finalized; (ii) kind ≠ Empty, all-Package só se pacoteFatoGerador='VENDA'.
    const dynamicTableRepo = getFactory().getDynamicTableRepository();
    const salesTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'sales');
    const saleRow = salesTable ? await dynamicTableRepo.findDataById(saleId) : null;
    const validSale = saleRow && salesTable && (await dynamicTableRepo.existsByIdInTable(saleId, salesTable.id));
    const saleData = (validSale ? saleRow!.data : {}) as Record<string, unknown>;
    if (!validSale) {
      faltantes.push(`venda '${saleId}' não encontrada neste escopo`);
    } else if (saleData.status !== 'Finalized') {
      faltantes.push(`venda '${saleId}' não está Finalizada (status atual: ${String(saleData.status ?? '?')})`);
    }

    const saleInfo = validSale ? await loadSalePackageInfo(scope.ownerUserId, saleId) : null;
    let pacoteVenda = false;
    if (saleInfo?.kind === 'Empty') {
      faltantes.push('venda sem itens');
    }

    // (iii) perfil da unidade completo.
    const fiscalProfile = await this.fiscalProfileService.resolveForEmission(scope);
    if (!fiscalProfile) {
      faltantes.push('perfil fiscal da unidade não cadastrado (PUT /api/accounting/fiscal-profile)');
    } else if (!fiscalProfile.emissao.completo) {
      faltantes.push(...fiscalProfile.emissao.faltantes.map((f) => `perfil fiscal da unidade: falta '${f}'`));
    }

    const dCompet = typeof saleData.date === 'string' ? saleData.date.slice(0, 10) : '';
    let anchorSourceType: 'sale.finalized' | 'sale.package.sold' = 'sale.finalized';
    if (saleInfo?.kind === 'Package') {
      if (fiscalProfile?.pacoteFatoGerador !== 'VENDA') {
        faltantes.push("venda 100% pacote: emissão só com FiscalProfile.pacoteFatoGerador = 'VENDA' (pacote emite no consumo por padrão)");
      } else {
        // BE-INCR-PACOTE-VALIDADE 13a (F-PV-9b a, confirmado na 2ª rodada de 02/10): o cTribNac do pacote vem
        // do perfil fiscal da unidade (`pacoteCTribNac`, do contador). Sem ele, a recusa continua — nomeada.
        faltantes.push(...this.pacoteCodigoFaltantes(fiscalProfile, lc116, dCompet));
        pacoteVenda = true;
        anchorSourceType = 'sale.package.sold';
      }
    }

    // (iv) linhas de serviço da venda + ServiceFiscalProfile de cada uma.
    const serviceLines = validSale && !pacoteVenda ? await loadSaleServiceLines(scope.ownerUserId, saleId) : [];
    if (!pacoteVenda && validSale && saleInfo?.kind !== 'Empty' && serviceLines.length === 0 && kind === 'NFSE') {
      faltantes.push('venda sem linhas de serviço (nenhum item Service) — NFS-e exige ao menos uma');
    }
    const semIbsCbs = new Set<string>(); // um faltante por cTribNac, não por linha
    const profileByServiceRef = new Map<string, ServiceFiscalProfileView>();
    for (const line of serviceLines) {
      if (profileByServiceRef.has(line.serviceRef)) continue;
      try {
        const profile = await this.serviceFiscalProfileService.resolveForEmission(scope, line.serviceRef);
        profileByServiceRef.set(line.serviceRef, profile);
        if (fiscalProfile?.ibsCbsInformar && !profile.cNBS) {
          faltantes.push(`serviço '${line.serviceRef}': falta cNBS (obrigatório com ibsCbsInformar, E0322)`);
        }
        const faltaIbsCbs = fiscalProfile && this.faltaIbsCbsSimples(fiscalProfile, profile.cTribNac, dCompet);
        if (faltaIbsCbs) semIbsCbs.add(faltaIbsCbs);
        if (!findLc116(profile.cTribNac, lc116)) {
          faltantes.push(`serviço '${line.serviceRef}': cTribNac '${profile.cTribNac}' não consta da lista nacional (LC 116)`);
        }
      } catch {
        faltantes.push(`serviço '${line.serviceRef}' sem perfil fiscal (PUT /api/accounting/service-fiscal-profiles/${line.serviceRef})`);
      }
    }

    faltantes.push(...semIbsCbs);

    // (v) tomador: customerId obrigatório com taxId válido por DV (F-DFE-7 b).
    let tomador: TomadorDaNota | null = null;
    const customerId = typeof saleData.customerId === 'string' ? saleData.customerId : '';
    if (validSale) {
      if (!customerId) {
        faltantes.push('venda sem cliente vinculado — vincule um cliente ou cadastre o documento do cliente (F-DFE-7 b)');
      } else {
        const customersTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'customers');
        const customerRow = customersTable ? await dynamicTableRepo.findDataById(customerId) : null;
        const customerData = (customerRow?.data ?? {}) as Record<string, unknown>;
        const rawTaxId = String(customerData.taxId ?? '');
        const classification = this.classifyTaxId(rawTaxId);
        if (!classification) {
          faltantes.push(`cliente '${customerId}': taxId ausente ou inválido por dígito verificador`);
        } else {
          tomador = {
            ...classification,
            xNome: String(customerData.name ?? saleData.simpleCustomerName ?? ''),
          };
          faltantes.push(...this.aplicarRetencaoIss(fiscalProfile, tomador, customerData, saleInfo?.kind === 'Package'));
        }
      }
    }

    // (vi) nenhum documento vivo para (venda, kind, cTribNac) — checado por grupo abaixo.
    const liveDocs = validSale && !reenvio ? await this.repo.findLiveBySale(scope, saleId, kind) : [];

    // (vii) emissaoForaDoMes = BLOQUEAR e competência cruzou o mês.
    const today = scopeToday(scope);
    const competenciaCruzouMes = Boolean(dCompet) && dCompet.slice(0, 7) !== today.slice(0, 7);
    if (fiscalProfile?.emissaoForaDoMes === 'BLOQUEAR' && competenciaCruzouMes) {
      faltantes.push(`competência ${dCompet} fora do mês corrente (${today.slice(0, 7)}) e emissaoForaDoMes=BLOQUEAR`);
    }

    // (viii) porta habilitada.
    const selection = selectDfeEmissor(process.env, kind);
    if (!selection.enabled) {
      faltantes.push(selection.reason ?? 'porta de emissão desabilitada');
    }

    // Emitente: CNPJ da unidade (preset `units`, F-DFE-17 a — já validado por DV/alfanumérico).
    const unitsTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'units');
    const unitRow = unitsTable ? await dynamicTableRepo.findDataById(scope.unitId) : null;
    const unitCnpjRaw = String((unitRow?.data as Record<string, unknown> | undefined)?.cnpj ?? '');
    const unitCnpj = stripCnpjMask(unitCnpjRaw).toUpperCase();
    if (!unitCnpj || !isValidCnpj(unitCnpj)) {
      faltantes.push("CNPJ da unidade ausente ou inválido (cadastre em 'units')");
    }

    // (ix) EFICIENCIA-FISCAL PR-1 item 6: guarda fiscal da venda (piso, rateio, preço = catálogo). Só a venda que vai
    // virar documento passa por aqui — a venda sem nota nunca é barrada (ADR §12).
    if (validSale && !pacoteVenda && saleInfo?.kind !== 'Empty') faltantes.push(...(await this.fiscalGuardFaltantes(scope, saleId, saleData, guardMode)));

    if (faltantes.length > 0) {
      throw new ValidationError(`emissao_bloqueada: ${faltantes.length} pendência(s) — ver 'faltantes'.`, { faltantes });
    }
    if (ambiente === null) {
      // null só com a porta desabilitada, e aí (viii) já agregou o faltante acima: buildPayload nunca vê null.
      throw new Error('dfe_tpamb_invariant: montagem sem ambiente com a porta habilitada.');
    }

    // ---- Montagem (a partir daqui todas as pré-condições passaram) ----
    const anchor = await this.journalEntryRepo.findBySource(scope, anchorSourceType, saleId);
    if (!anchor) {
      throw new ValidationError(`emissao_bloqueada: lançamento âncora '${anchorSourceType}' não encontrado para a venda '${saleId}'.`, {
        faltantes: [`lançamento âncora '${anchorSourceType}' ausente — a venda não foi contabilizada ainda`],
      });
    }
    const ledgerCents = pacoteVenda
      ? await this.sumPostings(scope, anchor.postings, PACKAGE_RECEIVABLE_ACCOUNT, 'debit')
      : await this.sumPostings(scope, anchor.postings, SERVICE_REVENUE_ACCOUNT, 'credit');

    // Agrupa as linhas de serviço por cTribNac (F-DFE-16 b — a DPS é mono-serviço).
    const groupsMap = new Map<string, ServiceLineGroup>();
    const linesForGrouping = pacoteVenda
      ? [{ serviceRef: '', description: String(saleData.description ?? 'Pacote'), quantity: 1, unitPrice: ledgerCents / 100, discountCents: 0 }]
      : serviceLines;
    for (const line of linesForGrouping) {
      const profile = pacoteVenda ? this.pacoteServiceProfile(fiscalProfile!) : profileByServiceRef.get(line.serviceRef)!;
      const cTribNac = profile.cTribNac;
      const existing = groupsMap.get(cTribNac);
      if (existing) {
        existing.lines.push(line);
      } else {
        groupsMap.set(cTribNac, { cTribNac, lines: [line], profile });
      }
    }

    // (vi) revisitado por grupo: nenhum documento vivo já emitido para essa (venda, kind, cTribNac).
    for (const cTribNac of groupsMap.keys()) {
      const clash = liveDocs.find((d) => d.cTribNac === cTribNac);
      if (clash) {
        throw new ValidationError(`emissao_bloqueada: já existe documento vivo (status ${clash.status}) para esta venda/kind/cTribNac.`, {
          faltantes: [`documento vivo já existe para cTribNac '${cTribNac}' (id ${clash.id})`],
        });
      }
    }

    // F-DFE-16 (b): "ordem determinística por cTribNac" — ordena por VALOR, não por ordem de
    // inserção no Map (que seguiria a ordem de retorno do repositório de linhas de venda).
    const orderedGroups = [...groupsMap.values()].sort((a, b) => a.cTribNac.localeCompare(b.cTribNac));
    // EFICIENCIA-FISCAL PR-1 (F-EF-15 a / F-EF-16 a): com desconto INCONDICIONAL por item, o peso do grupo é o líquido
    // (Σ quantidade × preço − desconto) e o desconto do grupo é destacado em `vDescIncond`; `vServ` = parcela do crédito
    // 3.1 + desconto do grupo, então Σ (vServ − vDescIncond) = crédito 3.1 por construção. Venda legada ou CONDITIONAL:
    // peso bruto e nenhum destaque (o condicional não abate a base — LC 87 art. 13 § 1º II "a"; LC 214 art. 12 § 3º).
    const incondicional = saleData.discountKind === 'UNCONDITIONAL';
    const descontoDoGrupo = (g: ServiceLineGroup) => (incondicional ? g.lines.reduce((s, l) => s + (l.discountCents ?? 0), 0) : 0);
    const weights = orderedGroups.map((g) => g.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0) - descontoDoGrupo(g) / 100);
    const shares = splitCents(ledgerCents, weights);

    const fp = fiscalProfile!;
    const linhasIssTransicao = await this.legalParams.fotografia(['ISS_TRANSICAO', 'ISS_LIMITE', 'MARCO_LEGAL']);
    const groups = orderedGroups.map((g, i) => {
      const vDescIncondCents = pacoteVenda ? 0 : descontoDoGrupo(g);
      const vServCents = shares[i] + vDescIncondCents;
      const xDescServ = g.lines.map((l) => `${l.quantity}x ${l.description || l.serviceRef}`).join('; ').slice(0, 1000) || 'Serviço';
      const payload = this.buildPayload({
        fp,
        cnpjEmitente: unitCnpj,
        group: g,
        vServCents,
        vDescIncondCents,
        xDescServ,
        dCompet,
        tomador,
        ambiente,
        linhasIssTransicao,
      });
      return { cTribNac: g.cTribNac, vServCents, vDescIncondCents, payload };
    });

    return {
      groups,
      ledgerCents,
      anchorEntryId: anchor.id,
      serie: fp.dpsSerie,
      dCompet,
      tpRetISSQN: tpRetIssqn(fp.issRetidoTomadorPj, tomador),
      cnpjEmitente: unitCnpj,
      partnerAccountRef: fp.partnerAccountRef,
      competenciaAlerta: competenciaCruzouMes,
    };
  }

  /**
   * BE-INCR-NFCE (nó X10a, Fase C — itens 11, 13–19, 21–22) — pré-condições e montagem da NF-e 55 / NFC-e 65 do Simples.
   * Mesmo contrato de `assemble`: todas as pendências num 400 agregado (`faltantes`) ANTES de tocar a porta; o payload sai
   * SEM numeração (a chave nasce na tx do envio, `createAndSend`, item 21). Só as linhas de PRODUTO (item 13: o serviço
   * segue na NFS-e) e um documento por venda; Σ vProd = crédito 3.3 do `sale.finalized`, exato (item 14, F-DFE-11 a).
   * O regime normal (CRT 3) monta o IBS/CBS (PR-6) e para no ICMS (`CRT3_ICMS_SEM_SPEC`); a NF-e 55 para nos faltantes até haver o código IBGE do município do destinatário
   * (questionário de 26/10, "Recusa nomeada na 55").
   */
  /**
   * EFICIENCIA-FISCAL PR-1 item 6 (ADR D4.2): a guarda fiscal da venda como pendência da emissão — NFS-e e NF-e/NFC-e
   * (onde a Lei 8.137 e a LC 214 art. 7º mordem). Cada BLOCK vira `fiscal_guard: <código> (<base legal>)` no 400
   * `emissao_bloqueada` existente. 'preview' só lê: sem gravar o custo nem a trilha de bloqueio (review do #913).
   */
  private async fiscalGuardFaltantes(scope: AccountingScope, saleId: string, saleData: Record<string, unknown>, guardMode: 'preview' | 'emit'): Promise<string[]> {
    if (!this.fiscalGuard) return [];
    try {
      const emit = guardMode === 'emit';
      const check = await this.fiscalGuard.check(scope, saleId, { forEmission: emit, persistSnapshot: emit, sale: saleData });
      return check.violations.filter((v) => v.severity === 'BLOCK').map((v) => `fiscal_guard: ${v.code} (${v.legalBasis})`);
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e;
      return [`fiscal_guard: ${e.message}`];
    }
  }

  private async assembleNfe(
    scope: AccountingScope,
    saleId: string,
    kind: 'NFE' | 'NFCE',
    ambiente: DfeAmbiente | null,
    reenvio = false,
    /** 'preview' roda a guarda fiscal sem efeito (como na NFS-e); 'emit' com. */
    guardMode: 'preview' | 'emit' = 'emit',
  ): Promise<{
    groups: Array<{ cTribNac: string; vServCents: number; payload: NfePayloadSemNumeracao }>;
    ledgerCents: number;
    anchorEntryId: string;
    serie: number;
    dCompet: string;
    tpRetISSQN: number;
    cnpjEmitente: string;
    partnerAccountRef: string | null;
    competenciaAlerta: boolean;
    avisos: string[];
  }> {
    const faltantes: string[] = [];
    const bloquear = (lista: string[]): never => {
      throw new ValidationError(`emissao_bloqueada: ${lista.length} pendência(s) — ver 'faltantes'.`, { faltantes: lista });
    };
    const dynamicTableRepo = getFactory().getDynamicTableRepository();
    const salesTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'sales');
    const saleRow = salesTable ? await dynamicTableRepo.findDataById(saleId) : null;
    const validSale = saleRow && salesTable && (await dynamicTableRepo.existsByIdInTable(saleId, salesTable.id));
    const saleData = (validSale ? saleRow!.data : {}) as Record<string, unknown>;
    if (!validSale) faltantes.push(`venda '${saleId}' não encontrada neste escopo`);
    else if (saleData.status !== 'Finalized') faltantes.push(`venda '${saleId}' não está Finalizada (status atual: ${String(saleData.status ?? '?')})`);

    // Emitente (C02–C21): perfil da unidade + CNPJ da unidade.
    const fp = await this.fiscalProfileService.resolveForEmission(scope);
    let crt: 1 | 3 | null = null;
    if (!fp) {
      faltantes.push('perfil fiscal da unidade não cadastrado (PUT /api/accounting/fiscal-profile)');
    } else {
      // NF-e/NFC-e do MEI segue fora: até 31/12/2026 ele é dispensado do DF-e de ICMS salvo exigência do Estado com
      // emissor gratuito (Res. CGSN 140 art. 106 § 1º III); desde 01/01/2027 usa preferencialmente a NFF (art. 106-B,
      // red. Res. CGSN 190/2026). A NFS-e do MEI (opSimpNac=2) é a que o F-XP-4 → (b) liberou.
      if (fp.emissao.opSimpNac === 2) {
        faltantes.push('perfil fiscal da unidade: regime MEI — NF-e/NFC-e fora do escopo (Res. CGSN 140 art. 106 § 1º III; art. 106-B NFF desde 2027)' + conferirRegimeHerdado('MEI', fp.emissao.regimeHerdado));
      }
      const campos: Array<[string, unknown]> = [
        ['codMun', fp.codMun], // C10/B12
        ['inscricaoEstadual', fp.inscricaoEstadual], // C17 (item 8)
        ['razaoSocial', fp.razaoSocial], // C03
        ['enderLogradouro', fp.enderLogradouro], // C06
        ['enderNumero', fp.enderNumero], // C07
        ['enderBairro', fp.enderBairro], // C09
        ['enderMunicipio', fp.enderMunicipio], // C11
        ['enderCep', fp.enderCep], // C13
      ];
      for (const [campo, valor] of campos) if (!valor) faltantes.push(`perfil fiscal da unidade: falta '${campo}'`);
      crt = crtDoRegime(fp.regimeTributario);
      // PR-6 (item 20; questionário de 27/10, "Só UB; CRT 3 segue recusado"): o IBS/CBS do CRT 3 é montado e validado
      // (`models/nfeIbsCbsMontagem.ts`), mas o ICMS do regime normal não tem alíquota no perfil nem item no BRIEF.
      if (crt === 3) faltantes.push(CRT3_ICMS_SEM_SPEC);
    }

    // Item 19 ([RTC-SIMPLES]): a partir de 01/03/2027 o Simples leva IBS/CBS, ainda não transcrito.
    const today = scopeToday(scope);
    if (crt === 1 && today >= RTC_SIMPLES_DESDE) faltantes.push(RTC_SIMPLES_NAO_TRANSCRITO);

    // Itens 11 e 13: só linhas de produto, cada uma com perfil fiscal compatível com o CRT e o modelo.
    const productLines = validSale ? await loadSaleProductLines(scope.ownerUserId, saleId) : [];
    if (validSale && productLines.length === 0) faltantes.push('venda sem linhas de produto (nenhum item Product) — NF-e/NFC-e exige ao menos uma');
    const perfis = productLines.length ? await this.productFiscalProfileService.resolveForEmission(scope) : [];
    const perfilPorRef = new Map(perfis.map((p) => [p.productRef, p]));
    if (crt !== null) {
      faltantes.push(...faltantesDosItens(kind, crt, productLines.map((l) => l.productRef), perfis));
      // Onda 3.2 fatia 5: CST/cClassTrib do IT 2025.002 vêm das linhas de LegalParameter (fotografia); tabela sem linha ⇒ 400 PARAMETRO_LEGAL_AUSENTE.
      const tabelasIbsCbs = crt === 3 && perfis.length ? tabelasIbsCbsDe(await this.legalParams.fotografia([...TABELAS_IBS_CBS]), today) : null;
      for (const ref of new Set(productLines.map((l) => l.productRef))) {
        const perfil = perfilPorRef.get(ref);
        if (perfil && crt === 3) {
          const r = ibsCbsDoProduto(ref, perfil, kind === 'NFCE' ? 65 : 55, today, tabelasIbsCbs!);
          if ('faltantes' in r) faltantes.push(...r.faltantes);
        }
        if (!perfil || crt !== 1) continue;
        for (const [t, cst] of [['PIS', perfil.cstPis], ['COFINS', perfil.cstCofins]] as const) {
          const r = pisCofinsSimples(t, cst);
          if ('faltante' in r) faltantes.push(`produto ${ref}: ${r.faltante}`);
        }
      }
    }

    // CP-19: nome, código de barras e unidade do cadastro; código e unidade só valem onde o perfil fiscal os deixou vazios.
    const productsTable = productLines.length ? await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'products') : null;
    const doCatalogo = new Map<string, { name: string; cEan: string; uCom: string }>();
    for (const ref of new Set(productLines.map((l) => l.productRef))) {
      const row = productsTable ? await dynamicTableRepo.findDataById(ref) : null;
      const cadastro = (row?.data ?? {}) as Record<string, unknown>;
      const name = String(cadastro.name ?? ref);
      const perfil = perfilPorRef.get(ref);
      if (!perfil) continue; // já nomeado por `faltantesDosItens`
      const { cEan, uCom } = itemDoCatalogo(perfil, cadastro);
      if (uCom === null) faltantes.push(`produto '${name}': unidade de medida ausente ou com mais de 6 caracteres (cadastro do produto ou perfil fiscal)`);
      else doCatalogo.set(ref, { name, cEan, uCom });
    }

    // Item 18: forma de pagamento → tPag.
    const pag = validSale ? tPagDoMetodo(saleData.paymentMethod) : null;
    if (pag && 'faltante' in pag) faltantes.push(pag.faltante);

    // Destinatário: na 55 obrigatório (F-DFE-7 b) e, sem o cMun IBGE do cliente, impossível nesta fatia; na 65, pela A9.
    const customerId = typeof saleData.customerId === 'string' ? saleData.customerId : '';
    let cliente = clienteDaVenda('', '', '');
    if (validSale && customerId) {
      const customersTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'customers');
      const customerRow = customersTable ? await dynamicTableRepo.findDataById(customerId) : null;
      const customerData = (customerRow?.data ?? {}) as Record<string, unknown>;
      cliente = clienteDaVenda(customerId, String(customerData.taxId ?? ''), String(customerData.name ?? saleData.simpleCustomerName ?? ''));
    }
    if (kind === 'NFE') {
      if (cliente.status !== 'valido') faltantes.push('venda sem cliente com CPF/CNPJ válido — a NF-e 55 exige o destinatário (E01; F-DFE-7 b)');
      faltantes.push(
        'NF-e 55: o endereço do destinatário precisa do código IBGE do município (enderDest/cMun, E10), que o cadastro de clientes não tem — lacuna até haver a tabela de municípios',
      );
    }

    // Documento vivo do mesmo tipo para a venda (uma NF-e/NFC-e por venda). No reenvio o vivo é o próprio rejeitado.
    if (validSale && !reenvio) {
      const vivo = (await this.repo.findLiveBySale(scope, saleId, kind))[0];
      if (vivo) faltantes.push(`documento vivo já existe para esta venda/kind (id ${vivo.id}, status ${vivo.status})`);
    }

    const selection = selectDfeEmissor(process.env, kind);
    if (!selection.enabled) faltantes.push(selection.reason ?? 'porta de emissão desabilitada');
    // EN-9: o que falta no certificado da unidade entra na mesma lista, na prévia e na emissão, antes do número.
    let avisos: string[] = [];
    if (selection.port.capabilities.certificadoDaUnidade) {
      const a = await this.assinaturaDaUnidade(scope, selection.port);
      if (a.ok) avisos = a.avisos ?? [];
      else if (a.motivo !== 'CERTIFICADO_A1' || a.indisponivel) throw bloqueioDaAssinatura(a);
      else faltantes.push(...a.faltantes);
    }

    const unitsTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'units');
    const unitRow = unitsTable ? await dynamicTableRepo.findDataById(scope.unitId) : null;
    const unitCnpj = stripCnpjMask(String((unitRow?.data as Record<string, unknown> | undefined)?.cnpj ?? '')).toUpperCase();
    if (!unitCnpj || !isValidCnpj(unitCnpj)) faltantes.push("CNPJ da unidade ausente ou inválido (cadastre em 'units')");

    // EFICIENCIA-FISCAL PR-1 item 6: o produto do combo agora tem documento — a guarda vale aqui também.
    if (validSale && productLines.length > 0) faltantes.push(...(await this.fiscalGuardFaltantes(scope, saleId, saleData, guardMode)));

    if (faltantes.length > 0) bloquear(faltantes);
    if (ambiente === null) throw new Error('dfe_tpamb_invariant: montagem sem ambiente com a porta habilitada.');

    // Item 14: Σ vProd = crédito 3.3 do lançamento da venda, rateado pelas linhas de produto (técnica canônica).
    const anchor = await this.journalEntryRepo.findBySource(scope, 'sale.finalized', saleId);
    if (!anchor) bloquear(["lançamento âncora 'sale.finalized' ausente — a venda não foi contabilizada ainda"]);
    const ledgerCents = await this.sumPostings(scope, anchor!.postings, RESALE_REVENUE_ACCOUNT, 'credit');
    const shares = splitCents(ledgerCents, productLines.map((l) => l.lineReais));

    const profile = fp!;
    const { cUF } = ufDoCodMun(profile.codMun!);
    let dest = null;
    if (kind === 'NFCE') {
      const limites = limitesNfce(await this.legalParams.fotografia(['NFCE_LIMITE']), cUF, today);
      const r = destNfce(ledgerCents, limites, cliente);
      if (r.faltantes.length) bloquear(r.faltantes);
      dest = r.dest;
    }

    const itens: ItemParaMontagem[] = productLines.map((l, i) => {
      const perfil = perfilPorRef.get(l.productRef)!;
      const { name, cEan, uCom } = doCatalogo.get(l.productRef)!;
      return { productRef: l.productRef, xProd: perfil.xProd ?? name, qty: l.quantity, vProdCents: shares[i], perfil: { ...perfil, cEan, uCom } };
    });

    const serie = kind === 'NFCE' ? profile.nfceSerie : profile.nfeSerie;
    const semNumero = montarNfe({
      mod: kind === 'NFCE' ? 65 : 55,
      ambiente,
      serie,
      dhEmi: dhEmiNoFuso(new Date(), scope.timeZone), // F-NFCE-6 a: momento da montagem
      codMun: profile.codMun!,
      crt: crt!,
      emit: {
        cnpj: unitCnpj,
        razaoSocial: profile.razaoSocial!,
        ie: profile.inscricaoEstadual!,
        logradouro: profile.enderLogradouro!,
        numero: profile.enderNumero!,
        complemento: profile.enderComplemento,
        bairro: profile.enderBairro!,
        municipio: profile.enderMunicipio!,
        cep: profile.enderCep!,
      },
      dest,
      itens,
      tPag: (pag as { tPag: string }).tPag,
    });
    // Item 12: as regras da SEFAZ que o cadastro pode violar (ex.: CSOSN × CFOP, rej. 386) voltam como faltantes nomeados.
    const parsed = NfePayloadSemNumeracaoSchema.safeParse(semNumero);
    if (!parsed.success) bloquear(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
    // Grupo UB e totais W03 (NT 2025.002 v1.52), com as tabelas do IT 2025.002 lidas da fotografia (Onda 3.2 fatia 5; antes eram
    // regra do refine do schema). Só aqui, onde a nota é montada: reler payload já emitido não as reaplica.
    const notaUb = parsed.data!.infNFe;
    const tabelasUb = notaUb.det.some((d) => d.imposto.IBSCBS)
      ? tabelasIbsCbsDe(await this.legalParams.fotografia([...TABELAS_IBS_CBS]), notaUb.ide.dhEmi.slice(0, 10))
      : undefined;
    const issuesUb = issuesIbsCbs(notaUb, tabelasUb);
    if (issuesUb.length > 0) bloquear(issuesUb);

    return {
      groups: [{ cTribNac: '', vServCents: ledgerCents, payload: parsed.data! }],
      ledgerCents,
      anchorEntryId: anchor!.id,
      serie,
      dCompet: typeof saleData.date === 'string' ? saleData.date.slice(0, 10) : today,
      tpRetISSQN: 1,
      cnpjEmitente: unitCnpj,
      partnerAccountRef: profile.partnerAccountRef,
      competenciaAlerta: false,
      avisos,
    };
  }

  /**
   * BE-INCR-PACOTE-VALIDADE (13a/14a) — o "perfil de serviço" do pacote, que não tem serviço ligado: códigos do
   * perfil fiscal da UNIDADE (`pacoteCTribNac`/`pacoteCNBS`, do contador) e `cIndOp` = o padrão do salão
   * `030101` (L8, dono 03/10 — o mesmo do caminho pacote VENDA; pendente do contador junto com o PE-5).
   */
  private pacoteServiceProfile(fp: { pacoteCTribNac: string | null; pacoteCNBS: string | null }): ServiceFiscalProfileView {
    return {
      serviceRef: '',
      cTribNac: fp.pacoteCTribNac ?? '',
      cTribNacDescricao: '',
      cTribMun: null,
      cNBS: fp.pacoteCNBS,
      cIndOp: IND_OP_DEFAULT_SALAO,
      cLocPrestacao: null,
      xDescServ: null,
      cClassTrib: null, // IBS-CBS-2027 PR-1: pacote sem serviço ⇒ cClassTrib do perfil (F-IBS-10 a, fallback)
      finalidade: null, // EFICIENCIA-FISCAL PR-5 (item 25): a emissão não lê estes campos
      elegivelHospitalar: false,
      fundamentoHospitalar: null,
      updatedAt: '',
    };
  }

  /** NFS-e do Simples sem o grupo IBS/CBS com competência a partir da data do Ato Conjunto 7/2026. */
  private faltaIbsCbsSimples(fp: FiscalProfileView, cTribNac: string, dCompet: string): string | null {
    return faltanteIbsCbsNfseSimples(fp, fp.emissao.regimeEmpresa, cTribNac, dCompet, fp.emissao.regimeHerdado);
  }

  /** Faltantes dos códigos do pacote no perfil (13a): `pacoteCTribNac` sempre; `pacoteCNBS` com ibsCbsInformar (E0322). */
  private pacoteCodigoFaltantes(fp: FiscalProfileView, lc116: ListaLc116, dCompet: string): string[] {
    const faltantes: string[] = [];
    const faltaIbsCbs = this.faltaIbsCbsSimples(fp, fp.pacoteCTribNac ?? '', dCompet);
    if (faltaIbsCbs) faltantes.push(faltaIbsCbs);
    if (!fp.pacoteCTribNac) {
      faltantes.push("perfil fiscal da unidade: falta 'pacoteCTribNac' (cTribNac do pacote — do contador)");
    } else if (!findLc116(fp.pacoteCTribNac, lc116)) {
      faltantes.push(`perfil fiscal da unidade: pacoteCTribNac '${fp.pacoteCTribNac}' não consta da lista nacional (LC 116)`);
    }
    if (fp.ibsCbsInformar && !fp.pacoteCNBS) {
      faltantes.push("perfil fiscal da unidade: falta 'pacoteCNBS' (obrigatório com ibsCbsInformar, E0322)");
    }
    return faltantes;
  }

  /**
   * BE-INCR-PACOTE-VALIDADE (§5.2 item 14a) — monta a DPS da NFS-e do saldo vencido a partir do que está
   * persistido (movimento `expiry`, lançamento âncora, perfil, cliente, unidade). Mesmas pré-condições de
   * perfil/tomador/emitente/porta da emissão de venda; faltante → `ValidationError` com `faltantes` (o mesmo
   * contrato de `assemble`, que o reenvio já entende). Não confere se o documento já existe: isso é de quem chama.
   */
  private async assembleExpiry(
    scope: AccountingScope,
    movementKey: string,
    ambiente: DfeAmbiente | null,
  ): Promise<{
    saleId: string;
    saleKey: string;
    group: { cTribNac: string; vServCents: number; payload: DpsPayload };
    anchorEntryId: string;
    serie: number;
    dCompet: string;
    tpRetISSQN: number;
    cnpjEmitente: string;
    partnerAccountRef: string | null;
  }> {
    const parsed = parseExpiryMovementKey(movementKey);
    if (!parsed) throw new Error(`assembleExpiry: chave de vencimento inválida '${movementKey}'.`);
    const dCompet = expiryCompetence(parsed.expiresOn);
    const faltantes: string[] = [];
    const lc116 = await this.lc116(scope);

    const fiscalProfile = await this.fiscalProfileService.resolveForEmission(scope);
    if (!fiscalProfile) {
      faltantes.push('perfil fiscal da unidade não cadastrado (PUT /api/accounting/fiscal-profile)');
    } else {
      if (!fiscalProfile.emissao.completo) {
        faltantes.push(...fiscalProfile.emissao.faltantes.map((f) => `perfil fiscal da unidade: falta '${f}'`));
      }
      faltantes.push(...this.pacoteCodigoFaltantes(fiscalProfile, lc116, dCompet));
    }

    const context = await getFactory().getPackageBalanceService().getExpiryContext(scope, movementKey);
    if (!context) throw new Error(`assembleExpiry: movimento de vencimento '${movementKey}' não existe.`);
    if (!context.originSaleId) faltantes.push('saldo sem crédito de origem — sem venda para ancorar a nota');

    // Tomador: o cliente do saldo, com CPF/CNPJ válido por DV (F-DFE-7 b).
    const dynamicTableRepo = getFactory().getDynamicTableRepository();
    const customersTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'customers');
    const customerRow =
      customersTable && (await dynamicTableRepo.existsByIdInTable(context.customerId, customersTable.id))
        ? await dynamicTableRepo.findDataById(context.customerId)
        : null;
    const customerData = (customerRow?.data ?? {}) as Record<string, unknown>;
    const taxId = this.classifyTaxId(String(customerData.taxId ?? ''));
    if (!taxId) faltantes.push(`cliente '${context.customerId}': taxId ausente ou inválido por dígito verificador`);
    const tomador: TomadorDaNota | null = taxId ? { ...taxId, xNome: String(customerData.name ?? '') } : null;
    if (tomador) faltantes.push(...this.aplicarRetencaoIss(fiscalProfile, tomador, customerData, true));

    const today = scopeToday(scope);
    if (fiscalProfile?.emissaoForaDoMes === 'BLOQUEAR' && dCompet.slice(0, 7) !== today.slice(0, 7)) {
      faltantes.push(`competência ${dCompet} fora do mês corrente (${today.slice(0, 7)}) e emissaoForaDoMes=BLOQUEAR`);
    }

    const selection = selectDfeEmissor(process.env, 'NFSE');
    if (!selection.enabled) faltantes.push(selection.reason ?? 'porta de emissão desabilitada');

    const unitsTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'units');
    const unitRow = unitsTable ? await dynamicTableRepo.findDataById(scope.unitId) : null;
    const unitCnpj = stripCnpjMask(String((unitRow?.data as Record<string, unknown> | undefined)?.cnpj ?? '')).toUpperCase();
    if (!unitCnpj || !isValidCnpj(unitCnpj)) faltantes.push("CNPJ da unidade ausente ou inválido (cadastre em 'units')");

    const anchor = await this.journalEntryRepo.findBySource(scope, 'sale.package.expired', movementKey);
    if (!anchor) faltantes.push("lançamento âncora 'sale.package.expired' ausente — o vencimento não foi contabilizado ainda");

    if (faltantes.length > 0) {
      throw new ValidationError(`emissao_bloqueada: ${faltantes.length} pendência(s) — ver 'faltantes'.`, { faltantes });
    }
    if (ambiente === null) throw new Error('dfe_tpamb_invariant: montagem sem ambiente com a porta habilitada.');

    // Tie-out exato (§5.2 14a): o valor da nota É o vencido, e tem de bater com o crédito 3.4 do lançamento.
    const ledgerCents = await this.sumPostings(scope, anchor!.postings, RECEITA_NAO_USO_CODE, 'credit');
    if (ledgerCents !== context.releasedCents) {
      throw new Error(
        `assembleExpiry: tie-out quebrado — vencido ${context.releasedCents} × crédito 3.4 ${ledgerCents} (${movementKey}).`,
      );
    }

    // L7 (dono, 03/10): "Pacote <nome no catálogo> — saldo não utilizado, vencido em <expiresOn>".
    const packagesTable = await dynamicTableRepo.findTableByInternalName(scope.ownerUserId, 'packages');
    const packageRow =
      packagesTable && (await dynamicTableRepo.existsByIdInTable(context.packageId, packagesTable.id))
        ? await dynamicTableRepo.findDataById(context.packageId)
        : null;
    const packageName = String((packageRow?.data as Record<string, unknown> | undefined)?.name ?? '').trim();
    const xDescServ = `${packageName ? `Pacote ${packageName}` : 'Pacote'} — saldo não utilizado, vencido em ${parsed.expiresOn}`;

    const fp = fiscalProfile!;
    const profile = this.pacoteServiceProfile(fp);
    const linhasIssTransicao = await this.legalParams.fotografia(['ISS_TRANSICAO', 'ISS_LIMITE', 'MARCO_LEGAL']);
    const payload = this.buildPayload({
      fp,
      cnpjEmitente: unitCnpj,
      group: { cTribNac: profile.cTribNac, lines: [], profile },
      vServCents: context.releasedCents,
      xDescServ,
      dCompet,
      tomador,
      ambiente,
      linhasIssTransicao,
    });
    return {
      saleId: context.originSaleId!,
      saleKey: movementKey,
      group: { cTribNac: profile.cTribNac, vServCents: context.releasedCents, payload },
      anchorEntryId: anchor!.id,
      serie: fp.dpsSerie,
      dCompet,
      tpRetISSQN: tpRetIssqn(fp.issRetidoTomadorPj, tomador),
      cnpjEmitente: unitCnpj,
      partnerAccountRef: fp.partnerAccountRef,
    };
  }

  /**
   * F-DFE-14 (a) — nota com ISS retido: põe `toma/end` no tomador e devolve o que falta. Sem retenção (perfil desligado ou
   * tomador CPF) não toca em nada. Simples com ISS pelo SN e retenção exige `pAliq` (E0621/E0628).
   * RETENCOES-FONTE item 25: sem as duas contas do ISS retido no perfil, a nota sairia sem ter onde contabilizar o imposto.
   * Nota de pacote (venda ou saldo vencido) com retenção fica bloqueada até o contador definir o mês da dedução (dono, 24/12/2026).
   */
  private aplicarRetencaoIss(
    fp: {
      issRetidoTomadorPj: boolean; issAliquotaBp: number | null; regApTribSN: number | null; emissao: { opSimpNac: number | null };
      issDeducaoAccountId: string | null; issRetidoTomadorAccountId: string | null;
    } | null,
    tomador: TomadorDaNota,
    cliente: Record<string, unknown>,
    notaDePacote: boolean,
  ): string[] {
    if (!fp || tpRetIssqn(fp.issRetidoTomadorPj, tomador) === 1) return [];
    if (notaDePacote) return ['nota de pacote com ISS retido: bloqueada até o contador definir o mês da dedução do imposto'];
    const { end, faltantes } = enderecoDoTomador(cliente);
    if (end) tomador.end = end;
    if (fp.emissao.opSimpNac === 3 && fp.regApTribSN === 1 && !fp.issAliquotaBp) {
      faltantes.push('perfil fiscal da unidade: ISS retido no Simples exige a alíquota do ISS (E0621/E0628)');
    }
    if (!fp.issDeducaoAccountId) faltantes.push("perfil fiscal da unidade: nota com ISS retido exige a conta 'ISS sobre serviços'");
    if (!fp.issRetidoTomadorAccountId) faltantes.push("perfil fiscal da unidade: nota com ISS retido exige a conta 'ISS retido a receber do tomador'");
    return faltantes;
  }

  private buildPayload(args: {
    fp: NonNullable<Awaited<ReturnType<FiscalProfileService['get']>>>;
    cnpjEmitente: string;
    group: ServiceLineGroup;
    vServCents: number;
    /** F-EF-16 a: desconto incondicional destacado do grupo; 0 ⇒ sem o grupo `vDescCondIncond`. */
    vDescIncondCents?: number;
    xDescServ: string;
    dCompet: string;
    tomador: TomadorDaNota | null;
    ambiente: DfeAmbiente;
    /** ISS-TRANSICAO-IBS PR-2 item 8: fotografia de `ISS_TRANSICAO` (fator de 2029–2032) + `ISS_LIMITE` (o fim do ISS, Onda 3.2 #4). */
    linhasIssTransicao: readonly LinhaLegal[];
  }): DpsPayload {
    const { fp, group, vServCents, xDescServ, dCompet, tomador } = args;
    const dhEmi = new Date().toISOString();
    // [140] opSimpNac vem do status de emissão (regime da EMPRESA): MEI = 2 (F-XP-4 → b, dono 29/10/2026). O MEI não
    // informa regApTribSN (E0162), pAliq (E0600) nem pTotTribSN (E0710); regEspTrib = 0 e sem retenção (E0174/E0583)
    // são garantidos pelo status, que recusa o perfil que os contrarie.
    const opSimpNac = fp.emissao.opSimpNac;
    const isMei = opSimpNac === 2;
    const isSimples = opSimpNac === 3;
    const tpRetISSQN = tpRetIssqn(fp.issRetidoTomadorPj, tomador);
    return {
      versao: '1.01',
      infDPS: {
        id: buildDpsId(fp.codMun ?? '0000000', args.cnpjEmitente, fp.dpsSerie, 0), // nDPS real é injetado após nextNumber()
        tpAmb: tpAmbFor(args.ambiente),
        dhEmi,
        verAplic: DPS_VERAPLIC,
        serie: fp.dpsSerie,
        nDPS: 1,
        dCompet,
        tpEmit: 1,
        cLocEmi: fp.codMun ?? '0000000',
        prest: {
          CNPJ: args.cnpjEmitente,
          regTrib: {
            opSimpNac,
            ...(isSimples && fp.regApTribSN ? { regApTribSN: fp.regApTribSN } : {}),
            regEspTrib: fp.regEspTrib,
          },
        },
        toma: tomador
          ? {
              ...(tomador.cnpj ? { CNPJ: tomador.cnpj } : {}),
              ...(tomador.cpf ? { CPF: tomador.cpf } : {}),
              xNome: tomador.xNome || 'Consumidor',
              ...(tomador.end ? { end: tomador.end } : {}),
            }
          : { xNome: 'Consumidor' },
        serv: {
          locPrest: { cLocPrestacao: group.profile.cLocPrestacao ?? fp.codMun ?? '0000000' },
          cServ: {
            cTribNac: group.cTribNac,
            ...(group.profile.cTribMun ? { cTribMun: group.profile.cTribMun } : {}),
            xDescServ,
            ...(group.profile.cNBS ? { cNBS: group.profile.cNBS } : {}),
          },
        },
        valores: {
          vServPrest: { vServ: centsToMoneyString(vServCents) },
          ...(args.vDescIncondCents ? { vDescCondIncond: { vDescIncond: centsToMoneyString(args.vDescIncondCents) } } : {}),
          trib: {
            tribMun: {
              tribISSQN: 1,
              tpRetISSQN,
              // Anexo I v1.01 E0625/E0631: ME/EPP com ISS pelo SN e sem retenção NÃO informa pAliq (município ativo
              // ou não); com retenção é obrigatório (E0621/E0628). Regime normal: issAliquotaBp = município não
              // conveniado (E0619); vazio omite (E0617). Verificação legal 17/10/2026 (verif-2026-10-17-iss-nfse).
              // ISS-TRANSICAO-IBS PR-2 itens 8–9 (F-ISS-1 a; L4): no regime normal o pAliq leva o fator de 2029–2032 na
              // data da 1ª ocorrência = `dCompet` — venda comum e pacote em VENDA: data da venda; pacote em CONSUMO: data
              // da sessão / do vencimento (P-ISS-3, fold de 30/10: LC 214 art. 408 § 4º I; art. 10 §§ 3º–4º). Simples
              // com ISS pelo SN e retenção (regApTribSN 1): o % do Anexo já cai pela tabela — sem fator (não reduz duas
              // vezes). Simples com ISS fora do DAS (regApTribSN 2/3, "ISS pela NFS-e"): o pAliq é a alíquota municipal e
              // leva o fator como no regime normal (dono, chat, 2026-11-06, questionário: "Aplica o fator"; ADCT art. 128).
              ...(fp.issAliquotaBp && !isMei && !(isSimples && fp.regApTribSN === 1 && tpRetISSQN === 1)
                ? {
                    pAliq: bpToPctString(
                      isSimples && fp.regApTribSN === 1
                        ? fp.issAliquotaBp
                        : issAliquotaNaTransicaoBp(fp.issAliquotaBp, fatorReducaoIssBp(args.linhasIssTransicao, dCompet)),
                    ),
                  }
                : {}),
            },
            totTrib: isMei
              ? { indTotTrib: 0 }
              : isSimples
              ? { pTotTribSN: bpToPctString(fp.pTotTribSNCent ?? 0) }
              : {
                  pTotTrib: {
                    pTotTribFed: bpToPctString(fp.pTotTribFedCent ?? 0),
                    pTotTribEst: bpToPctString(fp.pTotTribEstCent ?? 0),
                    pTotTribMun: bpToPctString(fp.pTotTribMunCent ?? 0),
                  },
                },
          },
        },
        // IBS-CBS-2027 PR-1 (BRIEF item 3; F-IBS-10 a): cClassTrib do serviço, com fallback no do perfil.
        ...(!isMei && fp.ibsCbsInformar && fp.ibsCbsCst && (group.profile.cClassTrib ?? fp.ibsCbsClassTrib)
          ? {
              IBSCBS: {
                finNFSe: 0,
                cIndOp: group.profile.cIndOp,
                indDest: 0,
                valores: { trib: { gIBSCBS: { CST: fp.ibsCbsCst, cClassTrib: (group.profile.cClassTrib ?? fp.ibsCbsClassTrib) as string } } },
              },
            }
          : {}),
      },
    } as DpsPayload;
  }

  private classifyTaxId(raw: string): { cnpj?: string; cpf?: string } | null {
    return classifyTaxId(raw); // lib/cnpj — o mesmo critério grava o tomador do subrazão (X14 PR-4, F-PR4-9)
  }

  private async sumPostings(
    scope: AccountingScope,
    postings: Array<{ accountId: string; debitCents: bigint; creditCents: bigint }>,
    accountCode: string,
    side: 'debit' | 'credit',
  ): Promise<number> {
    const account = await this.accountRepo.findByCode(scope, accountCode);
    if (!account) return 0;
    return postings
      .filter((p) => p.accountId === account.id)
      .reduce((sum, p) => sum + centsFromDb(side === 'debit' ? p.debitCents : p.creditCents), 0);
  }

  /** X10a PR-9 — só lê `FERIADO_NACIONAL` quando algum documento é NFC-e de contingência. */
  private async feriadosSeContingencia(docs: FiscalDocumentWithAttempts[]): Promise<Parameters<typeof prazoTransmissao>[1]> {
    return docs.some((d) => contingenciaDoPayload(d) !== null) ? this.legalParams.fotografia(['FERIADO_NACIONAL']) : [];
  }

  private toView(
    scope: AccountingScope,
    doc: FiscalDocumentWithAttempts,
    pendencias: string[] = [],
    prazos: Parameters<typeof janelaEventos>[2] = null,
    feriados: Parameters<typeof prazoTransmissao>[1] = [],
  ): FiscalDocumentView {
    return {
      id: doc.id,
      kind: doc.kind,
      status: doc.status,
      saleId: doc.saleId,
      cTribNac: doc.cTribNac,
      anchorEntryId: doc.anchorEntryId,
      ambiente: doc.ambiente,
      partner: doc.partner,
      partnerRef: doc.partnerRef,
      serie: doc.serie,
      numero: doc.numero == null ? null : String(doc.numero),
      nNFSe: doc.nNFSe,
      chaveOuCodigo: doc.chaveOuCodigo,
      dCompet: doc.dCompet,
      vServCents: String(doc.vServCents),
      tpRetISSQN: doc.tpRetISSQN,
      vIssCents: doc.vIssCents == null ? null : String(doc.vIssCents),
      vIbsCents: doc.vIbsCents == null ? null : String(doc.vIbsCents),
      vCbsCents: doc.vCbsCents == null ? null : String(doc.vCbsCents),
      currentAttemptNo: doc.currentAttemptNo,
      authorizedAt: doc.authorizedAt ? doc.authorizedAt.toISOString() : null,
      cancelledAt: doc.cancelledAt ? doc.cancelledAt.toISOString() : null,
      errors: doc.errorsJson ? JSON.parse(doc.errorsJson) : [],
      sourceDocumentId: doc.sourceDocumentId,
      attempts: doc.attempts.map((a) => ({
        attemptNo: a.attemptNo,
        ref: a.ref,
        sentAt: a.sentAt.toISOString(),
        resultStatus: a.resultStatus,
      })),
      pendencias,
      xmlAttachmentId: doc.xmlAttachmentId ?? null,
      podeBaixarXml: this.policy.canRead(scope),
      pdfAttachmentId: doc.pdfAttachmentId ?? null,
      releitura: readReleitura(doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo)?.resultJson),
      janela: janelaEventos(scope, { kind: doc.kind as DfeKind, nfseDhProc: doc.nfseDhProc ?? null }, prazos),
      substitutesDocumentId: doc.substitutesDocumentId ?? null,
      substitutedByDocumentId: doc.substitutedByDocumentId ?? null,
      substMotivo: doc.substMotivo ?? null,
      contingencia: contingenciaDaView(doc, feriados),
      poll: {
        attempts: doc.pollAttempts ?? 0,
        gaveUpAt: doc.pollGaveUpAt?.toISOString() ?? null,
        lastError: doc.pollLastError ?? null,
        deferredSince: doc.pollDeferredSince?.toISOString() ?? null,
        alertedAt: doc.pollAlertedAt?.toISOString() ?? null,
      },
    };
  }
}

/** X10a PR-9 — `dhEmi`/`dhCont` da tentativa corrente quando ela é NFC-e de contingência (tpEmis=9); senão `null`. */
function contingenciaDoPayload(doc: FiscalDocumentWithAttempts): { dhEmi: string; dhCont: string } | null {
  if (doc.kind !== 'NFCE') return null;
  const json = doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo)?.payloadJson;
  if (!json) return null;
  try {
    const ide = (JSON.parse(json) as { infNFe?: { ide?: { tpEmis?: unknown; dhEmi?: unknown; dhCont?: unknown } } }).infNFe?.ide;
    return ide?.tpEmis === 9 && typeof ide.dhEmi === 'string' && typeof ide.dhCont === 'string' ? { dhEmi: ide.dhEmi, dhCont: ide.dhCont } : null;
  } catch {
    return null; // payload legado/ilegível: a view não quebra
  }
}

/**
 * X10a PR-9 (E-9, F-NFCE-E1-6 b) — o que o DANFE da NFC-e off-line precisa: QR Code e urlChave (null até o PSC assinar),
 * `dhCont` e o prazo de transmissão (fim do 1º dia útil seguinte, decisão 9). O FE imprime "EMITIDA EM CONTINGÊNCIA"
 * (Anexo IV p. 9) quando o campo vem preenchido.
 */
function contingenciaDaView(doc: FiscalDocumentWithAttempts, feriados: Parameters<typeof prazoTransmissao>[1]): FiscalDocumentView['contingencia'] {
  const c = contingenciaDoPayload(doc);
  if (!c) return null;
  let supl: { qrCode?: string; urlChave?: string } = {};
  try {
    supl = doc.contingenciaSuplJson ? (JSON.parse(doc.contingenciaSuplJson) as typeof supl) : {};
  } catch {
    supl = {};
  }
  return {
    dhCont: c.dhCont,
    prazoTransmissao: prazoTransmissao(c.dhEmi, feriados).toISOString(),
    qrCode: supl.qrCode ?? null,
    urlChave: supl.urlChave ?? null,
  };
}

/**
 * X10a PR-9 — a parte da contingência que a emissão usa, implementada por `NfceContingenciaService` (interface estrutural:
 * a contingência depende desta emissão para a assinatura, então aqui não se importa o serviço — X3-no-circular).
 */
export interface ContingenciaDaEmissao {
  estadoAtivo(scope: AccountingScope, ambiente: DfeAmbiente, tx?: Prisma.TransactionClient): Promise<NfceContingencia | null>;
  paraContingencia(scope: AccountingScope, estado: NfceContingencia, semNumero: NfePayloadSemNumeracao): NfePayloadSemNumeracao;
  aoFalharComunicacao: DfeContingenciaHandler;
  gerarSupl(scope: AccountingScope, documentId: string, port: DfeEmissorPort, payload: NfePayload, ctx: DfeCallContext): Promise<NfceSupl | null>;
  pendenciasDe(scope: AccountingScope, documentIds: readonly string[]): Promise<Map<string, string[]>>;
}
