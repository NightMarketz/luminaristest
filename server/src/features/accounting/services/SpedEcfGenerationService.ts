import { createHash } from 'node:crypto';
import { ForbiddenError, ConflictError, ValidationError } from '../../../lib/errors';
import { textoLatin1Sped } from '../../../lib/sped';
import { resolveSupersededJob, isSupersedesUniqueViolation } from './spedRectificationGate';
import { describeExportJob } from '../models/AccountingDelivery.model';
import type { AccountingDataExchangeJob } from 'generated/prisma';
import * as storage from '../../../lib/attachmentStorage';
import { logger } from '../../../lib/logger';
import { sendAlertWebhook } from '../../../lib/alertWebhook';
import { metrics } from '../../../lib/monitoring';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IDataExchangeRepository } from '../repositories/IDataExchangeRepository';
import type { AuditService } from '../../platform/public/audit';
import { toJobResponse, type DataExchangeJobResponse } from './dataExchangeMappers';
import type { SpedEcfRequestDto, Y600VigenciasView } from '../dtos/SpedEcfDto';
import { guardarPedidoSped } from '../models/spedPedido';
import { receitaBrutaPorAtividade, receitaBrutaPorAtividadeSemGate } from './receitaBrutaPorAtividade';
import { buildEcfFile, resolveEcfCodVer, serializeEcf, type EcfFileInput, type EcfQuarter } from '../../../lib/ecf';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { montarY600, selecionarVigenciasDoAno, type Y600PartnerReader } from './y600FromPartners';
import { somaParticipacaoBp } from '../models/partner';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IReceitaFiscalRepository } from '../repositories/IReceitaFiscalRepository';
import type { IServiceFiscalProfileRepository } from '../repositories/IServiceFiscalProfileRepository';
import { repartirReceitaHospitalar, type ChecklistHospitalarEmpresa } from '../models/presuncaoHospitalar';
import { hospitalarComTeto } from '../models/taxAssessmentCalc';
import { linhaVigente, tabelaApuracaoDe } from '../models/taxAssessmentParams';

/** Quarter windows (T01..T04) for a calendar year. */
export function quarterWindows(year: number): Array<{ perApur: string; dtIni: string; dtFin: string; from: Date; to: Date }> {
  const q = (per: string, m0: number, mEnd: number, endDay: number) => ({
    perApur: per,
    dtIni: `${year}-${String(m0 + 1).padStart(2, '0')}-01`,
    dtFin: `${year}-${String(mEnd + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
    from: new Date(Date.UTC(year, m0, 1, 0, 0, 0, 0)),
    to: new Date(Date.UTC(year, mEnd, endDay, 23, 59, 59, 999)),
  });
  return [q('T01', 0, 2, 31), q('T02', 3, 5, 30), q('T03', 6, 8, 30), q('T04', 9, 11, 31)];
}

/**
 * SPED ECF (SPED Fiscal · IRPJ/CSLL · Lucro Presumido) file generation
 * (ADR-INCR-SPED-ECF, FASE 2). READ-ONLY over the ledger + ONE metadata write
 * (the export job): NO Posting/JournalEntry write, no period gate (D8).
 *
 * ── O que este serviço faz (e NÃO faz) — ADR §Emenda FASE 2 (pontos 5-6) ──
 * O PVA-ECF computa toda a presunção e o imposto (linhas CNA/CA da tabela
 * dinâmica). Este serviço apenas: (1) segrega a RECEITA BRUTA por atividade
 * (3.1 serviço, 3.3 revenda) por TRIMESTRE via `groupByAccount` e a emite nas
 * linhas `E` de P200/P400; (2) emite o Bloco 0 (identificação + parâmetros
 * fiscais Presumido) e os marcadores de bloco vazios (C/E/J/K/… recuperados/
 * calculados pelo PVA da ECD). NÃO computa base/IRPJ/adicional/CSLL.
 *
 * Gate (D6 corrigido): NÃO há coverage-gate referencial. O gate é EXAUSTIVIDADE
 * DA RECEITA — toda conta natureza `Revenue` com movimento no ano tem de ser
 * 3.1 ou 3.3; qualquer outra ⇒ ValidationError com a lista (guard da lição
 * FAIL-1 do PR#66: receita não-mapeada que some da base = subtributação).
 *
 * Persiste o `.txt` (ISO-8859-1) via o store de disco reusado e grava um EXPORT
 * job + `sped.ecf_generated` audit numa tx (espelha SpedGenerationService/ECD).
 * Residual honesto (ADR §7): import PVA-clean = sign-off humano (validador RFB).
 */
export class SpedEcfGenerationService {
  constructor(
    private readonly accountRepo: IAccountRepository,
    private readonly postingRepo: IPostingRepository,
    private readonly policy: IAccountingPolicy,
    private readonly repo: IDataExchangeRepository,
    private readonly audit: AuditService,
    /** BE-INCR-LEGAL-PARAMS PR-2 (F-LP-4 a): fotografia `LEIAUTE_SPED` (0000.COD_VER do ano). */
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    /** F-PCB-1R (dono 13/10): as contas de dedução de PIS/COFINS do perfil saem do gate de receita bruta. */
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    /** BE-INCR-ECF-Y600 item 8: vigências do cadastro de sócios (IRRF-DISTRIBUICAO PR-1) para o Y600. */
    private readonly partners: Y600PartnerReader,
    /**
     * Achado 1 do #1021 (dono, chat, 03/11: "Autorizo a correção"): a receita hospitalar (8 %/12 %) e a do 16 % saem das
     * linhas de 32 % como na apuração — o perfil da empresa e a subrazão por serviço. Só leitura.
     */
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly receitaFiscalRepo: Pick<IReceitaFiscalRepository, 'findServicosEntreDias'>,
    private readonly serviceFiscalRepo: Pick<IServiceFiscalProfileRepository, 'findManyByServiceRefs'>,
  ) {}

  /**
   * FE-INCR-ECF-Y600 PR-0 (item 1; F-FE-Y600-1 → b): as vigências que o `montarY600` vai exigir no ano, pela MESMA
   * seleção (`selecionarVigenciasDoAno`), para a tela pedir o complemento de cada uma antes do POST. Vale para o
   * Presumido e o Real (o Real chama o mesmo `montarY600`). Leitura pura, sem auditoria. Policy: a mesma da listagem
   * do cadastro de sócios (`PartnerService.list`). O CPF/CNPJ sai só com os 4 últimos dígitos.
   */
  public async y600Vigencias(scope: AccountingScope, year: number): Promise<Y600VigenciasView> {
    if (!this.policy.canReadFiscalProfile(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler os sócios da empresa.');
    }
    const doAno = selecionarVigenciasDoAno(await this.partners.list(scope), year);
    return {
      year,
      vigencias: doAno.map(({ partner: p, vigenteNoFim, dtFimSoc }) => ({
        partnerId: p.id,
        nome: p.nome,
        taxIdFinal: p.taxId.slice(-4),
        tipoPessoa: p.tipoPessoa as 'PF' | 'PJ',
        residenteBrasil: p.residenteBrasil,
        participacaoBp: p.participacaoBp,
        entradaEm: p.entradaEm,
        saidaEm: p.saidaEm,
        dtFimSoc,
        vigenteNoFim,
      })),
      somaParticipacaoFimBp: somaParticipacaoBp(doAno.filter((v) => v.vigenteNoFim).map((v) => v.partner)),
    };
  }

  /** Σ da receita dos serviços HOSPITALAR na janela — a mesma leitura de `TaxAssessmentService.receitaHospitalar`. */
  private async receitaHospitalar(scope: AccountingScope, empresa: ChecklistHospitalarEmpresa, de: Date, ate: Date): Promise<bigint> {
    const linhas = await this.receitaFiscalRepo.findServicosEntreDias(scope, de.toISOString().slice(0, 10), ate.toISOString().slice(0, 10));
    const refs = [...new Set(linhas.map((l) => l.serviceRef).filter((r): r is string => r !== null))];
    if (refs.length === 0) return 0n;
    return repartirReceitaHospitalar(linhas, await this.serviceFiscalRepo.findManyByServiceRefs(scope, refs), empresa).hospitalarCents;
  }

  public async generate(scope: AccountingScope, dto: SpedEcfRequestDto): Promise<DataExchangeJobResponse> {
    if (!this.policy.canRead(scope)) {
      throw new ForbiddenError('Não autorizado a gerar a ECF.');
    }
    return this.gerar(scope, dto);
  }

  /** CICLO-FISCAL item 21 — a mesma geração, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama. */
  public async gerarPeloSistema(scope: AccountingScope, dto: SpedEcfRequestDto): Promise<DataExchangeJobResponse> {
    return this.gerar(scope, dto);
  }

  private async gerar(scope: AccountingScope, dto: SpedEcfRequestDto): Promise<DataExchangeJobResponse> {
    const { year } = dto;
    const windows = quarterWindows(year);
    const isRetificadora = dto.retificadora === 'S';
    const periodStart = new Date(`${year}-01-01T00:00:00.000Z`);
    const periodEnd = new Date(`${year}-12-31T00:00:00.000Z`);

    // ── Gate da retificação versionada (item 21, ACC-011) — pré-cheque legível ANTES de gerar.
    // FIX-MENSAGENS-ID-INTERNO lote 5 (F-MSG-2 a1): o job retificado nomeia a corrida da `@unique` abaixo pelo tipo + período.
    let superseded: AccountingDataExchangeJob | undefined;
    if (isRetificadora && dto.supersedesJobId) {
      superseded = await resolveSupersededJob(this.repo, scope, dto.supersedesJobId, 'EXPORT_SPED_ECF', {
        start: periodStart,
        end: periodEnd,
      });
    }

    // Lida ANTES do razão (`models/spedPedido.ts`).
    const razao = await this.repo.countLedgerEntries(scope, { year, priorYears: false });

    // ── Gate de exaustividade da receita no ANO (D6 corrigido) + receita bruta segregada por TRIMESTRE ──
    // BE-INCR-TAX-ASSESSMENT item 6: extraído para `receitaBrutaPorAtividade` (reuso pelo X7), mesmo comportamento —
    // uma leitura no ano para o gate, uma por trimestre para a segregação (3.1 serviço / 3.3 revenda, ≥ 0).
    const accounts = await this.accountRepo.findManyByUnit(scope);
    const yearFrom = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearTo = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
    const deps = { accountRepo: this.accountRepo, postingRepo: this.postingRepo, fiscalProfileRepo: this.fiscalProfileRepo };
    await receitaBrutaPorAtividade(deps, scope, yearFrom, yearTo, accounts);
    const perfil = await this.companyProfileRepo.findByYear(scope, year);
    // O 16 % segue as condições da apuração (`regra16`): declaração completa, sem revenda nem hospitalar e acumulada ≤ limite.
    const tabela16 = perfil?.prestadoraExclusivaServicos && perfil.declaraNaoProfissaoRegulamentada
      ? tabelaApuracaoDe(await this.legalParams.fotografia(['TAX_ASSESSMENT']))
      : null;
    let acumuladaCents = 0n;
    let revendaAnoCents = 0n;
    const quarters: EcfQuarter[] = [];
    for (const w of windows) {
      const { servicoCents, revendaCents, naoUsoCents } = await receitaBrutaPorAtividadeSemGate(this.postingRepo, scope, accounts, w.from, w.to);
      // BE-INCR-H1-REFERENCIAL-3-4: o P200/P400 não tem linha própria para a 3.4 — entra na base de serviço.
      const servico = Math.max(0, servicoCents + naoUsoCents);
      const hospitalar = perfil ? hospitalarComTeto(await this.receitaHospitalar(scope, perfil, w.from, w.to), BigInt(servico)) : 0n;
      acumuladaCents += BigInt(servico + revendaCents);
      revendaAnoCents += BigInt(revendaCents);
      const limite = tabela16 ? linhaVigente(tabela16, 'RECEITA_LIMITE_REDUZIDA_ANO_CENTS', w.dtFin) : undefined;
      const reduzida16 = !!limite && hospitalar === 0n && revendaAnoCents === 0n && acumuladaCents <= BigInt(limite.valor);
      quarters.push({ perApur: w.perApur, dtIni: w.dtIni, dtFin: w.dtFin, servicoCents: servico, revendaCents, hospitalarCents: Number(hospitalar), reduzida16 });
    }

    // ── Y600 (BE-INCR-ECF-Y600 itens 8–11): cadastro × complemento do request, já ordenado (item 3) ──
    const y600 = await montarY600(this.partners, scope, year, dto.socios, dto.dirigentes);

    // Item 25: ano sem leiaute é 400 explícito (a lib lança Error puro — mesmo tratamento do SpedEcfRealGenerationService).
    let codVer: string;
    const leiautes = await this.legalParams.fotografia(['LEIAUTE_SPED']);
    try {
      codVer = resolveEcfCodVer(year, leiautes);
    } catch (e) {
      throw new ValidationError(e instanceof Error ? e.message : String(e));
    }
    const input: EcfFileInput = {
      declarant: {
        codVer,
        cnpj: dto.declarant.cnpj,
        nome: dto.declarant.nome,
        dtIni: `${year}-01-01`,
        dtFin: `${year}-12-31`,
        codNat: dto.declarant.codNat,
        cnaeFiscal: dto.declarant.cnaeFiscal,
        endereco: dto.declarant.endereco,
        num: dto.declarant.num,
        compl: dto.declarant.compl,
        bairro: dto.declarant.bairro,
        uf: dto.declarant.uf,
        codMun: dto.declarant.codMun,
        cep: dto.declarant.cep,
        numTel: dto.declarant.numTel,
        email: dto.declarant.email,
        // BE-INCR-FIXED-ASSETS PR-4 (Passo 19-21): retificação versionada da ECF. `numRec` só
        // viaja quando RETIFICADORA=S (o DTO já garante o par); `lib/ecf.ts` já emite os dois
        // campos (:142-143) — só passar.
        retificadora: dto.retificadora,
        numRec: dto.numRec,
      },
      fiscal: { indRecReceita: dto.fiscal.indRecReceita },
      params: { indAliqCsll: dto.fiscal.indAliqCsll },
      signers: dto.signers.map((s) => ({
        identNom: s.identNom,
        identCpfCnpj: s.identCpfCnpj,
        identQualif: s.identQualif,
        indCrc: s.indCrc,
        email: s.email,
        fone: s.fone,
      })),
      quarters,
      y600,
    };

    const lines = buildEcfFile(input);
    const text = serializeEcf(lines);
    let buffer: Buffer;
    try {
      buffer = Buffer.from(textoLatin1Sped(text), 'latin1'); // ISO-8859-1 (ECF-6, Manual p. 31); L6 — nunca byte de controle
    } catch (e) {
      throw new ValidationError(e instanceof Error ? e.message : String(e));
    }
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    const fileName = `ecf_${dto.declarant.cnpj}_${year}.txt`;

    let job;
    try {
      job = await this.repo.createJob({
        userId: scope.ownerUserId,
        unitId: scope.unitId,
        direction: 'EXPORT',
        kind: 'EXPORT_SPED_ECF',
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
        supersedesJobId: isRetificadora ? dto.supersedesJobId : undefined,
        requestJson: guardarPedidoSped(razao, dto),
      });
    } catch (error) {
      if (isSupersedesUniqueViolation(error)) {
        throw new ConflictError(
          `O job ${superseded ? describeExportJob(superseded) : `'${dto.supersedesJobId}'`} já foi retificado por outro job — só um sucessor por job (item 21).`,
        );
      }
      throw error;
    }

    // BRIEF-W2-D (F4, layer 1): spans job PROCESSING -> the return below, or the throw in the
    // catch FAILED right after. No warnThresholdMs — see SpedGenerationService.generate() for why.
    const endTimer = metrics.startTimer('sped_ecf_generation');

    let storageKey: string;
    try {
      ({ storageKey } = await storage.saveFile(
        scope.ownerUserId,
        scope.unitId,
        job.id,
        fileName,
        buffer,
      ));
    } catch (error) {
      // A1: a falha de escrita não pode deixar a linha afirmando sucesso.
      // Review PR #368: limpa supersedesJobId no FAILED — senão a `@unique` trava o job
      // original para sempre (toda nova retificação bateria em 409 sem rota de saída).
      await this.repo.updateJob(scope, job.id, { status: 'FAILED', supersedesJobId: null });
      // Fire-and-forget — never awaited, never throws (see alertWebhook.ts). No-op when
      // ALERT_WEBHOOK_URL is unset.
      sendAlertWebhook({
        source: 'sped_ecf',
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
      const j = await this.repo.updateJob(scope, job.id, { storageKey, status: 'EXPORTED' }, tx);
      await this.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'sped.ecf_generated',
        targetType: 'data_exchange_job',
        targetId: job.id,
        payload: {
          jobId: job.id,
          kind: 'EXPORT_SPED_ECF',
          year: String(year),
          sha256,
          lineCount: String(lines.length),
        },
      });
      if (isRetificadora) {
        await this.audit.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'sped.ecf_rectified',
          targetType: 'data_exchange_job',
          targetId: job.id,
          payload: {
            jobId: job.id,
            supersedesJobId: dto.supersedesJobId ?? '',
            kind: 'EXPORT_SPED_ECF',
            year: String(year),
            sha256,
          },
        });
        // Item 21 — "ECF 'S' do mesmo ano zera a flag": a ECF retificadora do MESMO ano destrava
        // o pacote ao contador que uma ECD substituta tinha travado (item 22). Zera só a flag
        // (nunca toca sha256/status/storageKey — a ECD substituída fica intocada por construção).
        // Review PR #368: TODAS as pendentes do ano (sem `limit`/paginação) —
        // `findEcdJobsPendingRectificationForYear` já filtra `ecfRectificationRequired=true` E
        // `ecfRectificationWaivedAt IS NULL`, então o loop não precisa reconferir.
        const ecdJobsPending = await this.repo.findEcdJobsPendingRectificationForYear(scope, year, tx);
        for (const ecdJob of ecdJobsPending) {
          await this.repo.updateJob(scope, ecdJob.id, { ecfRectificationRequired: false }, tx);
        }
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
      for (const key of [storageKey]) {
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
    return toJobResponse(updated);
  }
}
