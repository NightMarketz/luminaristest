import { createHash } from 'node:crypto';
import { ForbiddenError, ValidationError, ConflictError, DreIncompletaError } from '../../../lib/errors';
import * as storage from '../../../lib/attachmentStorage';
import { logger } from '../../../lib/logger';
import { sendAlertWebhook } from '../../../lib/alertWebhook';
import { metrics } from '../../../lib/monitoring';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IDataExchangeRepository } from '../repositories/IDataExchangeRepository';
import type { AuditService } from '../../platform/public/audit';
import type { ReferentialMappingService, UnmappedReferentialAccount } from './ReferentialMappingService';
import type { AccountingReportService } from './AccountingReportService';
import { toJobResponse, type DataExchangeJobResponse } from './dataExchangeMappers';
import type { SpedEcdRequestDto } from '../dtos/SpedEcdDto';
import { guardarPedidoSped } from '../models/spedPedido';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import { centsFromDb } from '../../platform/public/money';
import {
  buildEcdFile,
  serializeEcd,
  type EcdFileInput,
  type EcdI050Node,
  type EcdMonth,
  type EcdEntry,
  type RegI155Input,
  type RegI355Input,
  type RegJ100Line,
  type RegJ150Line,
  sanitizeRtfForSped,
  textoLatin1Sped,
  resolveEcdCodVerLc,
} from '../../../lib/sped';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { CLOSING_SOURCE_TYPE, IND_LCTO_ENCERRAMENTO } from '../models/closing';
import {
  ecdIdentQualifParaEmissao,
  SPED_ECD_QUALIF_ASSINANTE,
  SPED_ECF_QUALIF_ASSINANTE,
  type SpedEcdQualifAssinanteCode,
} from '../models/spedQualifAssinante';
import { resolveSupersededJob, isSupersedesUniqueViolation } from './spedRectificationGate';
import { describeExportJob } from '../models/AccountingDelivery.model';
import type { AccountingDataExchangeJob } from 'generated/prisma';

/** Account.nature -> I050 COD_NAT (manual p. 118 table). */
export function natureToCodNat(nature: string): string {
  switch (nature) {
    case 'Asset':
      return '01';
    case 'Liability':
      return '02';
    case 'Equity':
      return '03';
    case 'Revenue':
    case 'Expense':
      return '04'; // Contas de Resultado
    default:
      return '09'; // Outras
  }
}

/** Level = depth of the dot-separated hierarchical code ("1.1.2.01" -> 4). */
function codeLevel(code: string): number {
  return code.split('.').length;
}

/** Immediate parent code ("a.b.c.d" -> "a.b.c"), or undefined at the top level. */
function parentCode(code: string): string | undefined {
  const parts = code.split('.');
  return parts.length > 1 ? parts.slice(0, -1).join('.') : undefined;
}

const TWO = (n: number) => String(n).padStart(2, '0');

/** Resultado da geração da ECD: o job e a cobertura referencial da versão (aviso, nunca bloqueio — Manual da ECD 1.17). */
export interface SpedEcdGeneration {
  job: DataExchangeJobResponse;
  coberturaReferencial: { mappingVersion: string; unmappedAccounts: UnmappedReferentialAccount[] };
}

/**
 * SPED ECD (SPED Contábil) file generation (ADR-INCR-SPED-ECD). READ-ONLY over
 * the ledger + ONE metadata write (the export job): NO Posting/JournalEntry
 * write, no period gate (D7). Composes the register data from the existing
 * report/chart/mapping reads, hands it to the pure `lib/sped` serializer (D2),
 * persists the `.txt` via the reused disk store and records an EXPORT job +
 * `sped.ecd_generated` audit in one tx (mirrors DataExchangeExportService).
 *
 * Cobertura referencial (C2, D-2026-11-02-DELEGACAO-DONO §4): conta-folha sem mapeamento na versão NÃO
 * bloqueia — sai sem I051 e volta em `coberturaReferencial.unmappedAccounts` (aviso). O Manual da ECD
 * (leiaute maio/2026), item 1.17: "O mapeamento para os planos de contas referenciais é facultativo"
 * ([D09] de pesquisas-legais/gates-humanos-lei). Substitui o gate D5, que dava 400.
 *
 * Value reconciliation (BE-INCR-SPED-APURACAO): for an ENCERRADO exercise the closing
 * entry (encerramento) zeroes the result accounts into retained earnings, so I155(dez)=0,
 * the J100 P-side gains real equity detail (REGRA_SOMA fecha) and I350/I355 are emitted.
 * For an UNCLOSED exercise the J-block value residual remains (structure still fully met) —
 * generate after closing (POST /accounting/closing/exercise) to file a PVA-value-clean ECD.
 * Honest residual (ADR §5): PVA-clean IMPORT is a human sign-off (RFB desktop validator).
 */
export class SpedGenerationService {
  constructor(
    private readonly accountRepo: IAccountRepository,
    private readonly postingRepo: IPostingRepository,
    private readonly journalEntryRepo: IJournalEntryRepository,
    private readonly referential: ReferentialMappingService,
    private readonly reports: AccountingReportService,
    private readonly policy: IAccountingPolicy,
    private readonly repo: IDataExchangeRepository,
    private readonly audit: AuditService,
    /** BE-INCR-LEGAL-PARAMS PR-2 (F-LP-4 a): fotografia `LEIAUTE_SPED` (I010.COD_VER_LC). */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
  ) {}

  /**
   * Tabela de Qualificação do Assinante para o combobox da tela (FE-INCR-SPED-SIGNERS, F-FE-SG-1 → a).
   * Leitura pura das consts transcritas (J930 = ECD, 0930 = ECF — tabelas diferentes, F-C12-2 → a);
   * mesma policy de leitura do SPED. A descrição é o texto do manual (não traduzido).
   */
  public qualifAssinante(scope: AccountingScope, layout: 'ECD' | 'ECF'): Array<{ code: string; description: string }> {
    if (!this.policy.canRead(scope)) {
      throw new ForbiddenError('Não autorizado a ler as tabelas do SPED.');
    }
    const table = layout === 'ECD' ? SPED_ECD_QUALIF_ASSINANTE : SPED_ECF_QUALIF_ASSINANTE;
    return Object.entries(table).map(([code, description]) => ({ code, description }));
  }

  public async generate(
    scope: AccountingScope,
    dto: SpedEcdRequestDto,
    // BE-INCR-FIXED-ASSETS PR-4 (Passo 19-20): o .rtf do Termo de Verificação chega por multipart
    // (J801.ARQ_RTF) — só presente quando `dto.verificationTerm` existe (substituta). O DTO Zod
    // não carrega binário (D2); o controller resolve o `req.file` e passa aqui.
    rtfFile?: { buffer: Buffer },
  ): Promise<SpedEcdGeneration> {
    if (!this.policy.canRead(scope)) {
      throw new ForbiddenError('Não autorizado a gerar a ECD.');
    }
    return this.gerar(scope, dto, rtfFile);
  }

  /** CICLO-FISCAL item 21 — a mesma geração, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama. */
  public async gerarPeloSistema(scope: AccountingScope, dto: SpedEcdRequestDto): Promise<SpedEcdGeneration> {
    return this.gerar(scope, dto);
  }

  private async gerar(scope: AccountingScope, dto: SpedEcdRequestDto, rtfFile?: { buffer: Buffer }): Promise<SpedEcdGeneration> {
    const { year } = dto;
    const dtIni = `${year}-01-01`;
    const dtFin = `${year}-12-31`;
    const isSubstituta = dto.declarant.indFinEsc === '1';

    if (isSubstituta && !rtfFile) {
      throw new ValidationError(
        'ECD substituta (IND_FIN_ESC=1) exige o .rtf do Termo de Verificação (J801.ARQ_RTF) via multipart (campo "rtf").',
      );
    }
    // Review PR #368 (param-aceito-e-ignorado): um .rtf enviado numa ECD ORIGINAL (indFinEsc=0
    // ou sem verificationTerm) não pode ser silenciosamente descartado — ou implementa, ou 400.
    if (!isSubstituta && rtfFile) {
      throw new ValidationError(
        'O .rtf do Termo de Verificação só é aceito quando declarant.indFinEsc=1 (substituta) e verificationTerm está presente.',
      );
    }

    // ── Cobertura referencial — só aviso: na ECD o mapeamento é facultativo (Manual da ECD 1.17, [D09]);
    // a folha sem código sai sem I051. Na ECF o código é exigido pelo PVA; o gate da ECF não muda (C2).
    const coverage = await this.referential.coverage(scope, dto.mappingVersion);
    // L5 (RUNBOOK-H1, PVA 13/10): com mapeamento (I051), o PVA exige o 0000.COD_PLAN_REF (Manual ECD L9 p. 63, nota 21).
    if (coverage.totals.mappedCount > 0 && !dto.declarant.codPlanRef) {
      throw new ValidationError(
        '0000.COD_PLAN_REF é obrigatório quando há mapeamento referencial (I051): informe o plano referencial usado no mapeamento.',
      );
    }

    const periodStart = new Date(`${year}-01-01T00:00:00.000Z`);
    const periodEnd = new Date(`${year}-12-31T00:00:00.000Z`);

    // ── Gate da retificação versionada (item 21, ACC-011) — pré-cheque legível ANTES de gerar
    // o arquivo (nunca gasta a geração/gravação em disco para um pedido que já falharia).
    // FIX-MENSAGENS-ID-INTERNO lote 5 (F-MSG-2 a1): o job retificado nomeia a corrida da `@unique` abaixo pelo tipo + período.
    let superseded: AccountingDataExchangeJob | undefined;
    if (isSubstituta && dto.supersedesJobId) {
      superseded = await resolveSupersededJob(this.repo, scope, dto.supersedesJobId, 'EXPORT_SPED_ECD', {
        start: periodStart,
        end: periodEnd,
      });
    }

    // Lida ANTES do razão: lançamento que entrar no meio da composição muda a contagem e pede outro arquivo.
    const razao = await this.repo.countLedgerEntries(scope, { year, priorYears: true });
    const input = await this.composeFile(scope, dto, dtIni, dtFin, rtfFile);
    const lines = buildEcdFile(input);
    const text = serializeEcd(lines);
    let buffer: Buffer;
    try {
      buffer = Buffer.from(textoLatin1Sped(text), 'latin1'); // ISO-8859-1 (PVA-7); L6 — nunca byte de controle
    } catch (e) {
      throw new ValidationError(e instanceof Error ? e.message : String(e));
    }
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    const fileName = `ecd_${dto.declarant.cnpj}_${year}.txt`;

    let job;
    try {
      job = await this.repo.createJob({
        userId: scope.ownerUserId,
        unitId: scope.unitId,
        direction: 'EXPORT',
        kind: 'EXPORT_SPED_ECD',
        status: 'PROCESSING', // A1: só vira EXPORTED depois que o arquivo existe (abaixo).
        requestedById: scope.actorUserId,
        // BE-INCR-CONTADOR-DELIVERY, Fork Novo A → (b) (cédula 10/09 §6, F3): o job persiste o
        // período que o arquivo cobre, para a entrega ao contador ler DAQUI em vez de um ano
        // digitado. Hoje = exercício-calendário inteiro (D4); quando a geração aceitar período
        // selecionado, é este par que muda — a entrega não precisa saber.
        periodStart,
        periodEnd,
        originalName: fileName,
        mimeType: 'text/plain',
        sizeBytes: buffer.length,
        sha256,
        totalRows: lines.length,
        // BE-INCR-FIXED-ASSETS PR-4 (item 21): `ecfRectificationRequired` nasce true no PRÓPRIO
        // job substituto — trava o pacote ao contador (item 22) até uma ECF retificadora do
        // mesmo ano ou dispensa.
        supersedesJobId: isSubstituta ? dto.supersedesJobId : undefined,
        ecfRectificationRequired: isSubstituta,
        requestJson: guardarPedidoSped(razao, dto),
      });
    } catch (error) {
      if (isSupersedesUniqueViolation(error)) {
        throw new ConflictError(
          `O job ${superseded ? describeExportJob(superseded) : `'${dto.supersedesJobId}'`} já foi substituído por outro job — só um sucessor por job (item 21).`,
        );
      }
      throw error;
    }

    // BRIEF-W2-D (F4, layer 1): spans job PROCESSING -> the return below, or the throw in the
    // catch FAILED right after. No warnThresholdMs (F-W2D-1 residual: the brief's checklist
    // points to "ver contrato" for this layer's threshold, but reportThresholds.ts only carries
    // numbers for the HTTP middleware and the 6 report methods — none for the 3 generation job
    // timers, so none is invented here; see "Lacunas de spec" in the PR).
    const endTimer = metrics.startTimer('sped_ecd_generation');

    let storageKey: string;
    let verificationTermStorageKey: string | undefined;
    try {
      ({ storageKey } = await storage.saveFile(
        scope.ownerUserId,
        scope.unitId,
        job.id,
        fileName,
        buffer,
      ));
      if (isSubstituta && rtfFile) {
        ({ storageKey: verificationTermStorageKey } = await storage.saveFile(
          scope.ownerUserId,
          scope.unitId,
          job.id,
          `${fileName}.termo.rtf`,
          rtfFile.buffer,
        ));
      }
    } catch (error) {
      // A1: a falha de escrita não pode deixar a linha afirmando sucesso.
      // Correção review PR #368: um FAILED com `supersedesJobId` ainda preenchido trava o
      // original PARA SEMPRE (a `@unique` recusaria toda nova tentativa com 409, sem rota de
      // saída — o job FAILED nunca é apagado). Limpar `supersedesJobId=null` na MESMA escrita
      // libera a chave; o pré-cheque (`resolveSupersededJob`) já só considera sucessor
      // EXPORTED (nunca FAILED), então mesmo sem este `null` o P2002 real seria a única
      // trava — este `null` fecha a folga por completo e mantém a coluna honesta (um FAILED
      // não é, de fato, o sucessor de nada).
      await this.repo.updateJob(scope, job.id, { status: 'FAILED', supersedesJobId: null });
      // Fire-and-forget — never awaited, never throws (see alertWebhook.ts). No-op when
      // ALERT_WEBHOOK_URL is unset.
      sendAlertWebhook({
        source: 'sped_ecd',
        event: 'generation_failed',
        timestamp: new Date().toISOString(),
        jobId: job.id,
        kind: job.kind,
        unitId: scope.unitId,
        errorName: error instanceof Error ? error.name : 'UnknownError',
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      endTimer({ success: false, jobId: job.id, kind: job.kind, unitId: scope.unitId });
      throw error;
    }

    const updated = await this.repo.runTransaction(async (tx) => {
      const j = await this.repo.updateJob(
        scope,
        job.id,
        { storageKey, status: 'EXPORTED', ...(verificationTermStorageKey ? { verificationTermStorageKey } : {}) },
        tx,
      );
      await this.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'sped.ecd_generated',
        targetType: 'data_exchange_job',
        targetId: job.id,
        payload: {
          jobId: job.id,
          kind: 'EXPORT_SPED_ECD',
          year: String(year),
          mappingVersion: dto.mappingVersion,
          sha256,
          lineCount: String(lines.length),
        },
      });
      // Item 21 — evento próprio da retificação versionada, ADITIVO ao `sped.ecd_generated`
      // acima (a trilha registra os dois fatos: "gerou um export" e "substituiu outro job").
      // O job SUBSTITUÍDO nunca é escrito aqui (status/sha256/storageKey inalterados, item 25).
      if (isSubstituta) {
        await this.audit.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'sped.ecd_substituted',
          targetType: 'data_exchange_job',
          targetId: job.id,
          payload: {
            jobId: job.id,
            supersedesJobId: dto.supersedesJobId ?? '',
            kind: 'EXPORT_SPED_ECD',
            year: String(year),
            sha256,
          },
        });
      }
      return j;
    }).catch(async (error: unknown) => {
      // Lacuna 10 (D-2026-10-28-LACUNAS-EXECUTA-27-28): o arquivo já existe e o rollback desfez o
      // EXPORTED — sem isto o job ficaria PROCESSING para sempre, com o artefato órfão. FAILED fora
      // da tx que falhou; o erro da tx não é registrado aqui (OBS-R5: a borda registra).
      // Compensação best-effort: cada passo isolado e o erro original sempre relançado. A falha
      // de um passo é OUTRO erro, que se perderia — por isso registra aqui (não é o relançado).
      try {
        await this.repo.updateJob(scope, job.id, { status: 'FAILED', supersedesJobId: null });
      } catch (compensationError) {
        logger.error('export: falha ao marcar FAILED depois da tx — job fica PROCESSING', {
          jobId: job.id, kind: job.kind, error: compensationError,
        });
      }
      for (const key of [storageKey, ...(verificationTermStorageKey ? [verificationTermStorageKey] : [])]) {
        try {
          await storage.deleteFile(key);
        } catch (compensationError) {
          logger.error('export: falha ao apagar o artefato depois da tx — arquivo órfão', {
            jobId: job.id, kind: job.kind, error: compensationError,
          });
        }
      }
      throw error;
    });

    endTimer({ success: true, jobId: job.id, kind: job.kind, unitId: scope.unitId });
    return {
      job: toJobResponse(updated),
      coberturaReferencial: { mappingVersion: dto.mappingVersion, unmappedAccounts: coverage.unmappedAccounts },
    };
  }

  /** Composes the full `EcdFileInput` from the ledger reads. Pure of I/O concerns. */
  private async composeFile(
    scope: AccountingScope,
    dto: SpedEcdRequestDto,
    dtIni: string,
    dtFin: string,
    rtfFile?: { buffer: Buffer },
  ): Promise<EcdFileInput> {
    const { year } = dto;
    // Review PR #368: sanitiza + traduz o erro cru de `sanitizeRtfForSped` (lib pura, D2) para
    // ValidationError (400) nomeado ANTES de qualquer leitura cara do ledger — mesmo padrão do
    // `Campo SPED não pode conter '|'` do `SpedEcfRealGenerationService`.
    let sanitizedArqRtf: string | undefined;
    if (dto.verificationTerm && rtfFile) {
      try {
        sanitizedArqRtf = sanitizeRtfForSped(rtfFile.buffer.toString('latin1'));
      } catch (e) {
        throw new ValidationError(e instanceof Error ? e.message : String(e));
      }
    }
    const accounts = await this.accountRepo.findManyByUnit(scope); // ordered by code
    const mappings = await this.referential.listMappings(scope, dto.mappingVersion);
    const refByAccount = new Map(mappings.map((m) => [m.accountId, m.referentialCode]));
    const codeSet = new Set(accounts.map((a) => a.code));

    // ── I050 (+ I051 + I052) ──
    const i050Nodes: EcdI050Node[] = accounts.map((a) => {
      const sup = parentCode(a.code);
      return {
        account: {
          dtAlt: dtIni, // MVP: data de alteração = início do exercício
          codNat: natureToCodNat(a.nature),
          indCta: a.acceptsEntries ? 'A' : 'S',
          nivel: codeLevel(a.code),
          codCta: a.code,
          codCtaSup: sup && codeSet.has(sup) ? sup : undefined,
          cta: a.name,
        },
        refCode: a.acceptsEntries ? refByAccount.get(a.id) : undefined,
        aglCode: a.acceptsEntries ? a.code : undefined, // D12: aglutinação 1:1
      };
    });

    // ── I150/I155 mensal com carry-forward (D11) ──
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const opening = await this.postingRepo.groupByAccount(scope, LEDGER_STATUSES, {
      to: new Date(Date.UTC(year - 1, 11, 31, 23, 59, 59, 999)),
    });
    const openingByAccount = new Map(opening.map((t) => [t.accountId, t.debitCents - t.creditCents]));

    // Universo de contas-folha com saldo de abertura ou movimento no ano.
    const running = new Map<string, number>(); // accountId -> saldo corrente (signed)
    const universe = new Set<string>();
    for (const [id, bal] of openingByAccount) {
      running.set(id, bal);
      if (bal !== 0) universe.add(id);
    }

    const monthlyTotals: Array<Map<string, { debit: number; credit: number }>> = [];
    for (let m = 0; m < 12; m++) {
      const from = new Date(`${year}-${TWO(m + 1)}-01T00:00:00.000Z`);
      const lastDay = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const to = new Date(`${year}-${TWO(m + 1)}-${TWO(lastDay)}T23:59:59.999Z`);
      const totals = await this.postingRepo.groupByAccount(scope, LEDGER_STATUSES, { from, to });
      const byAccount = new Map<string, { debit: number; credit: number }>();
      for (const t of totals) {
        byAccount.set(t.accountId, { debit: t.debitCents, credit: t.creditCents });
        if (t.debitCents !== 0 || t.creditCents !== 0) universe.add(t.accountId);
      }
      monthlyTotals.push(byAccount);
    }

    // Ordena o universo por code (determinismo); só contas-folha existentes.
    const universeAccounts = [...universe]
      .map((id) => accountById.get(id))
      .filter((a): a is NonNullable<typeof a> => !!a && a.acceptsEntries)
      .sort((a, b) => a.code.localeCompare(b.code));

    const months: EcdMonth[] = [];
    for (let m = 0; m < 12; m++) {
      const lastDay = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const mIni = `${year}-${TWO(m + 1)}-01`;
      const mFin = `${year}-${TWO(m + 1)}-${TWO(lastDay)}`;
      const totals = monthlyTotals[m];
      const saldos: RegI155Input[] = universeAccounts.map((a) => {
        const saldoIni = running.get(a.id) ?? 0;
        const mv = totals.get(a.id) ?? { debit: 0, credit: 0 };
        const saldoFin = saldoIni + mv.debit - mv.credit;
        running.set(a.id, saldoFin); // carry-forward para o próximo mês
        return {
          codCta: a.code,
          saldoIniCents: saldoIni,
          debitCents: mv.debit,
          creditCents: mv.credit,
          saldoFinCents: saldoFin,
        };
      });
      months.push({ dtIni: mIni, dtFin: mFin, saldos });
    }

    // ── I200/I250 (Diário completo por janela, D9) ──
    const rawEntries = await this.journalEntryRepo.findManyForExport(scope, LEDGER_STATUSES, {
      from: new Date(`${dtIni}T00:00:00.000Z`),
      to: new Date(`${dtFin}T23:59:59.999Z`),
    });
    const entries: EcdEntry[] = rawEntries.map((e) => {
      const legs = [...e.postings]
        .sort(
          (a, b) =>
            a.account.code.localeCompare(b.account.code) ||
            centsFromDb(b.debitCents) - centsFromDb(a.debitCents),
        )
        .map((p) => {
          const debitCents = centsFromDb(p.debitCents);
          const creditCents = centsFromDb(p.creditCents);
          return {
            codCta: p.account.code,
            vlCents: debitCents > 0 ? debitCents : creditCents,
            indDc: (debitCents > 0 ? 'D' : 'C') as 'D' | 'C',
            hist: e.description,
          };
        });
      const vlLctoCents = e.postings.reduce((s, p) => s + centsFromDb(p.debitCents), 0);
      return {
        entry: {
          numLcto: String(e.entryNumber),
          dtLcto: e.date.toISOString().slice(0, 10),
          vlLctoCents,
          // IND_LCTO='E' para lançamento de encerramento das contas de resultado, derivado do
          // sourceType (BE-INCR-SPED-APURACAO D7) — nunca hardcoded.
          indLcto: (e.sourceType === CLOSING_SOURCE_TYPE ? IND_LCTO_ENCERRAMENTO : 'N') as 'N' | 'E',
        },
        legs,
      };
    });

    // ── I350/I355 — saldos das contas de resultado ANTES do encerramento ──
    // Emitidos SÓ quando o exercício está encerrado (há lançamento de encerramento com
    // sourceId=ano). Os saldos vêm da leitura closing-EXCLUSIVE até 31/12 (mesmo filtro da DRE,
    // D3/D7): magnitude sem sinal + IND_DC. Só contas de resultado analíticas com saldo ≠ 0
    // (espelham as partidas de encerramento — REGRA_VALIDACAO_SALDO_CONTA cai por construção).
    const closingEntry = await this.journalEntryRepo.findBySource(scope, CLOSING_SOURCE_TYPE, String(year));
    let resultClosing: { dtRes: string; saldos: RegI355Input[] } | undefined;
    if (closingEntry) {
      const preClose = await this.postingRepo.groupByAccount(scope, LEDGER_STATUSES, {
        from: new Date(Date.UTC(year, 0, 1)), // janela anual — igual à DRE; corrige o 2º encerramento
        to: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
        excludeSourceTypes: [CLOSING_SOURCE_TYPE],
      });
      const preByAccount = new Map(preClose.map((t) => [t.accountId, t.debitCents - t.creditCents]));
      const saldos: RegI355Input[] = accounts
        .filter((a) => a.acceptsEntries && (a.nature === 'Revenue' || a.nature === 'Expense'))
        .map((a) => ({ code: a.code, saldo: preByAccount.get(a.id) ?? 0 }))
        .filter((r) => r.saldo !== 0)
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((r) => ({ codCta: r.code, saldoCents: r.saldo }));
      resultClosing = { dtRes: dtFin, saldos };
    }

    // ── J100 / J150 (via INCR-4) ──
    const asOf = new Date(`${dtFin}T00:00:00.000Z`);
    const [bp, dre] = await Promise.all([
      this.reports.balanceSheet(scope, asOf),
      this.reports.incomeStatement(scope, asOf),
    ]);
    // L-20261126-205932-5235: DRE INVALID = conta de resultado com saldo e sem regra, fora do netResult — o J150 sairia
    // divergente do I355. Recusa antes do job (composeFile roda antes do createJob).
    if (dre.reportStatus === 'INVALID') throw new DreIncompletaError(asOf, dre.diagnostics.unmappedAccounts);

    const balanceSheet = this.buildJ100(bp);
    const incomeStatement = this.buildJ150(dre);

    return {
      declarant: {
        dtIni,
        dtFin,
        nome: dto.declarant.nome,
        cnpj: dto.declarant.cnpj,
        uf: dto.declarant.uf,
        ie: dto.declarant.ie,
        codMun: dto.declarant.codMun,
        im: dto.declarant.im,
        indSitEsp: dto.declarant.indSitEsp,
        indSitIniPer: dto.declarant.indSitIniPer,
        indNire: dto.declarant.indNire,
        indFinEsc: dto.declarant.indFinEsc,
        codHashSub: dto.declarant.codHashSub,
        indGrandePorte: dto.declarant.indGrandePorte,
        tipEcd: dto.declarant.tipEcd,
        codScp: dto.declarant.codScp,
        identMf: dto.declarant.identMf,
        indEscCons: dto.declarant.indEscCons,
        indCentralizada: dto.declarant.indCentralizada,
        indMudancPc: dto.declarant.indMudancPc,
        codPlanRef: dto.declarant.codPlanRef,
      },
      indEsc: 'G', // Diário Geral (D4)
      codVerLc: resolveEcdCodVerLc(await this.legalParams.fotografia(['LEIAUTE_SPED']), dtFin),
      book: {
        numOrd: dto.book.numOrd,
        natLivr: dto.book.natLivr,
        nire: dto.book.nire,
        dtArq: dto.book.dtArq,
        dtArqConv: dto.book.dtArqConv,
        descMun: dto.book.descMun,
        dtExSocial: dto.book.dtExSocial,
      },
      accounts: i050Nodes,
      months,
      entries,
      resultClosing,
      balanceSheet,
      incomeStatement,
      // F-C12-1 → (a): o DTO não aceita mais IDENT_QUALIF (campo 04) — o gerador deriva da Tabela de
      // Qualificação do Assinante a partir de COD_ASSIN (F-C12-5 → i: exceção 900 → 'Contador').
      signers: dto.signers.map((s) => ({
        ...s,
        identQualif: ecdIdentQualifParaEmissao(s.codAssin as SpedEcdQualifAssinanteCode),
      })),
      // BE-INCR-FIXED-ASSETS PR-4 (Passo 19-20) — J801+J932, só na substituta. HASH_RTF é
      // CALCULADO AQUI (sistema, nunca input do usuário — manual p. 192: "preenchido
      // automaticamente pelo sistema"), sha1 hex do CONTEÚDO JÁ SANITIZADO (dono 23/09, A5: 40
      // hex) — o hash descreve exatamente o que vai no ARQ_RTF, não o upload cru (review
      // PR #368: `sanitizeRtfForSped` rejeita `\bin`/tags proibidas/`|` e normaliza CR/LF antes
      // de qualquer coisa tocar o registro; ver `lib/sped.ts` para a justificativa RTF/SPED).
      verificationTerm:
        dto.verificationTerm && sanitizedArqRtf !== undefined
          ? {
              j801: {
                descRtf: dto.verificationTerm.descRtf,
                codMotSubs: dto.verificationTerm.codMotSubs,
                hashRtf: createHash('sha1').update(Buffer.from(sanitizedArqRtf, 'latin1')).digest('hex'),
                arqRtf: sanitizedArqRtf,
              },
              signers: dto.verificationTerm.signers,
            }
          : undefined,
    };
  }

  /**
   * Maps a BalanceSheetReport to J100 aglutination lines: one Totalizador per side
   * (Ativo / Passivo+PL) at NIVEL_AGL 1, plus one Detalhe per account under it.
   * COD_AGL = account code (1:1 with I052, D12). D/C is encoded in the signed cents
   * passed to the builder: A-side keeps the presentation sign (debit-positive), P-side
   * negates it so a normal credit balance serialises as "C" (see class residual note).
   */
  private buildJ100(bp: {
    assets: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    liabilities: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    equity: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    netResultLine: { amountCents: string };
  }): RegJ100Line[] {
    const lines: RegJ100Line[] = [];
    const assetsTotal = parseInt(bp.assets.totalCents, 10);
    // P side inclui o resultado do exercício (mantém A=P, = balanceSheet.balanced).
    const passivoPlTotal =
      parseInt(bp.liabilities.totalCents, 10) +
      parseInt(bp.equity.totalCents, 10) +
      parseInt(bp.netResultLine.amountCents, 10);

    lines.push({
      codAgl: 'BP_ATIVO', indCodAgl: 'T', nivelAgl: 1, indGrpBal: 'A',
      descr: 'ATIVO', vlIniCents: 0, vlFinCents: assetsTotal,
    });
    for (const a of bp.assets.accounts) {
      lines.push({
        codAgl: a.code, indCodAgl: 'D', nivelAgl: 2, codAglSup: 'BP_ATIVO', indGrpBal: 'A',
        descr: a.name, vlIniCents: 0, vlFinCents: parseInt(a.amountCents, 10),
      });
    }

    lines.push({
      codAgl: 'BP_PASSIVO_PL', indCodAgl: 'T', nivelAgl: 1, indGrpBal: 'P',
      descr: 'PASSIVO E PATRIMÔNIO LÍQUIDO', vlIniCents: 0, vlFinCents: -passivoPlTotal,
    });
    for (const a of [...bp.liabilities.accounts, ...bp.equity.accounts]) {
      lines.push({
        codAgl: a.code, indCodAgl: 'D', nivelAgl: 2, codAglSup: 'BP_PASSIVO_PL', indGrpBal: 'P',
        descr: a.name, vlIniCents: 0, vlFinCents: -parseInt(a.amountCents, 10),
      });
    }
    return lines;
  }

  /**
   * Maps an IncomeStatementReport to J150 lines. Revenue sides serialise as "C"
   * (negated), expense/deduction sides as "D". IND_GRP_DRE: R for revenue, D for
   * expense/deduction. NU_ORDEM is a stable presentation sequence.
   */
  private buildJ150(dre: {
    grossRevenue: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    revenueDeductions: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    costOfGoodsSold: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    financialResult: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    expenses: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string };
    netResult: { amountCents: string };
  }): RegJ150Line[] {
    const lines: RegJ150Line[] = [];
    let ordem = 1;
    const pushSection = (
      totCode: string,
      totDescr: string,
      section: { accounts: { code: string; name: string; amountCents: string }[]; totalCents: string },
      grp: 'R' | 'D' | 'BY_SIGN',
      negate: boolean,
    ) => {
      const sign = negate ? -1 : 1;
      // 'BY_SIGN' (resultado financeiro, que mistura receita 3.5 e despesa 4.3): o grupo segue o lado da linha — credora
      // (valor serializado negativo) é Receita, devedora é Despesa.
      const grupo = (vl: number): 'R' | 'D' => (grp === 'BY_SIGN' ? (vl <= 0 ? 'R' : 'D') : grp);
      // L9 (RUNBOOK-H1, PVA 13/10): só o Resultado do Exercício fica no nível 1 (Manual ECD L9 p. 181) — as seções
      // são nível 2 sob ele e os detalhes nível 3 sob a seção.
      lines.push({
        nuOrdem: ordem++, codAgl: totCode, indCodAgl: 'T', nivelAgl: 2, codAglSup: 'DRE_RESULTADO',
        descr: totDescr, vlIniCents: 0, vlFinCents: sign * parseInt(section.totalCents, 10),
        indGrpDre: grupo(sign * parseInt(section.totalCents, 10)),
      });
      for (const a of section.accounts) {
        lines.push({
          nuOrdem: ordem++, codAgl: a.code, indCodAgl: 'D', nivelAgl: 3, codAglSup: totCode,
          descr: a.name, vlIniCents: 0, vlFinCents: sign * parseInt(a.amountCents, 10),
          indGrpDre: grupo(sign * parseInt(a.amountCents, 10)),
        });
      }
    };

    pushSection('DRE_RECEITA', 'RECEITA BRUTA', dre.grossRevenue, 'R', true);
    pushSection('DRE_DEDUCOES', 'DEDUÇÕES DA RECEITA', dre.revenueDeductions, 'D', true);
    // Custo das Mercadorias Vendidas (INCR-INVENTORY Body 2). Before B-2b, 4.2 accounts lived in
    // `expenses` and reached J150 under DESPESAS; the DRE now segregates them into costOfGoodsSold,
    // so J150 must push this section explicitly or the CMV would silently vanish from ECD (same 'D'
    // group and sign handling as expenses — amountCents is already debit_negative).
    // L9 (RUNBOOK-H1, PVA 13/10): o relatório da DRE traz despesa/CMV/dedução negativas (sinal do resultado); o J150
    // inverte como na receita, para saírem devedoras (D) e o Resultado fechar com as filhas (REGRA_SOMA_NIVEIS_DRE).
    pushSection('DRE_CMV', 'CUSTO DAS MERCADORIAS VENDIDAS', dre.costOfGoodsSold, 'D', true);
    // Resultado financeiro (emenda 3.3, E4; F-ENC-9 a): sem esta seção, 3.5/4.3 sumiriam da ECD (lição do CMV).
    pushSection('DRE_FINANCEIRO', 'RESULTADO FINANCEIRO', dre.financialResult, 'BY_SIGN', true);
    pushSection('DRE_DESPESAS', 'DESPESAS', dre.expenses, 'D', true);
    lines.push({
      nuOrdem: ordem++, codAgl: 'DRE_RESULTADO', indCodAgl: 'T', nivelAgl: 1,
      descr: 'RESULTADO LÍQUIDO DO EXERCÍCIO', vlIniCents: 0,
      vlFinCents: -parseInt(dre.netResult.amountCents, 10), indGrpDre: 'R',
    });
    return lines;
  }
}
