import type { FiscalDocument, FiscalDocumentPendingAttachment } from 'generated/prisma';
import { Prisma } from 'generated/prisma';
import { ZodError } from 'zod';
import { SubstituicaoBloqueadaError } from '../../../lib/errors';
import { foraDaJanela, janelaEventos } from '../models/janelaEventos';
import { cancelamentoEmVoo, desfechoDaAnalise, EVENTOS_POR_TICK, nomeDaNota } from '../models/eventosNfse';
import { describeDocumentoFiscal } from '../models/rotulosMensagem';
import { invariantesSubstituicao } from '../models/substituicaoInvariantes';
import type { DpsManualPayload, DpsPayload, SubstMotivo } from '../dtos/DpsPayloadDto';
import { NfePayloadSchema, NfePayloadSemNumeracaoSchema } from '../dtos/NfePayloadDto';
import type { NfePayload, NfePayloadSemNumeracao } from '../dtos/NfePayloadDto';
import type { ContingenciaTickSummary } from '../dtos/NfceContingenciaDto';
import {
  AVISO_CANCEL_EM_ANDAMENTO,
  DFE_CANCEL_ANALYSIS_EVENT,
  EVENTOS_QUE_CANCELAM,
  EventoNfseSchema,
  type EventoQueCancela,
  type EventosTickSummary,
} from '../dtos/EventoNfseDto';
import { gerarCnf, numerarNfe } from '../models/nfeMontagem';
import { emContingencia, suplDoXml } from '../models/nfceContingencia';
import type { IFiscalNumberVoidRepository } from '../repositories/IFiscalNumberVoidRepository';
import { OCCUPYING_VOID_STATUSES } from '../repositories/IFiscalNumberVoidRepository';
import {
  PendingAttachmentDrainSummarySchema,
  PendingAttachmentResultSchema,
  type PendingAttachmentDrainSummary,
} from '../dtos/FiscalDocumentPendingAttachmentDto';
import { NFE_CHAVE_REGEX } from '../../../lib/cnpj';
import { AppError, ConflictError, ForbiddenError, ValidationError } from '../../../lib/errors';
import { parseNfseAutorizada, type ParsedNfse } from '../../../lib/nfse';
import { parseEventoNfseManual, type EventoNfseManual } from '../../../lib/nfseEvento';
import { compareNfseWithDps, toReleituraJson, type DpsEnviada, type ReleituraJson } from '../../../lib/nfseReadback';
import logger from '../../../lib/logger';
import { attemptRef } from '../repositories/FiscalDocumentRepository';
import { AUTHORIZED_STATUSES, FISCAL_DOCUMENT_KINDS, NOTA_VALIDA_STATUSES } from '../repositories/IFiscalDocumentRepository';
import type { FiscalDocumentKind, FiscalDocumentStatus, FiscalDocumentWithAttempts, IFiscalDocumentRepository, PollStateGuard, PollStatePatch } from '../repositories/IFiscalDocumentRepository';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AuditService } from '../../platform/public/audit';
import type { DocumentAttachmentService } from './DocumentAttachmentService';
import type { PostingService } from './PostingService';
import type { FiscalDocumentEmissionService, FiscalDocumentView } from './FiscalDocumentEmissionService';
import { eventoAliquotaLiberada, type AliquotaIssLiberada, type LiberacaoAliquotaIss } from './IssRetidoAliquotaService';
import { selectDfeEmissor } from '../adapters/dfe/selectDfeEmissor';
import { resolveEmissorFor } from '../adapters/dfe/resolveEmissor';
import { chaveDoMotivo, DUPLICIDADE_OUTRA_CHAVE, mensagemOutraChave, motivoOutraChave, tentativaDaChave, xmlConfereComChave } from '../models/dfeDuplicidade';
import { deveAlertarAdiamento } from '../models/dfePollAdiamento';
import { ambienteFromTpAmb, assertTpAmb, DENEGADA_ANTIGA_CODES, DfeTransporteError, DfeTransporteIndisponivelError, isFalhaDeComunicacao, tpAmbFor } from '../ports/DfeEmissorPort';
import type { CancelInput, CancelResult, DfeAmbiente, DfeCallContext, DfeEmissorPort, EmissaoResult, EventoNfse } from '../ports/DfeEmissorPort';
import { AssinaturaRemotaError, isSessaoPscVencida } from '../ports/AssinadorRemotoPort';
import { bloqueioDaAssinatura, bloqueioSessaoPsc, impressaoDigitalDaAssinatura } from './DfeAssinaturaResolver';
import { enviarTentativa, type DfeContingenciaHandler } from './dfeEnvio';
import { DpsManualPayloadSchema, DpsPayloadSchema, toManualDps } from '../dtos/DpsPayloadDto';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * BE-INCR-DFE (nó X10b, BRIEF Fase D, itens 24-30) — o que acontece a um `FiscalDocument` DEPOIS
 * do `SENT` (Fase C / `FiscalDocumentEmissionService`, PR-2): a máquina de transições, a
 * proveniência quando autorizado (F-DFE-18/19), o reenvio de rejeitado, o cancelamento e o job
 * de polling. Autorização citável: BRIEF §4 "RATIFICAÇÃO — 2026-09-17" (F-DFE-12..19).
 *
 * Depende de `FiscalDocumentEmissionService` para MONTAGEM (reenvio remonta o payload) e LEITURA
 * (toda operação devolve a view atualizada via `getById`, nunca duplica `toView`).
 */

/** Item 24 — única tabela de transições válidas a partir de um RESULTADO da porta. `CANCELLED` entra só para pendentes
 *  (SENT/PROCESSING/CONTINGENCY) e só pelo resultado `CANCELLED_AT_FISCO` (a consulta achou a nota já cancelada no fisco,
 *  F-DEN-1 a); a partir de AUTHORIZED o cancelamento segue só por `cancelar()`, com seu próprio guard. Mutation target: o teste
 *  da tabela de transições acusa qualquer outra origem de CANCELLED. */
const VALID_RESULT_TRANSITIONS: Partial<Record<FiscalDocumentStatus, FiscalDocumentStatus[]>> = {
  // `CANCELLED` entra SÓ para o resultado `CANCELLED_AT_FISCO` (a consulta achou a nota já cancelada no fisco, F-DEN-1 a de
  // BE-INCR-DFE-DENIED-SUBSTITUIVEL); a transição `AUTHORIZED → CANCELLED` direta segue só pelo `cancelar()`.
  SENT: ['AUTHORIZED', 'REJECTED', 'PROCESSING', 'DENIED', 'CANCELLED'],
  PROCESSING: ['AUTHORIZED', 'REJECTED', 'PROCESSING', 'DENIED', 'CANCELLED'],
  // X10a PR-9 (decisão 7): o job transmite a NFC-e off-line e o retorno da SEFAZ é aplicado daqui.
  CONTINGENCY: ['AUTHORIZED', 'REJECTED', 'PROCESSING', 'DENIED', 'CANCELLED'],
};

export function isValidResultTransition(from: FiscalDocumentStatus, to: FiscalDocumentStatus): boolean {
  return (VALID_RESULT_TRANSITIONS[from] ?? []).includes(to);
}

/** O status do documento que o resultado da porta grava (`CANCELLED_AT_FISCO` → `CANCELLED`; o resto é o mesmo nome). */
function statusDoResultado(result: EmissaoResult): FiscalDocumentStatus {
  return result.status === 'CANCELLED_AT_FISCO' ? 'CANCELLED' : result.status;
}

/** Erro de código próprio (dfe_*) que o job de polling faz skip+log — nunca a classe base
 *  (memória `erro-especifico-para-skip-em-job`). Qualquer outro erro é um alerta (`failed`). */
function isDfeSkippableError(error: unknown): boolean {
  return error instanceof AppError && error.message.startsWith('dfe_');
}

/**
 * Falha que só diz respeito à tentativa CONSULTADA: a SEFAZ calou ou recusou a consulta, o transporte local caiu, a contingência não
 * entrou ou a escrita achou a nota mudada. Defeito de código e erro do banco ficam de fora: sobem mesmo com a nota já resolvida.
 */
function isFalhaDaConsulta(error: unknown): boolean {
  return (
    isFalhaDeComunicacao(error) ||
    error instanceof DfeTransporteIndisponivelError ||
    error instanceof DfeContingenciaFalhouError ||
    isDfeSkippableError(error) ||
    (error instanceof Error && error.message.startsWith('fiscal_document_status_changed'))
  );
}

const PENDING_STATUSES: readonly FiscalDocumentStatus[] = ['SENT', 'PROCESSING'];
/**
 * De onde um RESULTADO da porta pode chegar: os pendentes ou — só para o documento que está nela — a NFC-e off-line que o
 * job transmitiu (X10a PR-9). A guarda de quem não está em contingência fica exatamente a de antes.
 */
function guardaDoResultado(doc: FiscalDocument): readonly FiscalDocumentStatus[] {
  return doc.status === 'CONTINGENCY' ? ['CONTINGENCY'] : PENDING_STATUSES;
}
/** Item 26 + decisão 5 de D-2026-10-29-X10A-PR7-9-FORKS: o `reenviar` aceita a rejeitada e a que espera a assinatura. */
const REENVIAVEIS: readonly FiscalDocumentStatus[] = ['REJECTED', 'PENDING_SIGNATURE'];

/**
 * F-ADN-8 a na SEFAZ (D-2026-10-29-X10A-PR7-9-FORKS decisão 2): a consulta pela chave que devolve 217 ("NF-e não consta
 * na base de dados da SEFAZ", `[WS-CSTAT]`) N vezes, cada uma pelo menos um espaço depois da anterior, vira `REJECTED`
 * com `dfe_nao_recebida` — a rejeitada libera o `reenviar` com o MESMO número (MOC 7.0 VG §5.1.6); nunca reenvio
 * automático. N e o espaço são constantes (a recomendação do F-ADN-8 ratificada); o espaço é a cadência do polling.
 */
export const DFE_NAO_RECEBIDA = 'dfe_nao_recebida';
export const NAO_CONSTA_MAX_CONSULTAS = 5;
export const NAO_CONSTA_ESPACO_MS = 120_000;
/**
 * D-2026-12-23-NFCE-DEMORA-CONSULTA — os três números que o dono confirmou para a NFC-e normal cujo envio ficou sem resposta: ela só
 * sai em contingência depois de 2 respostas 217 com `NAO_CONSTA_ESPACO_MS` entre elas, ou de 5 min com a consulta falhando por
 * comunicação. Sem contingência disponível vale `NAO_CONSTA_MAX_CONSULTAS` e a rejeição `dfe_nao_recebida`, como na NF-e.
 */
export const NAO_CONSTA_ANTES_DA_CONTINGENCIA = 2;
export const CONSULTA_FALHANDO_ATE_CONTINGENCIA_MS = 5 * 60_000;
const NAO_CONSTA_CODES = new Set(['217']);

/** A chave de 44 posições do `infNFe/@Id` ("NFe" + chave) do payload da tentativa; `null` na DPS ou sem numeração. */
function chaveDaTentativa(payloadJson: string): string | null {
  try {
    const id = (JSON.parse(payloadJson) as { infNFe?: { Id?: unknown } }).infNFe?.Id;
    return typeof id === 'string' && id.startsWith('NFe') && NFE_CHAVE_REGEX.test(id.slice(3)) ? id.slice(3) : null;
  } catch {
    return null;
  }
}

/** `tpEmis` (B22) do payload da tentativa; `null` na DPS ou ilegível. */
function tpEmisDaTentativa(payloadJson: string): number | null {
  try {
    const tpEmis = (JSON.parse(payloadJson) as { infNFe?: { ide?: { tpEmis?: unknown } } }).infNFe?.ide?.tpEmis;
    return typeof tpEmis === 'number' ? tpEmis : null;
  } catch {
    return null;
  }
}

function isNaoConsta(result: EmissaoResult): boolean {
  return result.status === 'PROCESSING' && result.errors.some((e) => NAO_CONSTA_CODES.has(e.code));
}

/**
 * BE-INCR-DFE-DENIED-SUBSTITUIVEL item 10 (F-DEN-2 a, dono 25/11) — rejeições da PRÓPRIA CONSULTA (não veredito sobre a nota):
 * `[WS-CSTAT]` J01 → 252, J02 → 226, J02a → 236, J02k → 526 (chave muito antiga), J04 → 562, J05 → 561, J06 → 613
 * (TRANSCRICAO-MOC70-webservices-NFe l.366-367; só os códigos, grau V — o texto de cada um está no Anexo I do MOC, não transcrito).
 * A porta segue pura (devolve `PROCESSING` + o cStat, como o 217); quem decide é `consultarEAplicar`.
 */
const CONSULTA_INVALIDA_CODES = new Set(['252', '226', '236', '526', '562', '561', '613']);

/** A consulta não deu veredito e repetir não cura (recusada por si: chave/ambiente/idade). Permanente para o job; 422 na consulta manual. */
export class DfeConsultaInvalidaError extends AppError {
  constructor(
    readonly cStat: string,
    readonly xMotivo: string,
    mensagem?: string,
  ) {
    // Diz só o que a SEFAZ disse (cStat + xMotivo), sem afirmar o motivo nem orientar o operador (BRIEF §6.2/§6.3: o texto de cada
    // código está no Anexo I do MOC, não transcrito).
    super(mensagem ?? `dfe_consulta_invalida:${cStat} — a SEFAZ recusou a consulta (cStat ${cStat}: ${xMotivo || 'sem xMotivo'})`, 422, 'DFE_CONSULTA_INVALIDA');
    this.name = 'DfeConsultaInvalidaError';
    Object.setPrototypeOf(this, DfeConsultaInvalidaError.prototype);
  }
}

/**
 * O erro da consulta que para o job, ou `null`. Denegação em `PROCESSING` é a que veio sem protocolo (com ele a porta devolve
 * `DENIED`): a SEFAZ respondeu, só não provou, e a mensagem diz isso em vez de "recusou a consulta".
 */
function consultaInvalidaDe(result: EmissaoResult): DfeConsultaInvalidaError | null {
  if (result.status !== 'PROCESSING') return null;
  const recusada = result.errors.find((x) => CONSULTA_INVALIDA_CODES.has(x.code));
  if (recusada) return new DfeConsultaInvalidaError(recusada.code, recusada.message);
  const denegada = result.errors.find((x) => DENEGADA_ANTIGA_CODES.has(x.code));
  if (!denegada) return null;
  return new DfeConsultaInvalidaError(
    denegada.code,
    denegada.message,
    `dfe_denegada_sem_protocolo:${denegada.code} — a SEFAZ respondeu que a nota está denegada, mas não enviou o protocolo que comprova isso ` +
      `(cStat ${denegada.code}: ${denegada.message || 'sem xMotivo'}). O número continua reservado.`,
  );
}

/**
 * F-PD-4 (a) (dono, 25/11; lacuna f5fb) — a consulta mandou contingenciar e a entrada em contingência falhou. Não começa por `dfe_`
 * de propósito: o job a trata como falha com alerta (conta tentativa, backoff, teto), nunca como skip. A nota segue consultável.
 */
export class DfeContingenciaFalhouError extends AppError {
  constructor(causa: unknown) {
    super(
      `contingencia_nao_entrou: a SEFAZ não confirmou a nota e a emissão em contingência falhou (${causa instanceof Error ? causa.message : String(causa)}). Consulte de novo em alguns minutos.`,
      409,
      'DFE_CONTINGENCIA_FALHOU',
    );
    this.name = 'DfeContingenciaFalhouError';
    Object.setPrototypeOf(this, DfeContingenciaFalhouError.prototype);
  }
}

export interface NaoConstaContagem {
  naoConsta: number;
  naoConstaEm: string;
}

/**
 * Conta a consulta "não consta" no `resultJson` da tentativa corrente (`naoConsta`, `naoConstaEm`). Consulta antes do
 * espaço não soma (o operador clicando "consultar" cinco vezes não rejeita a nota). Na N-ésima ⇒ `REJECTED`.
 */
export function naoRecebida(
  resultJsonAnterior: string | null,
  result: EmissaoResult,
  agora: Date,
): { result: EmissaoResult; naoConsta?: NaoConstaContagem } {
  if (!isNaoConsta(result)) return { result };
  let previo: Partial<NaoConstaContagem> = {};
  try {
    previo = resultJsonAnterior ? (JSON.parse(resultJsonAnterior) as Partial<NaoConstaContagem>) : {};
  } catch {
    previo = {}; // resultJson legado/ilegível: a contagem recomeça (nunca rejeita por dado ruim)
  }
  const n = typeof previo.naoConsta === 'number' ? previo.naoConsta : 0;
  const ultima = previo.naoConstaEm ? Date.parse(previo.naoConstaEm) : Number.NaN;
  const espacada = n === 0 || Number.isNaN(ultima) || agora.getTime() - ultima >= NAO_CONSTA_ESPACO_MS;
  const naoConsta: NaoConstaContagem = espacada
    ? { naoConsta: n + 1, naoConstaEm: agora.toISOString() }
    : { naoConsta: n, naoConstaEm: previo.naoConstaEm as string };
  if (naoConsta.naoConsta < NAO_CONSTA_MAX_CONSULTAS) return { result, naoConsta };
  return {
    result: {
      status: 'REJECTED',
      partnerRef: result.partnerRef,
      errors: [
        {
          code: DFE_NAO_RECEBIDA,
          message: `a SEFAZ não achou a nota (217) em ${NAO_CONSTA_MAX_CONSULTAS} consultas espaçadas — reenvie com o mesmo número`,
        },
      ],
    },
    naoConsta,
  };
}

/** BE-INCR-DFE-EVENTOS itens 5 e 11 (F-EVT-1 a): fora da janela configurada — aviso na resposta, nunca bloqueio. */
export const AVISO_FORA_DA_JANELA = 'fora_da_janela_configurada';

export { AVISO_CANCEL_EM_ANDAMENTO };

/**
 * BE-INCR-NFCE (nó X10a, item 27) — o corpo do cancelamento tem a forma do tipo do documento (`CancelInput`, item 7):
 * NFS-e = e101101 (`cMotivo`/`xMotivo`); NF-e/NFC-e = 110111 (`xJust`). Forma trocada ⇒ 400.
 */
export function cancelInputDoTipo(
  kind: FiscalDocumentKind,
  input: { cMotivo: 1 | 2 | 9; xMotivo: string; analiseFiscal?: true } | { xJust: string },
): CancelInput {
  if (kind === 'NFSE') {
    if ('cMotivo' in input) {
      // X11 PR-3 (item 20): o pedido de análise fiscal (e101103) leva o mesmo cMotivo/xMotivo do e101101.
      return { kind, cMotivo: input.cMotivo, xMotivo: input.xMotivo, ...(input.analiseFiscal ? { analiseFiscal: true as const } : {}) };
    }
    throw new ValidationError('dfe_cancel_corpo_do_tipo: o cancelamento de NFS-e pede cMotivo e xMotivo (e101101), não xJust.', null);
  }
  if ('xJust' in input) return { kind, xJust: input.xJust };
  throw new ValidationError(`dfe_cancel_corpo_do_tipo: o cancelamento de ${kind} pede xJust (evento 110111), não cMotivo/xMotivo.`, null);
}

/** A guarda `whenStatusIn` do repositório perdeu a corrida (outro pedido mudou o status antes) ⇒ 409, nunca 500. */
async function raceToConflict<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('fiscal_document_status_changed')) {
      throw new ConflictError('dfe_status_invalido: o documento mudou de status durante a operação.', 'DFE_STATUS_INVALIDO');
    }
    throw e;
  }
}

/** Onda 4 / 4.1 — `limit` por tick e o relógio (`now`) do backoff, injetável para o teste não esperar horas. */
export interface PollPendingOptions {
  limit?: number;
  now?: Date;
}

/**
 * Lacuna 2374 — qual alerta o scheduler entregou: `desistencia` (o job abandonou o documento) ou `transporte` (adiado ≥ 1 h).
 * Lacunas 3cf5/92c5 (F-PD-2/3/5 a) — o alerta final de ABANDONO DEFINITIVO tem três origens, porque cada uma grava um marcador
 * diferente na confirmação: `abandono_varredor` (já abandonado, passou do teto de idade: grava `pollAlertedAt`),
 * `abandono_desistencia` (desistiu já além do teto: grava `pollGaveUpAt` e `pollAlertedAt`) e `abandono_transporte` (adiado pelo
 * teto de idade: grava `pollGaveUpAt` e `pollAlertedAt` e encerra o episódio). Só a entrega confirmada do webhook autoriza gravar
 * o marcador correspondente (`confirmarAlertaDePoll`).
 */
export type AlertaDeAbandono = 'abandono_varredor' | 'abandono_desistencia' | 'abandono_transporte';
export type AlertaDePoll = 'desistencia' | 'transporte' | AlertaDeAbandono;

/** Fase do tick do `dfe_poll_pending` (depois do poll) que lançou; o tick segue e o scheduler alerta (L1 do #1392). */
export interface FaseFalhou {
  fase: string;
  error: string;
}

export interface PollSummary {
  total: number;
  updated: number;
  skipped: number;
  failed: number;
  /**
   * Onda 4 / 4.1 — documentos que bateram o teto (ou erro permanente) NESTE tick: o job alerta e, ENTREGUE o alerta, para de
   * consultá-los (`confirmarAlertaDePoll('desistencia')` grava `pollGaveUpAt`). Até lá o documento segue na fila e, se o webhook
   * falhar, volta aqui ao fim da janela de backoff de 1 h (lacuna 2374; sem reconsultar a SEFAZ a cada tick). Ausente se 0.
   */
  gaveUp?: number;
  /** Ids dos documentos de `gaveUp` (para o alerta apontar a nota; cuid, sem PII). */
  gaveUpIds?: string[];
  /**
   * Lacuna 92c5 (dono 24/11) — documentos cujo transporte (assinador local) está indisponível há `POLL_TRANSPORTE_ALERTA_APOS_MS`
   * ou mais e que ainda não tinham alertado: sai UMA vez por episódio — o "já alertei" (`pollAlertedAt`) só é gravado depois da
   * entrega (`confirmarAlertaDePoll('transporte')`, lacuna 2374); falha de entrega ⇒ volta aqui no tick seguinte. O documento
   * segue adiado (nada desiste). Ausente se 0.
   */
  transporteAdiadoAlerta?: number;
  /** Ids dos documentos de `transporteAdiadoAlerta` (cuid, sem PII). */
  transporteAdiadoIds?: string[];
  /**
   * Lacunas 3cf5/92c5 (dono 25/11, F-PD-2/3/5) — documentos que o job abandonou DEFINITIVAMENTE (idade ≥ `POLL_IDADE_MAX_MS`, ou
   * adiado por transporte por esse tempo): o re-arme automático também parou. UM alerta por documento — o "o alerta final saiu"
   * (`pollAlertedAt`) só é gravado depois da entrega (`confirmarAlertaDePoll` com a origem de `abandonoDefinitivoPorOrigem`, lacuna
   * 2374); falha de entrega ⇒ o documento volta aqui no tick seguinte. A consulta manual e o re-arme manual seguem valendo. Ausente se 0.
   */
  abandonoDefinitivo?: number;
  /** Ids dos documentos de `abandonoDefinitivo` (cuid, sem PII). */
  abandonoDefinitivoIds?: string[];
  /** Os mesmos ids de `abandonoDefinitivoIds`, por origem: a confirmação de cada origem grava um marcador diferente. */
  abandonoDefinitivoPorOrigem?: Partial<Record<AlertaDeAbandono, string[]>>;
  /** BE-INCR-DFE-ANEXO-PENDENTE item 7 — resultado da varredura de pendências de anexo no mesmo tick. */
  attachments?: PendingAttachmentDrainSummary;
  /** X10a PR-9 (decisões 6 e 7) — transmissão das NFC-e off-line, prazo e órfãs no mesmo tick. */
  contingencia?: ContingenciaTickSummary;
  /** BE-INCR-DFE-EVENTOS (PR-2, item 18) — eventos do fisco aplicados às NFS-e autorizadas no mesmo tick. */
  eventos?: EventosTickSummary;
  /** L1 do #1392 — fases posteriores ao poll que lançaram neste tick (contingência, eventos, anexos). Ausente se nenhuma. */
  fasesFalharam?: FaseFalhou[];
}

// BE-INCR-DFE-ANEXO-PENDENTE F-PA-6 (a): teto de 10 tentativas, backoff exponencial de 2 min até 1 h.
export const PENDING_MAX_ATTEMPTS = 10;
const PENDING_BACKOFF_BASE_MS = 120_000;
const PENDING_BACKOFF_MAX_MS = 3_600_000;
const PENDING_LAST_ERROR_MAX = 500;
const PENDING_DRAIN_LIMIT = 50;

/**
 * Onda 4 / 4.1 — `dfe_poll_pending` não repete para sempre o documento cuja consulta falha. Falha seguida => `pollAttempts++`
 * e backoff exponencial (2 min ... 1 h, mesmo molde do dreno de anexo, F-PA-6) em `nextPollAt`; no teto (ou em erro
 * permanente) => alerta e, só depois da entrega dele (lacuna 2374), `pollGaveUpAt`. O documento NAO muda de status: REJECTED libera o `reenviar` com o MESMO numero,
 * e so a SEFAZ dizendo "nao consta" (o caminho 217, `NAO_CONSTA_MAX_CONSULTAS`) autoriza isso. A consulta manual
 * (`consultarUm`) continua valendo e, se der certo, devolve o documento ao polling.
 */
export const POLL_MAX_ATTEMPTS = 8;
const POLL_BACKOFF_BASE_MS = 120_000;
const POLL_BACKOFF_MAX_MS = 3_600_000;
/** Documento que o tick nao pode consultar (porta desligada para o tipo): volta daqui a 1 h, sem gastar tentativa. */
const POLL_ADIAR_MS = 3_600_000;
/**
 * Lacuna 92c5 (dono 24/11/2026) — transporte local indisponível (`DfeTransporteIndisponivelError`) adia o documento sem gastar
 * tentativa; passada esta janela desde o 1º adiamento do episódio, UM alerta avisa que a nota segue sem consulta. O teto de
 * idade do adiado (`POLL_IDADE_MAX_MS`, lacuna 92c5, F-PD-3 a) é o que desiste — este alerta de 1 h, não.
 */
export const POLL_TRANSPORTE_ALERTA_APOS_MS = 3_600_000;
/**
 * Lacunas 3cf5/cf36 (dono 25/11, F-PD-1 a) — o documento que o job abandonou (`pollGaveUpAt`) é re-consultado UMA vez a cada 6 h
 * (4 consultas por dia; a nota que a SEFAZ já processou aparece em ≤ 6 h). Falhou de novo ⇒ `pollGaveUpAt = agora` e o próximo
 * ciclo é daqui a 6 h; deu certo ⇒ `limparFalhaDePoll`.
 */
export const POLL_REARME_INTERVALO_MS = 6 * 3_600_000;
/**
 * Lacunas 3cf5/92c5 (dono 25/11, F-PD-2 a e F-PD-3 a) — teto de IDADE do documento (`agora − createdAt`) para o re-arme automático:
 * 7 dias. Atingido, o job para de re-armar e emite UM alerta final ("abandono definitivo"); a consulta manual e o re-arme manual
 * seguem valendo. O mesmo teto vale para o adiado por transporte (medido desde `pollDeferredSince`): ao completar, vira
 * `pollGaveUpAt` + o mesmo alerta final. O valor é do dono; o efeito fiscal de a nota ficar dias sem consulta é pendência externa
 * (BE-INCR-DFE-POLLING-DESISTE-brief §5).
 */
export const POLL_IDADE_MAX_MS = 7 * 86_400_000;
const POLL_LAST_ERROR_MAX = 500;
/** Lacuna 6e13 — outra falha da consulta ou o sucesso encerram o episódio de adiamento por transporte (início e "alertado"). */
const EPISODIO_ENCERRADO = { pollDeferredSince: null, pollAlertedAt: null } as const;
/** Status em que o documento ainda está no polling do job (a escrita condicional do marcador só vale neles). */
const POLL_STATUS_ABERTOS: readonly FiscalDocumentStatus[] = ['SENT', 'PROCESSING'];
/** Teto de documentos consultados por tick: a fila longa nao vira um tick sem fim (o resto fica para o proximo). */
export const POLL_PENDING_LIMIT = 100;

/** A mensagem que fica em `pollLastError` e nos logs: a falha de transporte da SEFAZ leva o código (`sefaz_http`, `sefaz_timeout`...). */
function descreverErroDePoll(error: unknown): string {
  if (error instanceof DfeTransporteError || error instanceof DfeTransporteIndisponivelError) return `${error.code}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

/** Erro que nao se cura repetindo: o schema recusou o dado (ZodError) ou a SEFAZ recusou a consulta (F-DEN-2 a). Desiste na 1a vez em vez de gastar o teto. */
function isPermanentPollError(error: unknown): boolean {
  return error instanceof ZodError || error instanceof DfeConsultaInvalidaError;
}

/** Lacunas 3cf5/92c5 — soma o abandono definitivo ao resumo do tick (total, ids e a origem, que decide o marcador da confirmação). */
function contarAbandono(summary: PollSummary, origem: AlertaDeAbandono, ids: readonly string[]): void {
  summary.abandonoDefinitivo = (summary.abandonoDefinitivo ?? 0) + ids.length;
  (summary.abandonoDefinitivoIds ??= []).push(...ids);
  ((summary.abandonoDefinitivoPorOrigem ??= {})[origem] ??= []).push(...ids);
}

/**
 * Lacuna 2374 + lacunas 3cf5/92c5 — o marcador que a entrega do alerta `tipo` autoriza gravar no documento relido, e a guarda
 * (compare-and-set) com o estado que originou o alerta. `null` = o documento já não está nesse estado: nada a marcar.
 */
function marcadorDoAlerta(tipo: AlertaDePoll, doc: FiscalDocument, now: Date): { guard: PollStateGuard; patch: PollStatePatch } | null {
  switch (tipo) {
    case 'desistencia':
      return { guard: { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: null, hasPollLastError: true, pollAttempts: doc.pollAttempts }, patch: { pollGaveUpAt: now } };
    case 'transporte':
      if (!doc.pollDeferredSince) return null; // sem episódio aberto não há o que marcar
      return {
        guard: { statusIn: POLL_STATUS_ABERTOS, pollAlertedAt: null, pollDeferredSince: doc.pollDeferredSince },
        patch: { pollAlertedAt: now, nextPollAt: new Date(now.getTime() + POLL_ADIAR_MS) },
      };
    case 'abandono_varredor':
      // re-arme manual entre o alerta e aqui zera `pollGaveUpAt`: o ciclo recomeçou, não há alerta final a marcar
      if (!doc.pollGaveUpAt) return null;
      return { guard: { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: doc.pollGaveUpAt, pollAlertedAt: null }, patch: { pollAlertedAt: now } };
    case 'abandono_desistencia':
      return {
        guard: { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: null, hasPollLastError: true, pollAttempts: doc.pollAttempts },
        patch: { pollGaveUpAt: now, pollAlertedAt: now },
      };
    case 'abandono_transporte':
      // o MESMO episódio que completou o teto de idade (um episódio novo, aberto depois, não herda a desistência)
      if (!doc.pollDeferredSince || now.getTime() - doc.pollDeferredSince.getTime() < POLL_IDADE_MAX_MS) return null;
      return {
        guard: { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: null, pollDeferredSince: doc.pollDeferredSince },
        patch: { pollGaveUpAt: now, nextPollAt: null, pollDeferredSince: null, pollAlertedAt: now },
      };
  }
}

export class FiscalDocumentLifecycleService {
  constructor(
    private readonly repo: IFiscalDocumentRepository,
    private readonly emissionService: FiscalDocumentEmissionService,
    private readonly documentAttachmentService: DocumentAttachmentService,
    private readonly postingService: PostingService,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    /** BE-INCR-NFCE (nó X10a, PR-4; EMENDA-3 E3-2 a): o reenvio da NF-e/NFC-e recusa número com pedido de inutilização. */
    private readonly voidRepo: Pick<IFiscalNumberVoidRepository, 'findOverlapping'>,
  ) {}

  private contingencia: DfeContingenciaHandler | null = null;

  /** X10a PR-9 (decisão 4) — liga a contingência off-line ao reenvio (late-bound na factory, como na emissão). */
  setContingenciaHandler(fn: DfeContingenciaHandler | null): void {
    this.contingencia = fn;
  }

  private issRetido: ((scope: AccountingScope, documentId: string) => Promise<unknown>) | null = null;

  /** RETENCOES-FONTE item 25 — liga o lançamento do ISS retido à autorização e ao cancelamento (late-bound na factory). */
  setIssRetidoHandler(fn: ((scope: AccountingScope, documentId: string) => Promise<unknown>) | null): void {
    this.issRetido = fn;
  }

  /** Depois do commit da nota. Falha não propaga: o fato do fisco vale e a reconciliação contábil refaz o lançamento. */
  private async contabilizarIssRetido(scope: AccountingScope, documentId: string): Promise<void> {
    if (!this.issRetido) return;
    try {
      await this.issRetido(scope, documentId);
    } catch (error) {
      logger.warn('dfe_iss_retido: lançamento falhou depois da nota — fica para a reconciliação', {
        documentId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * F-ADN-5 a (D-2026-10-29-X10A-PR7-9-FORKS decisão 1): o resultado síncrono do envio passa pelo MESMO `applyResult` —
   * a factory liga isto em `FiscalDocumentEmissionService.setResultApplier`.
   */
  aplicarResultadoDoEnvio(scope: AccountingScope, doc: FiscalDocument, result: EmissaoResult): Promise<void> {
    return this.applyResult(scope, doc, result);
  }

  /**
   * X10a PR-7 (E-12) — contexto da chamada ao adaptador que assina pelo PSC: a credencial da unidade do DOCUMENTO (o
   * escopo já é o dele) e o payload da tentativa corrente (o `consultar` remonta o `nfeProc`, E-8). Adaptador sem
   * `assinaturaRemota` ⇒ `undefined` (a chamada segue sem contexto, como antes). `exigir` ⇒ sem assinatura viva é 400
   * (`sessão do PSC`); sem `exigir`, a consulta segue sem assinatura e autoriza pelo protocolo, sem o XML. `chave` ⇒ o payload
   * é o da tentativa dona dela (539 adotada), não o da corrente: remontar com o payload errado não casa com o protocolo.
   */
  private async ctxDe(scope: AccountingScope, doc: FiscalDocumentWithAttempts, port: DfeEmissorPort, exigir: boolean, chave?: string | null): Promise<DfeCallContext | undefined> {
    if (!port.capabilities.assinaturaRemota) return undefined;
    const a = await this.emissionService.assinaturaDaUnidade(scope, port);
    if (!a.ok && exigir) throw bloqueioDaAssinatura(a);
    // X10a PR-8: o CSC da NFC-e acompanha o contexto (o reenvio pode cair no QR Code v2).
    const csc = await this.emissionService.cscDaUnidade(scope, port, doc.kind as FiscalDocumentKind, doc.ambiente as DfeAmbiente);
    return {
      ambiente: doc.ambiente as DfeAmbiente,
      ...(a.ok && a.assinatura ? { assinatura: a.assinatura } : {}),
      payload: JSON.parse((doc.attempts.find((x) => chave && chaveDaTentativa(x.payloadJson) === chave) ?? this.currentAttempt(doc)).payloadJson) as unknown,
      ...(csc ? { csc } : {}),
    };
  }

  /**
   * Consulta e aplica o resultado. Devolve quando o job deve consultar de novo, ou `null` para a cadência normal. Na NFC-e que pode
   * contingenciar, job e tela consultam a mesma nota juntos, e a que termina depois acha a nota já resolvida: não é falha dela,
   * responda ou falhe a consulta (lacuna e1f3). É aqui, e só aqui, que essa corrida é reconhecida. Nas demais notas, status que
   * mudou no meio da consulta segue subindo como alerta.
   */
  private async consultarEAplicar(scope: AccountingScope, doc: FiscalDocument, port: DfeEmissorPort, now?: Date): Promise<Date | null> {
    try {
      return await this.consultarNaPorta(scope, doc, port, now);
    } catch (error) {
      if (!isFalhaDaConsulta(error) || !this.podeContingenciar(doc, port)) throw error;
      const agora = await this.repo.findById(scope, doc.id);
      if (!agora || !this.outraConsultaResolveu(doc, agora, error)) throw error;
      return null;
    }
  }

  /**
   * Consulta pela porta do documento, com o contexto do PSC quando o adaptador o pede, e aplica o resultado (E-8, F-ADN-8 a). `now` só
   * vem do teste: sem ele cada passo lê o relógio na hora, porque o tick consulta muitas notas e o início dele não é o instante desta falha.
   */
  private async consultarNaPorta(scope: AccountingScope, doc: FiscalDocument, port: DfeEmissorPort, now?: Date): Promise<Date | null> {
    const full = port.capabilities.assinaturaRemota ? await this.comTentativas(scope, doc) : null;
    const outraChave = full ? motivoOutraChave(this.currentAttempt(full).resultJson) : null;
    if (full && outraChave !== null) {
      await this.resolverOutraChave(scope, full, port, outraChave);
      return null;
    }
    // E-5/E-8: no emissor próprio o partnerRef é a chave montada localmente — o documento ainda SENT (resposta perdida)
    // não a tem gravada, e a consulta pela chave "não depende de resposta anterior": vem do payload da tentativa.
    const ref = doc.partnerRef ?? (full ? chaveDaTentativa(this.currentAttempt(full).payloadJson) : null) ?? attemptRef(doc.id, doc.currentAttemptNo);
    const ctx = full ? await this.ctxDe(scope, full, port, false) : undefined;
    let result: EmissaoResult;
    try {
      result = ctx ? await port.consultar(ref, ctx) : await port.consultar(ref);
    } catch (error) {
      if (await this.contingenciarSeConsultaFalhaHaMuito(scope, doc, port, ctx, error, now ?? new Date())) return null;
      throw error;
    }
    // A SEFAZ respondeu: os 5 min da consulta falhando recomeçam na próxima falha. Sem olhar o `doc`, que o job leu no início do tick.
    if (this.podeContingenciar(doc, port)) await this.repo.updatePollState(scope, doc.id, { pollCommFailingSince: null });
    const invalida = consultaInvalidaDe(result);
    if (invalida) throw invalida;
    if (!isNaoConsta(result)) {
      await this.applyResult(scope, doc, result);
      return null;
    }
    const atual = full ?? (await this.comTentativas(scope, doc));
    if (this.podeContingenciar(doc, port) && this.outraConsultaResolveu(doc, atual)) return null; // o "não consta" é da tentativa consultada: não conta na que veio depois
    const agora = now ?? new Date();
    const { result: decidido, naoConsta } = naoRecebida(this.currentAttempt(atual).resultJson, result, agora);
    if (!naoConsta || !this.podeContingenciar(doc, port) || !this.isEmissaoNormal(atual)) {
      await this.applyResult(scope, doc, decidido, undefined, naoConsta);
      return null;
    }
    // NFC-e normal: a contagem fica gravada, a nota nunca vira `REJECTED` por 217, e a 2ª resposta espaçada contingencia.
    if (naoConsta.naoConsta < NAO_CONSTA_ANTES_DA_CONTINGENCIA) {
      await this.applyResult(scope, doc, result, undefined, naoConsta);
      return new Date(Date.parse(naoConsta.naoConstaEm) + NAO_CONSTA_ESPACO_MS);
    }
    await this.contingenciar(scope, atual, port, ctx, () => this.applyResult(scope, doc, result, undefined, naoConsta));
    return null;
  }

  /** `agora` é a releitura de `doc`: a nota saiu do polling ou já está em outra tentativa, então o desfecho gravado é o que vale. */
  private outraConsultaResolveu(doc: FiscalDocument, agora: FiscalDocument, error?: unknown): boolean {
    if (agora.currentAttemptNo === doc.currentAttemptNo && POLL_STATUS_ABERTOS.includes(agora.status as FiscalDocumentStatus)) return false;
    logger.info('dfe_consulta: outra consulta já resolveu a nota — nada a fazer', {
      documentId: doc.id,
      status: agora.status,
      ...(error ? { falha: descreverErroDePoll(error) } : {}),
    });
    return true;
  }

  /** O documento é uma NFC-e que ainda espera a SEFAZ e a contingência off-line está ligada nesta instalação. */
  private podeContingenciar(doc: FiscalDocument, port: DfeEmissorPort): boolean {
    return doc.kind === 'NFCE' && this.contingencia !== null && Boolean(port.capabilities.contingenciaOffline) && POLL_STATUS_ABERTOS.includes(doc.status as FiscalDocumentStatus);
  }

  /** `tpEmis = 1`: a que já é de contingência (9) não contingencia de novo. */
  private isEmissaoNormal(doc: FiscalDocumentWithAttempts): boolean {
    return tpEmisDaTentativa(this.currentAttempt(doc).payloadJson) === 1;
  }

  /**
   * A consulta da NFC-e normal falhou por COMUNICAÇÃO com a SEFAZ. A 1ª falha marca `pollCommFailingSince`, as seguintes só leem, e a
   * que completa `CONSULTA_FALHANDO_ATE_CONTINGENCIA_MS` contingencia. `true` ⇒ contingenciou aqui. Não contam a falha do
   * transporte local (`DfeTransporteIndisponivelError`) nem erro de código: neles não foi a SEFAZ que calou. Relê o documento porque
   * outra consulta pode ter zerado o relógio depois que o tick o leu.
   */
  private async contingenciarSeConsultaFalhaHaMuito(
    scope: AccountingScope,
    doc: FiscalDocument,
    port: DfeEmissorPort,
    ctx: DfeCallContext | undefined,
    error: unknown,
    agora: Date,
  ): Promise<boolean> {
    if (!isFalhaDeComunicacao(error) || !this.podeContingenciar(doc, port)) return false;
    const atual = await this.repo.findById(scope, doc.id);
    if (!atual || atual.currentAttemptNo !== doc.currentAttemptNo || !this.podeContingenciar(atual, port) || !this.isEmissaoNormal(atual)) return false;
    const desde = atual.pollCommFailingSince;
    if (!desde) {
      await this.repo.updatePollStateWhen(scope, doc.id, { statusIn: POLL_STATUS_ABERTOS }, { pollCommFailingSince: agora });
      return false;
    }
    const falhandoMs = agora.getTime() - desde.getTime();
    if (falhandoMs < CONSULTA_FALHANDO_ATE_CONTINGENCIA_MS) return false;
    logger.warn('dfe_contingencia: a consulta da NFC-e falha por comunicação além do prazo — contingência', { documentId: doc.id, falhandoMs });
    await this.contingenciar(scope, atual, port, ctx);
    return true;
  }

  /**
   * Re-emite a venda off-line pelo MESMO handler do envio (decisão 4: número novo, a normal vira órfã). `antes` grava a evidência que
   * levou até aqui. Duas consultas simultâneas (job e tela) podem chegar juntas: a transação da 2ª falha e desfaz tudo, e
   * `consultarEAplicar` reconhece a corrida. Toda falha sobe tipada (F-PD-4 a).
   */
  private async contingenciar(
    scope: AccountingScope,
    doc: FiscalDocumentWithAttempts,
    port: DfeEmissorPort,
    ctx: DfeCallContext | undefined,
    antes?: () => Promise<void>,
  ): Promise<void> {
    if (!this.contingencia) return;
    try {
      await antes?.();
      const payload = NfePayloadSchema.parse(JSON.parse(this.currentAttempt(doc).payloadJson));
      await this.contingencia(scope, doc, port, {
        kind: doc.kind as FiscalDocumentKind,
        ref: attemptRef(doc.id, doc.currentAttemptNo),
        ambiente: doc.ambiente as DfeAmbiente,
        cnpjEmitente: payload.infNFe.emit.CNPJ,
        partnerAccountRef: null,
        payload,
        ...(ctx ? { ctx: { ...ctx, payload } } : {}),
      });
    } catch (error) {
      throw new DfeContingenciaFalhouError(error);
    }
  }

  /** O backoff da consulta que falha não pode passar da hora em que a venda sai em contingência. `null` ⇒ vale o backoff normal. */
  private async prazoDaContingencia(scope: AccountingScope, doc: FiscalDocument, error: unknown, now: Date): Promise<Date | null> {
    if (doc.kind !== 'NFCE' || !isFalhaDeComunicacao(error)) return null;
    try {
      const desde = (await this.repo.findById(scope, doc.id))?.pollCommFailingSince;
      const prazo = desde ? desde.getTime() + CONSULTA_FALHANDO_ATE_CONTINGENCIA_MS : 0;
      return prazo > now.getTime() ? new Date(prazo) : null;
    } catch {
      return null; // sem a leitura vale o backoff normal: o controle nunca derruba o tick
    }
  }

  /**
   * 539 no envio da tentativa corrente: a nossa chave não existe lá, então a consulta é pela chave que a SEFAZ informou — e só se
   * ela for de uma tentativa anterior deste documento (`tentativaDaChave`). Sem prova, com XML e protocolo que não casam ou com
   * resposta sem desfecho, nada é aplicado: o documento fica como está e o erro leva o motivo à tela (nunca `REJECTED`, F-DEN-2 a).
   */
  private async resolverOutraChave(scope: AccountingScope, doc: FiscalDocumentWithAttempts, port: DfeEmissorPort, xMotivo: string): Promise<void> {
    const parar = (porque: string) => new DfeConsultaInvalidaError(DUPLICIDADE_OUTRA_CHAVE, xMotivo, mensagemOutraChave(xMotivo, porque));
    const chave = chaveDoMotivo(xMotivo);
    if (!chave) throw parar('ela não veio na resposta ou veio ilegível');
    const tentativa = tentativaDaChave(chave, doc.attempts, doc.currentAttemptNo);
    if (!tentativa) throw parar('não há registro de que ela seja uma tentativa anterior desta venda');
    const ctx = await this.ctxDe(scope, doc, port, false, chave);
    const result = await port.consultar(chave, ctx);
    const disse = result.errors.map((e) => `${e.code} ${e.message}`).join('; ') || 'o XML e o protocolo não conferem';
    if (result.status === 'AUTHORIZED' && !ctx?.assinatura) {
      throw new ConflictError(
        'dfe_duplicidade_sem_assinatura: a nota de uma tentativa anterior desta venda está autorizada na SEFAZ; reconecte a assinatura para o sistema remontar o XML e concluir.',
        'DFE_DUPLICIDADE_SEM_ASSINATURA',
      );
    }
    if (result.status === 'PROCESSING' && !isNaoConsta(result) && !consultaInvalidaDe(result)) {
      // ex.: serviço paralisado (108) — não é veredito nem recusa: o job tenta de novo, dentro do teto dele.
      throw new ConflictError(`dfe_duplicidade_sem_resposta: a consulta da chave da tentativa anterior não trouxe resultado (${disse}).`, 'DFE_DUPLICIDADE_SEM_RESPOSTA');
    }
    const desfecho = result.status === 'AUTHORIZED' ? xmlConfereComChave(result.xml, chave) : result.status === 'CANCELLED_AT_FISCO' || result.status === 'DENIED';
    if (!desfecho) {
      throw parar(`a consulta dela não confirmou a nota (${disse})`);
    }
    await this.applyResult(scope, doc, result, undefined, { chaveAdotada: { attemptNo: tentativa.attemptNo, chave } });
  }

  private async comTentativas(scope: AccountingScope, doc: FiscalDocument): Promise<FiscalDocumentWithAttempts> {
    if ('attempts' in doc) return doc as FiscalDocumentWithAttempts;
    const full = await this.repo.findById(scope, doc.id);
    if (!full) throw new Error(`fiscal_document_not_found: ${doc.id}`);
    return full;
  }

  /** POST /api/nfe/dfe/documents/:id/consultar (item 27, tela) — re-consulta UM documento. */
  async consultarUm(scope: AccountingScope, documentId: string): Promise<FiscalDocumentView> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para consultar documento fiscal.');
    }
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    if (doc.status !== 'SENT' && doc.status !== 'PROCESSING') {
      return this.emissionService.getById(scope, documentId); // terminal — nada a consultar
    }
    const port = this.portFor(doc);
    this.assertAmbienteDoDocumento(doc);
    if (!port.capabilities.consultar) {
      throw new ConflictError(
        'dfe_consulta_manual: documento do modo manual — registre o retorno pelo upload do XML da NFS-e autorizada.',
        'DFE_CONSULTA_MANUAL',
      );
    }
    const proxima = await this.consultarEAplicar(scope, doc, port);
    await this.limparFalhaDePoll(scope, doc, proxima); // 4.1: a consulta manual que deu certo devolve o documento ao polling
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * POST /api/nfe/dfe/documents/:id/rearmar-polling (lacunas cf36/3cf5, dono 25/11) — devolve ao job o documento que ele
   * abandonou (`pollGaveUpAt`, teto de tentativas): zera desistência, contagem e backoff, sem consultar agora e sem mudar o
   * status (o destino da nota segue da SEFAZ). A gravação bumpa `updatedAt` e `listPending` exige `updatedAt < agora − DFE_POLL_AFTER_MS`
   * (padrão 2 min): o documento volta à fila em 1 a 2 ticks, não no próximo. O que o job não abandonou (ou já é terminal) não é mexido: devolve a view atual.
   * Se a consulta voltar a falhar, o teto conta de novo a partir de zero.
   */
  async rearmarPoll(scope: AccountingScope, documentId: string): Promise<FiscalDocumentView> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para re-armar a consulta de documento fiscal.');
    }
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    if ((doc.status === 'SENT' || doc.status === 'PROCESSING') && doc.pollGaveUpAt) {
      const pollGaveUpAt = doc.pollGaveUpAt;
      const gaveUpAt = pollGaveUpAt;
      // Lacuna 3cf5 (P1.4/F-PD-5 a): zera também a marca do alerta final (`pollAlertedAt`) — o ciclo recomeça do zero — e audita
      // o re-arme na mesma tx (ação do operador sobre nota fiscal). Só audita se a linha mudou.
      await this.repo.runTransaction(async (tx) => {
        // guarda: só re-arma (e audita) quem AINDA está abandonado — duplo clique ou consulta que acabou de limpar não audita em falso
        const mudou = await this.repo.updatePollStateWhen(
          scope,
          doc.id,
          { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt },
          { pollAttempts: 0, nextPollAt: null, pollGaveUpAt: null, ...EPISODIO_ENCERRADO },
          tx,
        );
        if (!mudou) return;
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'dfe.poll_rearmed',
          targetType: 'fiscal_document',
          targetId: doc.id,
          payload: { documentId: doc.id, unitId: doc.unitId, gaveUpAt: gaveUpAt.toISOString() },
        });
      });
    }
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * Job `dfe_poll_pending` (item 27, JOB-005, Prisma-direto) — varre `SENT|PROCESSING` mais
   * velhos que `olderThan`, reconstrói o escopo de cada documento (mesmo padrão de
   * `accountingSyncReconcile.job.ts`: `resolveAccountingScopeInternal({userId: doc.userId}, doc.unitId)`)
   * e aplica o resultado. Erro de código próprio `dfe_*` = skip+log; qualquer outro = alerta.
   */
  async pollPendingOnce(olderThan: Date, opts: PollPendingOptions = {}): Promise<PollSummary> {
    const now = opts.now ?? new Date();
    const pending = await this.repo.listPending(olderThan, {
      limit: opts.limit ?? POLL_PENDING_LIMIT,
      now,
      rearme: { aposMs: POLL_REARME_INTERVALO_MS, idadeMaxMs: POLL_IDADE_MAX_MS },
    });
    const summary: PollSummary = { total: pending.length, updated: 0, skipped: 0, failed: 0 };
    for (const doc of pending) {
      const scope = resolveAccountingScopeInternal({ userId: doc.userId }, doc.unitId);
      // Porta desabilitada para o TIPO do documento (BE-INCR-NFCE item 5) — não é erro do documento, só não há o que
      // consultar. Skip (o `status` endpoint já avisa disso, por tipo); adiado 1 h para não ocupar a vaga do tick.
      if (!selectDfeEmissor(process.env, doc.kind as FiscalDocumentKind).enabled) {
        summary.skipped++;
        await this.adiarPoll(scope, doc, now);
        continue;
      }
      try {
        // BE-INCR-DFE-MANUAL (itens 9 e 10): o adaptador é o do DOCUMENTO; o que não consulta (modo manual) é pulado.
        const port = resolveEmissorFor(doc.partner, doc.kind as FiscalDocumentKind);
        if (!port.capabilities.consultar) {
          summary.skipped++;
          await this.adiarPoll(scope, doc, now);
          continue;
        }
        const proxima = await this.consultarEAplicar(scope, doc, port, opts.now);
        await this.limparFalhaDePoll(scope, doc, proxima);
        summary.updated++;
      } catch (error) {
        const message = descreverErroDePoll(error);
        if (error instanceof DfeTransporteIndisponivelError) {
          // O transporte local não está de pé (assinador fora): a nota já foi enviada, a consulta nem saiu daqui. Adia sem
          // gastar tentativa e sem tocar a contagem/backoff que o documento já tinha — a caixa desligada à noite não faz o
          // polling desistir (L-…580f).
          logger.warn('dfe_poll_pending: transporte indisponível — documento adiado, sem gastar tentativa', { documentId: doc.id, error: message });
          summary.skipped++;
          // Lacuna 92c5: depois de POLL_TRANSPORTE_ALERTA_APOS_MS adiado, UM alerta por episódio; ao completar POLL_IDADE_MAX_MS
          // adiado (F-PD-3 a) o job desiste e emite o alerta final — UM só (o de 1 h já saiu antes, o final é outro, e único).
          const adiado = await this.adiarPorTransporte(scope, doc, message, now);
          if (adiado === 'alerta') {
            summary.transporteAdiadoAlerta = (summary.transporteAdiadoAlerta ?? 0) + 1;
            (summary.transporteAdiadoIds ??= []).push(doc.id);
          } else if (adiado === 'abandono') {
            contarAbandono(summary, 'abandono_transporte', [doc.id]);
          }
          continue;
        }
        if (error instanceof DfeConsultaInvalidaError) {
          // F-DEN-2 a: a SEFAZ recusou a CONSULTA (chave/ambiente/idade), não a nota, ou respondeu denegação sem protocolo — repetir não cura. Ramo próprio ANTES do
          // `dfe_`-skip (que contaria como `skipped` e esconderia o alerta); `isPermanentPollError` desiste na 1ª ocorrência.
          logger.error('dfe_poll_pending: a consulta não dá veredito e repetir não cura — o job para; ação humana', {
            documentId: doc.id,
            cStat: error.cStat,
            error: message,
          });
          summary.failed++;
        } else if (isDfeSkippableError(error)) {
          logger.warn('dfe_poll_pending: skip (erro de código próprio)', { documentId: doc.id, error: message });
          summary.skipped++;
        } else {
          logger.error('dfe_poll_pending: falha ao consultar documento — alerta', { documentId: doc.id, error: message });
          summary.failed++;
        }
        const prazo = await this.prazoDaContingencia(scope, doc, error, now);
        const desistencia = await this.registrarFalhaDePoll(scope, doc, message, isPermanentPollError(error), now, prazo);
        if (desistencia === 'desistiu') {
          summary.gaveUp = (summary.gaveUp ?? 0) + 1;
          (summary.gaveUpIds ??= []).push(doc.id);
        } else if (desistencia === 'abandono') {
          contarAbandono(summary, 'abandono_desistencia', [doc.id]);
        }
      }
    }
    // Lacunas 3cf5/92c5 (F-PD-2 a): o documento abandonado que passou do teto de idade sai do re-arme e ganha UM alerta final.
    const abandonados = await this.listarAbandonoDefinitivo(now);
    if (abandonados.length > 0) contarAbandono(summary, 'abandono_varredor', abandonados);
    return summary;
  }

  /**
   * Lacunas 3cf5/92c5 (F-PD-2 a, F-PD-5 a) — documentos SENT/PROCESSING abandonados (`pollGaveUpAt`) com idade >= `POLL_IDADE_MAX_MS`
   * que ainda não tiveram o alerta final (`pollAlertedAt` nulo). Só LISTA: lacuna 2374, o "o alerta final saiu" (`pollAlertedAt`) é
   * gravado por `confirmarAlertaDePoll('abandono_varredor')` depois que o webhook entregou — sem entrega o documento volta aqui no
   * tick seguinte e o alerta é refeito (duplicado, nunca perdido). Falha de leitura não derruba o tick.
   */
  private async listarAbandonoDefinitivo(now: Date): Promise<string[]> {
    try {
      const docs = await this.repo.listAbandonoDefinitivo(now, { idadeMaxMs: POLL_IDADE_MAX_MS, limit: POLL_PENDING_LIMIT });
      for (const doc of docs) {
        logger.error('dfe_poll_pending: documento abandonado além do teto de idade — alerta final devido; o job não o re-arma mais (consulta e re-arme manuais seguem valendo)', {
          documentId: doc.id,
          gaveUpAt: doc.pollGaveUpAt?.toISOString(),
        });
      }
      return docs.map((d) => d.id);
    } catch (error) {
      logger.error('dfe_poll_pending: não listou os documentos abandonados além do teto de idade', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * 4.1 — uma falha da consulta: conta, agenda o backoff (`nextPollAt`) ou, no teto/erro permanente, desiste.
   * `'desistiu'` => o job desistiu deste documento neste tick e o alerta é DEVIDO; `'abandono'` => desistiu E o documento já passou do
   * teto de idade (`POLL_IDADE_MAX_MS`): esta desistência é o alerta final (a confirmação grava `pollGaveUpAt` e `pollAlertedAt` juntos,
   * sem 2º alerta do varredor). Lacuna 2374: o "já alertei" só é gravado por `confirmarAlertaDePoll` depois que o webhook entregou —
   * aqui o documento fica com a contagem no teto, no backoff TETO (`nextPollAt = now + POLL_BACKOFF_MAX_MS`, ressalva (d) do revisor
   * do #1414) e SEM `pollGaveUpAt`: continua na fila, e se o alerta não sair a próxima falha (a consulta seguinte, ao fim da janela
   * de 1 h) volta a desistir e a realertar — no máximo ~1×/h por documento. A consulta que der certo resolve a nota e dispensa o alerta.
   *
   * O documento re-armado AUTOMATICAMENTE (já tinha `pollGaveUpAt`, P1.1) que falha de novo volta a `pollGaveUpAt = agora` sem
   * alerta (não repete a cada ciclo de 6 h, P1.2) — sem alerta não há marcador a esperar, então a escrita é direta, condicional ao
   * `pollGaveUpAt` lido (o re-arme manual no meio do tick vence: a falha não o desfaz).
   * Falha ao gravar o controle nunca derruba o tick nem trava os outros documentos: vira `logger.error` e o documento volta na
   * próxima varredura (sem backoff, mas sem head-of-line).
   */
  private async registrarFalhaDePoll(
    scope: AccountingScope,
    doc: FiscalDocument,
    message: string,
    permanente: boolean,
    now: Date,
    /** Teto do próximo horário (a hora de a NFC-e sair em contingência); `null` ⇒ só o backoff. */
    prazo: Date | null = null,
  ): Promise<'desistiu' | 'abandono' | null> {
    const attempts = doc.pollAttempts + 1;
    const lastError = message.slice(0, POLL_LAST_ERROR_MAX);
    const reArmado = doc.pollGaveUpAt != null; // consulta do re-arme automático (P1.1): uma só; falhou de novo, desiste de novo
    const desiste = permanente || reArmado || attempts >= POLL_MAX_ATTEMPTS;
    try {
      if (desiste && reArmado) {
        const gravou = await this.repo.updatePollStateWhen(
          scope,
          doc.id,
          { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: doc.pollGaveUpAt },
          { pollAttempts: attempts, pollLastError: lastError, pollGaveUpAt: now, nextPollAt: null, ...EPISODIO_ENCERRADO },
        );
        if (gravou) {
          logger.warn('dfe_poll_pending: o re-arme automático falhou de novo — próximo ciclo em 6 h, sem novo alerta (consulta manual segue valendo)', {
            documentId: doc.id,
            attempts,
            error: lastError,
          });
        }
        return null;
      }
      if (desiste) {
        const definitivo = now.getTime() - doc.createdAt.getTime() >= POLL_IDADE_MAX_MS;
        const gravou = await this.repo.updatePollStateWhen(
          scope,
          doc.id,
          { statusIn: POLL_STATUS_ABERTOS },
          { pollAttempts: attempts, pollLastError: lastError, nextPollAt: new Date(now.getTime() + POLL_BACKOFF_MAX_MS), ...EPISODIO_ENCERRADO },
        );
        if (!gravou) return null; // a nota foi resolvida no meio da consulta: não há desistência a alertar
        logger.error('dfe_poll_pending: teto de tentativas — alerta devido; o job só para de consultar o documento depois que o webhook entregar (consulta manual segue valendo)', {
          documentId: doc.id,
          attempts,
          permanente,
          definitivo,
          error: lastError,
        });
        return definitivo ? 'abandono' : 'desistiu';
      }
      const delay = Math.min(POLL_BACKOFF_BASE_MS * 2 ** (attempts - 1), POLL_BACKOFF_MAX_MS);
      const nextPollAt = new Date(Math.min(now.getTime() + delay, prazo?.getTime() ?? Infinity));
      await this.repo.updatePollStateWhen(scope, doc.id, { statusIn: POLL_STATUS_ABERTOS }, { pollAttempts: attempts, pollLastError: lastError, nextPollAt, ...EPISODIO_ENCERRADO });
      return null;
    } catch (error) {
      logger.error('dfe_poll_pending: não gravou o controle de retentativa — o documento volta no próximo tick', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /** O documento que não pode ser consultado agora sai da vez por 1 h, sem contar tentativa (a vaga do tick é das outras). */
  private async adiarPoll(scope: AccountingScope, doc: FiscalDocument, now: Date): Promise<void> {
    try {
      await this.repo.updatePollState(scope, doc.id, { nextPollAt: new Date(now.getTime() + POLL_ADIAR_MS) });
    } catch (error) {
      logger.warn('dfe_poll_pending: não adiou o documento que não é consultável', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Lacuna 92c5 — adia por transporte indisponível (1 h, sem tentativa) e guarda o início do episódio em `pollDeferredSince`
   * (1º adiamento; lacuna 6e13); `pollLastError` é só a mensagem. Devolve:
   * - `'alerta'`: este tick deve alertar — o episódio dura `POLL_TRANSPORTE_ALERTA_APOS_MS` ou mais e o alerta ainda não saiu;
   * - `'abandono'` (F-PD-3 a): o episódio completou `POLL_IDADE_MAX_MS` — o alerta final é devido; ENTREGUE, a confirmação
   *   (`'abandono_transporte'`) desiste (`pollGaveUpAt = agora`, episódio encerrado) e grava `pollAlertedAt = agora` como "o alerta
   *   final saiu" (F-PD-5 a). O status não muda;
   * - `null`: só adiou.
   * Só devolve alerta se a gravação do adiamento deu certo — se falha, o próximo tick tenta de novo (melhor alerta atrasado que nenhum).
   *
   * Lacuna 2374: nenhum marcador ("alertado", "desistiu") é gravado aqui — só `confirmarAlertaDePoll`, depois que o webhook entregou.
   * Enquanto um alerta está devido o documento NÃO espera 1 h (`nextPollAt` nulo): o tick seguinte consulta de novo, o transporte
   * segue fora, e o alerta é refeito até a entrega (a confirmação devolve o adiamento de 1 h, ou desiste).
   * Documento já abandonado e re-armado automaticamente (`pollGaveUpAt` preenchido) que cai no transporte só adia: não abre episódio,
   * porque `pollAlertedAt` ali significa "alerta final", não "alerta de 1 h" (F-PD-5 a); o teto de idade do re-arme o limita.
   */
  private async adiarPorTransporte(scope: AccountingScope, doc: FiscalDocument, message: string, now: Date): Promise<'alerta' | 'abandono' | null> {
    const lastError = message.slice(0, POLL_LAST_ERROR_MAX);
    const proximo = new Date(now.getTime() + POLL_ADIAR_MS);
    try {
      if (doc.pollGaveUpAt) {
        await this.repo.updatePollStateWhen(scope, doc.id, { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: doc.pollGaveUpAt }, { nextPollAt: proximo, pollLastError: lastError });
        return null;
      }
      const anterior = doc.pollDeferredSince ? { desde: doc.pollDeferredSince, alertado: doc.pollAlertedAt != null } : null;
      if (anterior && now.getTime() - anterior.desde.getTime() >= POLL_IDADE_MAX_MS) {
        const gravou = await this.repo.updatePollStateWhen(
          scope,
          doc.id,
          { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: null, pollDeferredSince: anterior.desde },
          { nextPollAt: null, pollLastError: lastError },
        );
        if (!gravou) return null;
        logger.error('dfe_poll_pending: transporte indisponível pelo teto de idade — alerta final devido; o job desiste do documento depois que o webhook entregar (consulta e re-arme manuais seguem valendo)', {
          documentId: doc.id,
          adiadoDesde: anterior.desde.toISOString(),
        });
        return 'abandono';
      }
      const alertar = deveAlertarAdiamento(anterior, now, POLL_TRANSPORTE_ALERTA_APOS_MS);
      const gravou = await this.repo.updatePollStateWhen(
        scope,
        doc.id,
        { statusIn: POLL_STATUS_ABERTOS, pollGaveUpAt: null }, // o re-arme/desistência gravados no meio do tick vencem
        { nextPollAt: alertar ? null : proximo, pollLastError: lastError, pollDeferredSince: anterior?.desde ?? now },
      );
      if (!gravou) return null;
      if (alertar) {
        logger.error('dfe_poll_pending: transporte indisponível além da janela de alerta — documento segue adiado', {
          documentId: doc.id,
          adiadoDesde: (anterior?.desde ?? now).toISOString(),
        });
      }
      return alertar ? 'alerta' : null;
    } catch (error) {
      logger.warn('dfe_poll_pending: não adiou o documento de transporte indisponível', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Lacuna 2374 (dono 25/11/2026) — grava o marcador "já alertei" DEPOIS da entrega confirmada do webhook (quem chama é o
   * `DfePollScheduler`, que só aciona isto com `delivered`/`disabled`): `pollGaveUpAt` (desistência: o job para de consultar) ou
   * `pollAlertedAt` (adiamento: volta ao adiamento de 1 h). Lacunas 3cf5/92c5: o alerta final de abandono definitivo segue o mesmo
   * trilho, com o marcador da sua origem (`marcadorDoAlerta`): `pollAlertedAt` = "o alerta final saiu" (F-PD-5 a), e na desistência
   * ou no adiamento pelo teto de idade também `pollGaveUpAt`. Versão incremental de um outbox, sem tabela: o próprio documento é a
   * fila — sem marcador ele volta no tick seguinte e o alerta é refeito.
   *
   * Relê os documentos só para obter o escopo de cada um; a gravação é UMA escrita condicional (`updatePollStateWhen`, ressalva (c)
   * do revisor do #1414) com o estado que originou o alerta no `where` (SENT/PROCESSING e, na desistência, sem `pollGaveUpAt`,
   * com `pollLastError` e a mesma contagem de tentativas; no adiamento, o mesmo episódio e sem `pollAlertedAt`): uma consulta
   * (do job ou manual) que resolveu a nota entre a releitura e a escrita não pode deixar um marcador velho para trás (lacuna 153d). Falha ao
   * gravar vira `logger.error` e o marcador fica sem gravar ⇒ o próximo tick realerta (duplicado, nunca perdido). Devolve
   * quantos marcadores gravou.
   */
  async confirmarAlertaDePoll(tipo: AlertaDePoll, documentIds: readonly string[], now: Date = new Date()): Promise<number> {
    if (documentIds.length === 0) return 0;
    const docs = await this.repo.findManyByIds(documentIds); // só para o escopo de cada linha: a decisão de gravar é da escrita
    let gravados = 0;
    for (const doc of docs) {
      // Compare-and-set: UMA escrita condicional com o estado que originou o alerta no `where` (e não releitura + escrita, com
      // janela no meio). Se uma consulta que deu certo zerou o controle entre a releitura e aqui, nada é gravado.
      const marcador = marcadorDoAlerta(tipo, doc, now);
      if (!marcador) continue; // o documento já não está no estado que originou o alerta: não há o que marcar
      try {
        if (await this.repo.updatePollStateWhen(resolveAccountingScopeInternal({ userId: doc.userId }, doc.unitId), doc.id, marcador.guard, marcador.patch)) gravados++;
      } catch (error) {
        logger.error('dfe_poll_pending: alerta entregue mas o marcador não foi gravado — o próximo tick realerta (duplicado, nunca perdido)', {
          documentId: doc.id,
          tipo,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return gravados;
  }

  /** Consulta que deu certo zera a contagem, o backoff e a desistência, e marca a `proxima` consulta — só escreve se há o que gravar. */
  private async limparFalhaDePoll(scope: AccountingScope, doc: FiscalDocument, proxima: Date | null = null): Promise<void> {
    if (!(proxima || doc.pollAttempts > 0 || doc.nextPollAt || doc.pollGaveUpAt || doc.pollLastError || doc.pollDeferredSince || doc.pollAlertedAt)) return;
    try {
      await this.repo.updatePollState(scope, doc.id, { pollAttempts: 0, nextPollAt: proxima, pollGaveUpAt: null, pollLastError: null, ...EPISODIO_ENCERRADO });
    } catch (error) {
      logger.warn('dfe_poll_pending: não limpou o controle de retentativa após a consulta', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * BE-INCR-DFE-EVENTOS (PR-2, item 18; F-EVT-5 b) — passo de eventos do job `dfe_poll_pending`. Para cada NFS-e
   * `AUTHORIZED*` com `nfseDhProc` dentro do teto de 2 anos (Anexo I [114]) cujo adaptador declara `consultarEventos`,
   * consulta os eventos da chave e aplica o primeiro que cancela (por `dhProc`):
   * - e101101 / e305101 / e105104 → `CANCELLED` como fato do fisco (sem chamar `cancelar`), `cancelledAt` = `dhProc`;
   *   conclui o cancelamento em voo do item 19;
   * - e105102 com `chSubstituta` desconhecida → `CANCELLED` + pendência `substituida_fora_do_luminaris`; com a substituta
   *   conhecida (autorizada ou ainda pendente aqui) nada muda: a autorização dela cancela a original (item 14).
   * PR-3 (item 20; F-EVT-4 b), quando nada cancela: o último entre e101103/e105105 decide — e101103 leva a nota
   * `AUTHORIZED*` a `CANCEL_ANALYSIS` (pedido feito fora do Luminaris ou em voo); e105105 devolve a nota em análise ao
   * status de antes (`statusAntesAnalise`). O e105104 cancela pelo ramo acima. Evento fora do contrato (`EventoNfseSchema`) ou com
   * `dhProc` depois do teto é ignorado com aviso que nomeia a nota por número e série (A3). A nota que não muda é tocada
   * e vai para o fim do rodízio (Q3). Erro de código próprio `dfe_*` = skip+log; qualquer outro = `failed` (alerta).
   */
  async pollEventosOnce(agora: Date = new Date(), limit: number = EVENTOS_POR_TICK): Promise<EventosTickSummary> {
    const summary: EventosTickSummary = {
      consultadas: 0,
      canceladas: 0,
      substituidasFora: 0,
      emAnalise: 0,
      indeferidas: 0,
      ignorados: 0,
      skipped: 0,
      failed: 0,
      avisos: [],
    };
    if (!selectDfeEmissor(process.env, 'NFSE').enabled) return summary;
    const partners = this.partnersComEventos();
    if (partners.length === 0) return summary;
    // Pré-filtro grosso (2 anos e 1 dia); o teto exato é o da janela (fim do dia, America/Sao_Paulo), conferido abaixo.
    const desde = new Date(agora.getTime());
    desde.setUTCFullYear(desde.getUTCFullYear() - 2);
    desde.setUTCDate(desde.getUTCDate() - 1);
    const docs = await this.repo.listParaEventos(desde, limit, partners);
    for (const doc of docs) {
      const scope = resolveAccountingScopeInternal({ userId: doc.userId }, doc.unitId);
      const teto = janelaEventos(scope, { kind: 'NFSE', nfseDhProc: doc.nfseDhProc }, null).substituirTeto;
      if (teto == null || foraDaJanela(teto, agora)) {
        // Revisão #1141 (achado 2): a nota entre o pré-filtro e o teto exato também é tocada — senão o `updatedAt` congela,
        // ela fica no topo do rodízio e ocupa o teto (starvation). Sai sozinha da consulta quando `desde` passar dela.
        summary.skipped++;
        await this.tocarParaRodizio(scope, doc);
        continue;
      }
      let mudou = false;
      try {
        const port = resolveEmissorFor(doc.partner, 'NFSE');
        this.assertAmbienteDoDocumento(doc);
        if (!port.consultarEventos) throw new ValidationError(`dfe_eventos_nao_suportado: o adaptador '${port.name}' não consulta eventos.`, null);
        const brutos: unknown[] = await port.consultarEventos(doc.chaveOuCodigo as string);
        summary.consultadas++;
        mudou = await this.aplicarEventos(scope, doc, brutos, teto, summary);
      } catch (error) {
        if (isDfeSkippableError(error)) {
          logger.warn('dfe_poll_eventos: skip (erro de código próprio)', { documentId: doc.id, error: error instanceof Error ? error.message : String(error) });
          summary.skipped++;
        } else {
          logger.error('dfe_poll_eventos: falha ao consultar os eventos da nota — alerta', {
            documentId: doc.id,
            error: error instanceof Error ? error.message : String(error),
          });
          summary.failed++;
        }
      }
      if (!mudou) await this.tocarParaRodizio(scope, doc);
    }
    return summary;
  }

  /** Os parceiros cujos documentos podem ser consultados: o adaptador de cada nome declara `consultarEventos`. */
  private partnersComEventos(): string[] {
    const env = selectDfeEmissor(process.env, 'NFSE');
    const candidatos = [...new Set([env.port.name, 'null', 'manual'])];
    return candidatos.filter((name) => {
      try {
        const port = resolveEmissorFor(name, 'NFSE');
        return port.capabilities.consultarEventos === true && typeof port.consultarEventos === 'function';
      } catch {
        return false; // sem adaptador para o nome (ou o falso em produção): ninguém a consultar com ele
      }
    });
  }

  /** Item 18 — devolve `true` quando a nota mudou de status (não volta ao rodízio). */
  private async aplicarEventos(
    scope: AccountingScope,
    doc: FiscalDocument,
    brutos: unknown[],
    teto: string,
    summary: EventosTickSummary,
  ): Promise<boolean> {
    const validos: EventoNfse[] = [];
    for (const bruto of brutos) {
      const r = EventoNfseSchema.safeParse(bruto);
      if (!r.success) {
        const tipo = (bruto as { tipo?: unknown } | null)?.tipo;
        summary.ignorados++;
        summary.avisos.push(`${nomeDaNota(doc)}: evento desconhecido (${typeof tipo === 'string' ? tipo : 'sem tipo'}) — ignorado.`);
        continue;
      }
      if (foraDaJanela(teto, new Date(r.data.dhProc))) {
        summary.ignorados++;
        summary.avisos.push(`${nomeDaNota(doc)}: evento ${r.data.tipo} de ${r.data.dhProc} depois do teto de 2 anos (${teto}) — ignorado.`);
        continue;
      }
      validos.push(r.data);
    }
    const quecancelam = validos
      .filter((e): e is EventoNfse & { tipo: EventoQueCancela } => (EVENTOS_QUE_CANCELAM as readonly string[]).includes(e.tipo))
      .sort((a, b) => Date.parse(a.dhProc) - Date.parse(b.dhProc));
    const evento = quecancelam[0];
    if (!evento) {
      // PR-3 (item 20): sem evento que cancele, a análise fiscal decide (e101103 / e105105).
      const desfecho = desfechoDaAnalise(validos, doc.status);
      if (desfecho === 'entrar') {
        await raceToConflict(() => this.entrarEmAnalise(scope, doc, null, null));
        summary.emAnalise++;
        return true;
      }
      if (desfecho === 'indeferir') {
        await raceToConflict(() => this.indeferirAnalise(scope, doc, null));
        summary.indeferidas++;
        return true;
      }
      return false;
    }
    // PR-3: o deferimento (e105104) de uma análise pedida aqui guarda o motivo do pedido (cMotivo/xMotivo do e101103).
    const motivo = this.motivoDaAnalise(doc);
    if (evento.tipo === 'e105102') {
      if (await this.substitutaConhecida(scope, doc, evento.chSubstituta)) return false;
      await raceToConflict(() => this.markCancelled(scope, doc, motivo.cMotivo, motivo.xMotivo, new Date(evento.dhProc), 'e105102'));
      summary.canceladas++;
      summary.substituidasFora++;
      return true;
    }
    await raceToConflict(() => this.markCancelled(scope, doc, motivo.cMotivo, motivo.xMotivo, new Date(evento.dhProc), evento.tipo));
    summary.canceladas++;
    return true;
  }

  /** PR-3 — o motivo do pedido de análise gravado na entrada em `CANCEL_ANALYSIS`; fora dela, nenhum (resíduo do PR-2). */
  private motivoDaAnalise(doc: FiscalDocument): { cMotivo: 1 | 2 | 9 | null; xMotivo: string | null } {
    if (doc.status !== 'CANCEL_ANALYSIS') return { cMotivo: null, xMotivo: null };
    const c = doc.cancelMotivo;
    return { cMotivo: c === 1 || c === 2 || c === 9 ? c : null, xMotivo: doc.cancelReason };
  }

  /**
   * e105102 (Anexo II [3]) — a substituta é "conhecida" quando o Luminaris tem a nota da `chSubstituta` ou um substituto
   * desta original ainda vivo (pendente, sem chave): a autorização dela é que cancela a original, na tx do item 14.
   */
  private async substitutaConhecida(scope: AccountingScope, doc: FiscalDocument, chSubstituta: string): Promise<boolean> {
    if (await this.repo.findByChaveOuCodigo(scope, chSubstituta)) return true;
    const substituto = await this.repo.findSubstituteOf(scope, doc.id);
    return substituto != null && substituto.status !== 'REJECTED' && substituto.status !== 'CANCELLED';
  }

  /** Q3 — a nota consultada que não mudou é tocada (`updatedAt`) e vai para o fim do rodízio; se mudou no meio, nada a adiar. */
  private async tocarParaRodizio(scope: AccountingScope, doc: FiscalDocument): Promise<void> {
    try {
      await this.repo.transition(scope, doc.id, { status: doc.status as FiscalDocumentStatus, whenStatusIn: [doc.status as FiscalDocumentStatus] });
    } catch (error) {
      logger.warn('dfe_poll_eventos: a nota mudou de status durante o tick — nada a adiar', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * POST /api/nfe/dfe/documents/:id/reenviar (item 26) — só de `REJECTED`. Cria tentativa n+1 com
   * `ref` novo, payload REMONTADO (perfil/venda corrigidos); a tentativa n permanece intacta —
   * `appendAttempt` cria uma linha NOVA, nunca sobrescreve a anterior (garantia do repositório).
   */
  async reenviar(scope: AccountingScope, documentId: string, liberacaoAliquotaIss?: LiberacaoAliquotaIss): Promise<FiscalDocumentView> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para reenviar documento fiscal.');
    }
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    if (!REENVIAVEIS.includes(doc.status as FiscalDocumentStatus)) {
      throw new ValidationError(`reenvio_bloqueado: só é possível reenviar um documento REJECTED ou PENDING_SIGNATURE (status atual: ${doc.status}).`, {
        faltantes: [`status atual é ${doc.status}, esperado REJECTED ou PENDING_SIGNATURE`],
      });
    }
    await this.enviarDeNovo(scope, doc, liberacaoAliquotaIss);
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * Decisão 5 de D-2026-10-29-X10A-PR7-9-FORKS — o gancho do callback OAuth (`PscCredentialService.setOnAuthorized`):
   * envia as `PENDING_SIGNATURE` da unidade recém-reautorizada, na ordem de criação (quem espera sem número o recebe
   * nessa ordem — nenhum salto). Falha de uma nota não para as outras: ela fica como está e o operador vê na lista.
   */
  async enviarPendentesDaUnidade(scope: AccountingScope): Promise<{ enviadas: number; falhas: number }> {
    const pendentes = (await this.repo.listByStatus(scope, 'PENDING_SIGNATURE')).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    let enviadas = 0;
    let falhas = 0;
    for (const p of pendentes) {
      try {
        const doc = await this.repo.findById(scope, p.id);
        if (!doc || doc.status !== 'PENDING_SIGNATURE') continue;
        await this.enviarDeNovo(scope, doc);
        enviadas++;
      } catch (error) {
        falhas++;
        logger.warn('dfe_pending_signature: envio da pendente falhou depois da reautorização — fica para o reenviar', {
          documentId: p.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { enviadas, falhas };
  }

  /**
   * Corpo do reenvio (REJECTED e PENDING_SIGNATURE), sem a policy — quem chama já a checou (rota) ou é o callback OAuth da
   * própria unidade. A nota que esperava a assinatura SEM número consome o número AQUI, na tx do envio (E-13: nada é
   * consumido antes de a nota poder sair).
   */
  private async enviarDeNovo(scope: AccountingScope, doc: FiscalDocumentWithAttempts, liberacaoAliquotaIss?: LiberacaoAliquotaIss): Promise<void> {
    const port = this.portFor(doc);
    // BE-INCR-DFE-TPAMB (F-AMB-2 a): a porta do env aponta para o ambiente do env; documento de outro ambiente
    // não sai por ela (uma nota de teste sairia como produção). O operador cancela e emite de novo.
    const envSelection = selectDfeEmissor(process.env, doc.kind as FiscalDocumentKind);
    if (envSelection.port.name === doc.partner && envSelection.ambiente !== doc.ambiente) {
      throw new ValidationError('reenvio_bloqueado: ambiente_divergente', {
        faltantes: [`documento em ${doc.ambiente}, emissão configurada em ${envSelection.ambiente ?? 'nenhum'}`],
      });
    }

    // E-6 (F-PSC-5 a): sem assinatura viva (inclusive token ainda vencido) o reenvio é 400 e o documento não muda.
    const assinatura = port.capabilities.assinaturaRemota ? await this.ctxDe(scope, doc, port, true) : undefined;

    const remontado = doc.kind === 'NFSE' ? await this.reenvioDps(scope, doc, port, liberacaoAliquotaIss) : await this.reenvioNfe(scope, doc, port);
    const { cnpjEmitente, partnerAccountRef } = remontado;
    const aliquotaIssLiberada = 'aliquotaIssLiberada' in remontado ? remontado.aliquotaIssLiberada : undefined;
    let payload: DpsPayload | DpsManualPayload | NfePayload | NfePayloadSemNumeracao = remontado.payload;
    const numerarAgora = doc.kind !== 'NFSE' && doc.numero == null && !port.capabilities.numbersDps;

    const nextAttemptNo = doc.currentAttemptNo + 1;
    const ref = attemptRef(doc.id, nextAttemptNo);
    let numero: bigint | undefined;
    await raceToConflict(() =>
      this.repo.runTransaction(async (tx) => {
        if (numerarAgora) {
          numero = await this.repo.nextNumber(scope, doc.kind as FiscalDocumentKind, doc.ambiente as DfeAmbiente, doc.serie, tx);
          payload = NfePayloadSchema.parse(numerarNfe(payload as NfePayloadSemNumeracao, Number(numero), gerarCnf(Number(numero))));
        }
        await this.repo.appendAttempt(
          scope,
          {
            documentId: doc.id,
            attemptNo: nextAttemptNo,
            payloadJson: JSON.stringify(payload),
            certFingerprintSha256: impressaoDigitalDaAssinatura(assinatura?.assinatura),
          },
          tx,
        );
        await this.repo.transition(
          scope,
          doc.id,
          {
            status: 'SENT',
            currentAttemptNo: nextAttemptNo,
            errorsJson: null,
            ...(numero !== undefined ? { numero } : {}),
            // F-DFE-14 (a): perfil ou cliente podem ter mudado; o relatório de ISS lê a retenção do documento.
            ...('infDPS' in payload ? { tpRetISSQN: payload.infDPS.valores.trib.tribMun.tpRetISSQN } : {}),
            ...(doc.contingenciaSuplJson ? { contingenciaSuplJson: null } : {}), // X10a PR-9: a chave nova invalida o QR off-line
            whenStatusIn: [doc.status as FiscalDocumentStatus], // o callback e a rota podem disputar a mesma pendente
          },
          tx,
        );
        if (aliquotaIssLiberada) await this.auditService.append(tx, scope, eventoAliquotaLiberada(scope, doc.id, nextAttemptNo, aliquotaIssLiberada));
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'dfe.emitted',
          targetType: 'fiscal_document',
          targetId: doc.id,
          payload: { documentId: doc.id, kind: doc.kind, attemptNo: nextAttemptNo, ref, vServCents: String(doc.vServCents), ambiente: doc.ambiente },
        });
      }),
    );

    // Pós-commit, mesma regra do ciclo SENT original (item 20): falha de rede grava errorsJson, sem tentativa automática
    // n+2; sessão do PSC vencida ⇒ PENDING_SIGNATURE; resultado síncrono aplicado pelo applyResult (F-ADN-5 a).
    await enviarTentativa(
      this.repo,
      (s, d, r) => this.applyResult(s, d, r),
      scope,
      { ...doc, status: 'SENT', currentAttemptNo: nextAttemptNo, numero: numero ?? doc.numero },
      port,
      {
        kind: doc.kind as FiscalDocumentKind,
        ref,
        ambiente: doc.ambiente as DfeAmbiente,
        cnpjEmitente,
        partnerAccountRef,
        payload,
        ...(assinatura ? { ctx: { ...assinatura, payload } } : {}),
      },
      'dfe_reenvio_failed',
      this.contingencia,
    );
  }

  /** Reenvio da NFS-e: DPS remontada com o MESMO nDPS (a numeração não é reconsumida). Extraído do `reenviar` sem mudança. */
  private async reenvioDps(
    scope: AccountingScope,
    doc: FiscalDocumentWithAttempts,
    port: DfeEmissorPort,
    liberacaoAliquotaIss?: LiberacaoAliquotaIss,
  ): Promise<{ payload: DpsPayload | DpsManualPayload; cnpjEmitente: string; partnerAccountRef: string | null; aliquotaIssLiberada?: AliquotaIssLiberada }> {
      const reassembled = await this.emissionService.reassembleGroupForReenvio(
        scope,
        doc.saleId,
        doc.kind as FiscalDocumentKind,
        doc.cTribNac,
        doc.ambiente as DfeAmbiente,
        doc.saleKey, // BE-INCR-PACOTE-VALIDADE (L2, dono 03/10): nota de saldo vencido remonta pelo vencimento
        liberacaoAliquotaIss,
      );
      // BE-INCR-DFE-EVENTOS (review B1): a remontagem não conhece o `subst` — a substituta reenviada tem de continuar
      // substituindo a original (chave da original + substMotivo/substReason; E0078 validado pelo DpsSubstSchema abaixo).
      if (doc.substitutesDocumentId) {
        const original = await this.repo.findById(scope, doc.substitutesDocumentId);
        reassembled.payload = {
          ...reassembled.payload,
          infDPS: {
            ...reassembled.payload.infDPS,
            subst: {
              chSubstda: original?.chaveOuCodigo ?? '',
              cMotivo: doc.substMotivo as SubstMotivo,
              ...(doc.substReason ? { xMotivo: doc.substReason } : {}),
            },
          },
        };
      }
      // A numeração NÃO é reconsumida no reenvio — é a MESMA DPS, uma nova tentativa de envio dela.
      const payload = port.capabilities.numbersDps
        ? DpsManualPayloadSchema.parse(toManualDps(reassembled.payload)) // F-MAN-4 a: o portal numera
        : DpsPayloadSchema.parse(
            doc.numero != null
              ? { ...reassembled.payload, infDPS: { ...reassembled.payload.infDPS, nDPS: Number(doc.numero) } }
              : reassembled.payload,
          );

      assertTpAmb(payload, doc.ambiente as DfeAmbiente);
    return { payload, cnpjEmitente: reassembled.cnpjEmitente, partnerAccountRef: reassembled.partnerAccountRef, aliquotaIssLiberada: reassembled.aliquotaIssLiberada };
  }

  /**
   * BE-INCR-NFCE (nó X10a, PR-4; EMENDA-3 F-NFCE-E3-2 a) — reenvio da NF-e/NFC-e rejeitada com o número AMARRADO ao
   * documento: mesma série e mesmo nNF (a rejeitada é descartada e "pode ser corrigida e novamente transmitida", MOC VG
   * §5.1.6). O cNF é sorteado de novo e a chave recalculada com o `dhEmi` do reenvio (dono, 26/10: "Sortear novo"). Número
   * com pedido de inutilização REQUESTED/HOMOLOGATED ⇒ 409 `DFE_NUMERO_INUTILIZADO` (dono, 26/10: depois de inutilizar o
   * número de uma rejeitada, o reenvio dela é recusado).
   */
  private async reenvioNfe(
    scope: AccountingScope,
    doc: FiscalDocumentWithAttempts,
    port: DfeEmissorPort,
  ): Promise<{ payload: NfePayload | NfePayloadSemNumeracao; cnpjEmitente: string; partnerAccountRef: string | null }> {
    const kind = doc.kind as 'NFE' | 'NFCE';
    const ambiente = doc.ambiente as DfeAmbiente;
    if (doc.numero != null) {
      const faixa = { kind, ambiente, serie: doc.serie, nIni: doc.numero, nFin: doc.numero };
      const inutilizacoes = await this.voidRepo.findOverlapping(scope, faixa, OCCUPYING_VOID_STATUSES);
      if (inutilizacoes.length > 0) {
        throw new ConflictError(
          `reenvio_bloqueado: o número ${doc.numero} da série ${doc.serie} tem pedido de inutilização (${inutilizacoes[0].status}).`,
          'DFE_NUMERO_INUTILIZADO',
        );
      }
    }
    const reassembled = await this.emissionService.reassembleNfeForReenvio(scope, doc.saleId, kind, ambiente);
    const { infNFe } = reassembled.payload;
    let semNumero: NfePayloadSemNumeracao = { ...reassembled.payload, infNFe: { ...infNFe, ide: { ...infNFe.ide, serie: doc.serie } } };
    // X10a PR-9 (decisão 10): a NFC-e de contingência rejeitada volta com o mesmo número e série e cNF novo, e continua de
    // contingência — tpEmis=9, dhCont/xJust e o dhEmi da emissão off-line (Anexo IV p. 11: "gerar novamente o arquivo com
    // a mesma numeração e série"). Manter o dhEmi segura o 110112 da órfã (5P31-20 rej. 914: substituta > 2 h da original).
    const corrente = doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo);
    const anterior = corrente ? (JSON.parse(corrente.payloadJson) as { infNFe?: { ide?: Record<string, unknown> } }).infNFe?.ide : undefined;
    if (anterior?.tpEmis === 9 && typeof anterior.dhEmi === 'string' && typeof anterior.dhCont === 'string' && typeof anterior.xJust === 'string') {
      semNumero = emContingencia(semNumero, { dhEmi: anterior.dhEmi, dhCont: anterior.dhCont, xJust: anterior.xJust });
    }
    const payload =
      !port.capabilities.numbersDps && doc.numero != null
        ? NfePayloadSchema.parse(numerarNfe(semNumero, Number(doc.numero), gerarCnf(Number(doc.numero))))
        : NfePayloadSemNumeracaoSchema.parse(semNumero);
    if (payload.infNFe.ide.tpAmb !== tpAmbFor(ambiente)) {
      throw new Error(`dfe_tpamb_invariant: NF-e com tpAmb=${payload.infNFe.ide.tpAmb} num documento de ${ambiente}.`);
    }
    return { payload, cnpjEmitente: reassembled.cnpjEmitente, partnerAccountRef: reassembled.partnerAccountRef };
  }

  /**
   * POST /api/nfe/dfe/documents/:id/cancelar (item 29) — só de `AUTHORIZED`. Nunca toca a venda
   * nem o razão (ADR §7 item 5) — só o documento fiscal e, se autorizado em produção, a
   * proveniência que ele havia anexado (F-DFE-18, soft-delete, sem apagar lançamento nenhum).
   *
   * BE-INCR-NFCE (nó X10a, item 27): a NF-e/NFC-e cancela pelo 110111 com `xJust`; a NFS-e segue com `cMotivo`/`xMotivo`.
   * O corpo da outra forma é 400 (`dfe_cancel_corpo_do_tipo`) — parâmetro aceito e ignorado é bug.
   *
   * BE-INCR-DFE-EVENTOS (nó X11, PR-3, item 20; F-EVT-4 b; dono 07/11): `analiseFiscal: true` (só NFS-e) pede a Solicitação
   * de Análise Fiscal para Cancelamento (e101103, Anexo II [4]) em vez do e101101 — o operador confirmou depois do 409
   * `DFE_CANCEL_OUT_OF_WINDOW` (espelho do Guia do Emissor Web v1.2 §5.3). Registrada (`ANALYSIS_REQUESTED`) → a nota vai a
   * `CANCEL_ANALYSIS`; em voo (`PROCESSING`) → 202 do item 19, o job conclui; rejeitada → 409 `DFE_CANCEL_REJECTED`. Sem a
   * capacidade `analiseFiscal` no adaptador → 409 `DFE_ANALISE_NAO_SUPORTADA` antes da porta.
   */
  async cancelar(
    scope: AccountingScope,
    documentId: string,
    input: { cMotivo: 1 | 2 | 9; xMotivo: string; analiseFiscal?: true } | { xJust: string },
  ): Promise<FiscalDocumentView & { avisos: string[] }> {
    if (!this.policy.canCancelFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para cancelar documento fiscal.');
    }
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    const cancelInput = cancelInputDoTipo(doc.kind as FiscalDocumentKind, input);
    const analiseFiscal = cancelInput.kind === 'NFSE' && cancelInput.analiseFiscal === true;
    if (!AUTHORIZED_STATUSES.includes(doc.status as FiscalDocumentStatus)) {
      // PR-3: com a análise fiscal pendente o fisco recusa o cancelamento direto (Anexo II, matriz `RN EVENTOSxEVENTOS` [8]).
      const pendente = doc.status === 'CANCEL_ANALYSIS' ? ' — a análise fiscal do cancelamento está pendente (matriz [8] do Anexo II)' : '';
      throw new ValidationError(`cancelamento_bloqueado: só é possível cancelar um documento AUTHORIZED (status atual: ${doc.status})${pendente}.`, {
        faltantes: [`status atual é ${doc.status}, esperado AUTHORIZED`],
      });
    }
    const port = this.portFor(doc);
    this.assertAmbienteDoDocumento(doc);
    if (!port.capabilities.cancelar) {
      throw new ConflictError(
        'dfe_cancelamento_manual: documento do modo manual — registre o cancelamento com o XML do evento (cancelamento-manual).',
        'DFE_CANCEL_MANUAL',
      );
    }
    if (analiseFiscal && !port.capabilities.analiseFiscal) {
      throw new ConflictError(
        `dfe_analise_nao_suportada: o adaptador '${port.name}' não pede a análise fiscal do cancelamento (e101103).`,
        'DFE_ANALISE_NAO_SUPORTADA',
      );
    }
    // BE-INCR-DFE-EVENTOS item 19: com um cancelamento em voo há menos de 24 h (Q1), o 2º pedido não chega à porta.
    if (cancelamentoEmVoo(doc.cancelRequestedAt, new Date())) {
      throw new ConflictError(
        `dfe_cancel_em_andamento: o cancelamento da ${nomeDaNota(doc)} já foi pedido e o fisco ainda não respondeu — aguarde a consulta de eventos.`,
        'DFE_CANCEL_EM_ANDAMENTO',
      );
    }

    // BE-INCR-DFE-EVENTOS item 5 (F-EVT-1 a): fora da janela CONFIGURADA a operação segue para a porta e só avisa —
    // quem recusa é o fisco (E0822 → OUT_OF_WINDOW, item 6). O prazo é parâmetro do município (Anexo II RN E0822 [28]).
    const { janela } = await this.emissionService.getById(scope, documentId);
    // BE-INCR-NFCE item 27 (F-NFCE-10 a): a mesma política na NF-e/NFC-e, com a janela do ramo 55/65 (24 h / 30 min).
    const avisos = foraDaJanela(janela.cancelarAte, new Date()) ? [AVISO_FORA_DA_JANELA] : [];

    const partnerRef = doc.partnerRef ?? attemptRef(doc.id, doc.currentAttemptNo);
    // E-6 / E-7: o 110111 é assinado pelo PSC — sem assinatura viva é 400 antes de qualquer chamada ao fisco.
    const ctx = await this.ctxDe(scope, doc, port, true);
    let result: CancelResult;
    try {
      result = ctx ? await port.cancelar(partnerRef, cancelInput, ctx) : await port.cancelar(partnerRef, cancelInput);
    } catch (error) {
      if (isSessaoPscVencida(error)) throw bloqueioSessaoPsc((error as AssinaturaRemotaError).code as 'CREDENCIAL_EXPIRADA' | 'CREDENCIAL_REVOGADA');
      throw error;
    }

    // PR-3 (contrato do `CancelResult`): o pedido de análise só responde ANALYSIS_REQUESTED | REJECTED | PROCESSING, e o
    // cancelamento direto nunca responde ANALYSIS_REQUESTED. Fora disso o adaptador quebrou o contrato — nada é escrito.
    const contratoQuebrado = analiseFiscal
      ? result.status === 'CANCELLED' || result.status === 'OUT_OF_WINDOW'
      : result.status === 'ANALYSIS_REQUESTED';
    if (contratoQuebrado) {
      throw new Error(`dfe_cancel_result_contrato: o adaptador '${port.name}' respondeu ${result.status} a um ${analiseFiscal ? 'pedido de análise fiscal (e101103)' : 'cancelamento'}.`);
    }

    // Q1: um pedido vencido (> 24 h, sem evento) que agora teve resposta definitiva deixa de estar em voo.
    if (result.status === 'OUT_OF_WINDOW' || result.status === 'REJECTED') await this.encerrarPedidoEmVoo(scope, doc);
    if (result.status === 'OUT_OF_WINDOW') {
      // PR-3: na NFS-e o caminho oficial fora do prazo é a análise fiscal (Guia §5.3) — a mensagem diz como pedi-la.
      const comoPedir = port.capabilities.analiseFiscal ? ' Para pedir a análise fiscal do cancelamento (e101103), repita com analiseFiscal: true.' : '';
      throw new ConflictError(
        cancelInput.kind === 'NFSE'
          ? `prazo do município (E0822): fora da janela de cancelamento.${comoPedir}`
          : 'prazo de cancelamento (501): o fisco recusou o cancelamento fora do prazo.',
        'DFE_CANCEL_OUT_OF_WINDOW',
      );
    }
    if (result.status === 'REJECTED') {
      // item 6: o código do fisco (E0823/E0824/E0827/E0840…) vai na mensagem, não só o texto.
      const detail = result.errors.map((e) => `${e.code}: ${e.message}`).join('; ') || 'sem detalhe do parceiro';
      throw new ConflictError(
        `${analiseFiscal ? 'Pedido de análise fiscal do cancelamento' : 'Cancelamento'} rejeitado pelo parceiro: ${detail}`,
        'DFE_CANCEL_REJECTED',
      );
    }
    if (result.status === 'ANALYSIS_REQUESTED' && cancelInput.kind === 'NFSE') {
      // PR-3 (item 20): o fisco registrou o e101103 — a nota segue válida até o e105104 (deferido) ou o e105105 (indeferido).
      await raceToConflict(() => this.entrarEmAnalise(scope, doc, cancelInput.cMotivo, cancelInput.xMotivo));
      return { ...(await this.emissionService.getById(scope, documentId)), avisos };
    }
    if (result.status === 'PROCESSING') {
      // BE-INCR-DFE-EVENTOS item 19 (fecha L5): na NFS-e o pedido fica em voo e o job de eventos (item 18) conclui.
      // NF-e/NFC-e ficam fora do X11 (BRIEF §7): seguem "ainda não decidido", sem escrita.
      if (cancelInput.kind !== 'NFSE') {
        throw new ConflictError('Cancelamento ainda em processamento no parceiro — consulte novamente mais tarde.', 'DFE_CANCEL_PROCESSING');
      }
      await raceToConflict(() =>
        this.repo.transition(scope, doc.id, { status: doc.status as FiscalDocumentStatus, cancelRequestedAt: new Date(), whenStatusIn: AUTHORIZED_STATUSES }),
      );
      return { ...(await this.emissionService.getById(scope, documentId)), avisos: [...avisos, AVISO_CANCEL_EM_ANDAMENTO] };
    }

    // CANCELLED
    await raceToConflict(() =>
      cancelInput.kind === 'NFSE'
        ? this.markCancelled(scope, doc, cancelInput.cMotivo, cancelInput.xMotivo, new Date(), 'e101101')
        : this.markCancelled(scope, doc, null, cancelInput.xJust),
    );
    return { ...(await this.emissionService.getById(scope, documentId)), avisos };
  }

  /**
   * Ramo CANCELLED (item 29), compartilhado com o cancelamento manual (BE-INCR-DFE-MANUAL item 13). Status re-checado
   * DENTRO da escrita (`whenStatusIn`). Nunca toca venda nem razão; só aposenta a proveniência.
   * `cancelledAt`: no manual, o `dhProc` do evento (BE-INCR-DFE-EVENTOS item 7); por máquina, o instante do registro.
   * NF-e/NFC-e (BE-INCR-NFCE item 27): `cMotivo` null — o 110111 não tem código de motivo, só o `xJust` (em `cancelReason`).
   */
  private async markCancelled(
    scope: AccountingScope,
    doc: FiscalDocument,
    cMotivo: 1 | 2 | 9 | null,
    xMotivo: string | null,
    cancelledAt: Date = new Date(),
    /** BE-INCR-DFE-EVENTOS (PR-2, decisão do dono 07/11 Q2) — o evento da NFS-e que cancelou. NF-e/NFC-e: ausente. */
    evento?: EventoQueCancela,
  ): Promise<void> {
    await this.repo.runTransaction(async (tx) => {
      await this.repo.transition(scope, doc.id, {
        status: 'CANCELLED',
        cancelledAt,
        cancelMotivo: cMotivo,
        cancelReason: xMotivo,
        saleKey: `cancelled:${doc.id}:${doc.saleId}`, // rename-on-cancel libera o @@unique (F-DFE-16 b)
        ...(evento ? { cancelEvento: evento } : {}),
        statusAntesAnalise: null, // PR-3: o deferimento (e105104) encerra a análise
        // PR-3 (item 20): o e105104 cancela a nota em análise fiscal; o fato do fisco vence também nos demais eventos.
        whenStatusIn: NOTA_VALIDA_STATUSES,
      }, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'dfe.cancelled',
        targetType: 'fiscal_document',
        targetId: doc.id,
        payload: {
          documentId: doc.id,
          ...(cMotivo == null ? {} : { cMotivo: String(cMotivo) }),
          ...(evento ? { evento } : {}),
        },
      });
    });
    await this.contabilizarIssRetido(scope, doc.id);

    if (doc.sourceDocumentId) {
      await this.postingService.retireSourceDocument(scope, doc.sourceDocumentId, `dfe_cancelled:${cMotivo ?? evento ?? '110111'}`);
    }
  }

  /**
   * PR-3 (item 20; F-EVT-4 b) — o fisco registrou a Solicitação de Análise Fiscal para Cancelamento (e101103, Anexo II [4]):
   * `AUTHORIZED*` → `CANCEL_ANALYSIS`, guardando o status de antes (`statusAntesAnalise`, dono 07/11) e o motivo do pedido
   * (`cancelMotivo`/`cancelReason`; `null` quando o pedido veio de fora e só o evento chegou). Sai de voo (item 19). A nota
   * continua válida: a proveniência NÃO é aposentada. Gate de status dentro da tx (`whenStatusIn`).
   */
  private async entrarEmAnalise(scope: AccountingScope, doc: FiscalDocument, cMotivo: 1 | 2 | 9 | null, xMotivo: string | null): Promise<void> {
    await this.repo.runTransaction(async (tx) => {
      await this.repo.transition(
        scope,
        doc.id,
        {
          status: 'CANCEL_ANALYSIS',
          statusAntesAnalise: doc.status,
          cancelMotivo: cMotivo,
          cancelReason: xMotivo,
          cancelRequestedAt: null,
          whenStatusIn: AUTHORIZED_STATUSES,
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: DFE_CANCEL_ANALYSIS_EVENT,
        targetType: 'fiscal_document',
        targetId: doc.id,
        payload: { documentId: doc.id, evento: 'e101103', ...(cMotivo == null ? {} : { cMotivo: String(cMotivo) }) },
      });
    });
  }

  /**
   * PR-3 (item 20) — o fisco indeferiu a análise (e105105, Anexo II [6]): `CANCEL_ANALYSIS` → o status de antes
   * (`statusAntesAnalise`; ausente = `AUTHORIZED`). Limpa o motivo do pedido (a nota não foi cancelada) e a marca de voo.
   * `cMotivo` = o da resposta (1 indeferido | 2 indeferido sem análise de mérito, XSD `TSCodJustAnaliseFiscalCancIndef`),
   * quando conhecido (XML do manual); o job não o tem.
   */
  private async indeferirAnalise(scope: AccountingScope, doc: FiscalDocument, cMotivo: 1 | 2 | null): Promise<void> {
    const volta: FiscalDocumentStatus = doc.statusAntesAnalise === 'AUTHORIZED_DIVERGENT' ? 'AUTHORIZED_DIVERGENT' : 'AUTHORIZED';
    await this.repo.runTransaction(async (tx) => {
      await this.repo.transition(
        scope,
        doc.id,
        {
          status: volta,
          statusAntesAnalise: null,
          cancelMotivo: null,
          cancelReason: null,
          cancelRequestedAt: null,
          whenStatusIn: ['CANCEL_ANALYSIS'],
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: DFE_CANCEL_ANALYSIS_EVENT,
        targetType: 'fiscal_document',
        targetId: doc.id,
        payload: { documentId: doc.id, evento: 'e105105', ...(cMotivo == null ? {} : { cMotivo: String(cMotivo) }) },
      });
    });
  }

  /** Q1 — o pedido em voo vencido teve resposta definitiva num 2º pedido: sai de voo (a pendência some). */
  private async encerrarPedidoEmVoo(scope: AccountingScope, doc: FiscalDocument): Promise<void> {
    if (doc.cancelRequestedAt == null) return;
    await raceToConflict(() =>
      this.repo.transition(scope, doc.id, { status: doc.status as FiscalDocumentStatus, cancelRequestedAt: null, whenStatusIn: AUTHORIZED_STATUSES }),
    );
  }

  /**
   * POST /api/nfe/dfe/webhook/:partner (item 28, F-DFE-12) — corpo bruto. Inválido (assinatura,
   * adaptador sem webhook, ou `:partner` diferente do parceiro habilitado) ⇒ 401 SEM EFEITO
   * (0 escrita). Válido ⇒ "acorda" a re-consulta do `partnerRef` — o corpo do webhook NUNCA
   * transiciona estado sozinho, só reusa a mesma `applyResult` que o poll job usa.
   *
   * Nenhum adaptador deste BRIEF (Null/File) declara `capabilities.webhook` — item 28 é testável
   * hoje só pelo caminho 401 (o próprio texto do BRIEF: "Null/File ⇒ 401 sempre"). O caminho
   * "válido" fica sem cobertura de integração até existir um parceiro real com webhook.
   */
  async webhookReceived(partner: string, headers: Record<string, string | undefined>, rawBody: Buffer): Promise<{ status: number }> {
    // BE-INCR-NFCE item 5: a seleção é por tipo — vale a do primeiro tipo cujo adaptador habilitado é este parceiro.
    const selection = FISCAL_DOCUMENT_KINDS.map((kind) => selectDfeEmissor(process.env, kind)).find(
      (sel) => sel.enabled && sel.port.name === partner,
    );
    if (!selection || !selection.port.capabilities.webhook) {
      return { status: 401 };
    }
    const verification = selection.port.verifyWebhook(headers, rawBody);
    if (!verification.ok) {
      return { status: 401 };
    }
    const doc = await this.repo.findByPartnerRef(verification.partnerRef);
    if (!doc) {
      // partnerRef válido mas sem documento vivo correspondente — nada a acordar; ainda 200 (o
      // parceiro não deve reenviar o mesmo webhook por isso).
      return { status: 200 };
    }
    const scope = resolveAccountingScopeInternal({ userId: doc.userId }, doc.unitId);
    try {
      const result = await selection.port.consultar(verification.partnerRef);
      await this.applyResult(scope, doc, result);
    } catch (error) {
      logger.error('webhook DFE: falha ao re-consultar — deixado para o poll job', {
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return { status: 200 };
  }

  // ---- BE-INCR-DFE-MANUAL — retorno manual (itens 11–13) ----

  /**
   * POST …/documents/:id/retorno-manual (item 11). O XML da NFS-e autorizada que a pessoa baixou do portal é lido
   * (`parseNfseAutorizada`: assinatura E1630/E1634 primeiro — F-MAN-1 a), relido contra a DPS da tentativa corrente
   * (`compareNfseWithDps`) e autoriza o documento pelo MESMO caminho do `applyResult`. Guardas de identidade DURAS (422,
   * nada escrito): (i) prestador = o da DPS enviada; (ii) a chave não está em outro documento (dentro da tx); (iii) a nota
   * não é anterior ao documento; (iv) origem = portal (ambGer 2, procEmi 2|3). Divergência de CONTEÚDO ⇒
   * `AUTHORIZED_DIVERGENT` (F-MAN-2 c), que só sai cancelando (F-MAN-2b b).
   */
  async retornoManual(
    scope: AccountingScope,
    documentId: string,
    xml: Buffer,
    pdf?: Buffer,
  ): Promise<FiscalDocumentView> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para registrar o retorno de documento fiscal.');
    }
    const doc = await this.manualDoc(scope, documentId, PENDING_STATUSES);

    let nota: ParsedNfse;
    try {
      nota = parseNfseAutorizada(xml);
    } catch (e) {
      if (e instanceof ValidationError) throw new AppError(e.message, 422, 'NFSE_INVALIDA');
      throw e;
    }

    const enviada = JSON.parse(this.currentAttempt(doc).payloadJson) as DpsEnviada;
    const divergencias = compareNfseWithDps(enviada, nota);
    const identidade = divergencias.filter((d) => d.grupo === 'identidade').map((d) => `${d.campo}: ${d.tipo}`);
    if (Date.parse(nota.dhProc) < doc.createdAt.getTime()) {
      identidade.push('dhProc: a nota foi processada antes de o documento existir no Luminaris');
    }
    if (nota.ambGer !== '2' || !(nota.procEmi === '2' || nota.procEmi === '3')) {
      identidade.push(`origem: ambGer=${nota.ambGer}, procEmi=${nota.procEmi ?? 'ausente'} — não é nota emitida no portal público`);
    }
    const ambienteNota = ambienteFromTpAmb(nota.tpAmb);
    if (ambienteNota !== doc.ambiente) {
      identidade.push(`ambiente: nota de ${ambienteNota} (tpAmb=${nota.tpAmb}), documento de ${doc.ambiente}`);
    }
    // BE-INCR-DFE-EVENTOS item 13 (fecha L9): (i) o documento substituto exige a nota que substitui a original pedida,
    // pelo motivo pedido (Anexo I [114]/[115]); (ii) o documento comum exige `subst` AUSENTE.
    if (doc.substitutesDocumentId) {
      const original = await this.repo.findById(scope, doc.substitutesDocumentId);
      const subst = nota.dps.subst;
      if (!subst || !original?.chaveOuCodigo || subst.chSubstda !== original.chaveOuCodigo) {
        identidade.push('subst: a nota não substitui a original deste pedido (chSubstda ≠ chave da original)');
      } else if (subst.cMotivo !== doc.substMotivo) {
        identidade.push(`subst: cMotivo da nota (${subst.cMotivo}) ≠ o pedido (${doc.substMotivo ?? 'ausente'})`);
      }
    } else if (nota.dps.subst) {
      identidade.push('subst: a nota do portal substituiu outra — use a substituição');
    }
    if (identidade.length) {
      throw new AppError(`dfe_identidade_divergente: ${identidade.join('; ')}`, 422, 'DFE_IDENTIDADE_DIVERGENTE');
    }

    // Pré-checagem ANTES dos efeitos (anexo/proveniência acontecem antes da tx no applyResult — memória
    // efeito-irreversivel-antes-do-gate-autoritativo); a checagem autoritativa é a de dentro da tx (insideTx).
    const jaUsada = await this.repo.findByChaveOuCodigo(scope, nota.chaveAcesso);
    if (jaUsada && jaUsada.id !== doc.id) {
      throw new AppError(`dfe_identidade_divergente: chave já registrada em ${describeDocumentoFiscal(scope, jaUsada)}`, 422, 'DFE_IDENTIDADE_DIVERGENTE');
    }

    const releitura = toReleituraJson(divergencias);
    await raceToConflict(() => this.applyResult(
      scope,
      doc,
      {
        status: 'AUTHORIZED',
        partnerRef: doc.partnerRef ?? attemptRef(doc.id, doc.currentAttemptNo),
        numero: nota.dps.nDPS,
        nNFSe: nota.nNFSe,
        chaveOuCodigo: nota.chaveAcesso,
        valores: {
          baseIssCents: nota.valores.baseIssCents,
          aliqIssBp: nota.valores.aliqIssBp,
          vIssCents: nota.valores.vIssCents,
        },
        xml,
        ...(pdf ? { pdf } : {}),
        dhProc: nota.dhProc, // BE-INCR-DFE-EVENTOS item 1: o instante fiscal, não o do upload
        errors: [],
      },
      {
        releitura,
        serie: Number(nota.dps.serie),
        insideTx: async (tx) => {
          const outro = await this.repo.findByChaveOuCodigo(scope, nota.chaveAcesso, tx);
          if (outro && outro.id !== doc.id) {
            throw new AppError(`dfe_identidade_divergente: chave já registrada em ${describeDocumentoFiscal(scope, outro)}`, 422, 'DFE_IDENTIDADE_DIVERGENTE');
          }
        },
      },
    ));
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * POST …/documents/:id/rejeicao-manual (item 12) — o portal recusou os dados: grava REJECTED com os erros que ele
   * mostrou; o reenvio existente (`reenviar`) remonta a DPS com o cadastro corrigido.
   */
  async rejeicaoManual(scope: AccountingScope, documentId: string, errors: Array<{ code: string; message: string }>): Promise<FiscalDocumentView> {
    if (!this.policy.canEmitFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para registrar o retorno de documento fiscal.');
    }
    const doc = await this.manualDoc(scope, documentId, PENDING_STATUSES);
    await raceToConflict(() => this.applyResult(
      scope,
      doc,
      { status: 'REJECTED', partnerRef: doc.partnerRef ?? attemptRef(doc.id, doc.currentAttemptNo), errors },
      {},
    ));
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * POST …/documents/:id/cancelamento-manual (item 13, F-MAN-5 a) — exige o XML do evento que o portal devolveu: o
   * `chNFSe` tem de ser a chave deste documento e o `cMotivo` do corpo tem de bater (parâmetro aceito e ignorado é bug);
   * o texto gravado é o `xMotivo` do XML. Mesmo ramo CANCELLED do `cancelar`.
   *
   * BE-INCR-DFE-EVENTOS (nó X11, PR-3, item 20; F-FE-DFE-9 a; dono 07/11, pergunta "Manual") — a mesma rota recebe a
   * análise fiscal do cancelamento, e quem diz o evento é o XML (`parseEventoNfseManual`):
   * - e101101 (cancelamento) e e101103 (pedido de análise): nota `AUTHORIZED*`; `cMotivo` do corpo = o do XML →
   *   `CANCELLED` / `CANCEL_ANALYSIS`;
   * - e105104 (deferido) e e105105 (indeferido): nota em `CANCEL_ANALYSIS`; `cMotivo` do corpo = o do PEDIDO gravado na
   *   entrada (o do XML é a resposta do fisco, outro domínio) → `CANCELLED` (cancelEvento e105104, motivo do pedido) /
   *   status de antes da análise.
   * Status fora do esperado pelo evento → 409 `DFE_STATUS_INVALIDO`, nada escrito. Em produção o XML vira anexo depois da
   * transição (`<id>.evento-<código>.xml`); o do e101101/e105104 vai para `cancelEventAttachmentId`.
   */
  async cancelamentoManual(
    scope: AccountingScope,
    documentId: string,
    input: { cMotivo: 1 | 2 | 9; xMotivo: string },
    eventoXml: Buffer,
  ): Promise<FiscalDocumentView> {
    if (!this.policy.canCancelFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para cancelar documento fiscal.');
    }
    const doc = await this.manualDoc(scope, documentId, NOTA_VALIDA_STATUSES);
    let evento: EventoNfseManual;
    try {
      evento = parseEventoNfseManual(eventoXml);
    } catch (e) {
      if (e instanceof ValidationError) throw new AppError(e.message, 422, 'NFSE_EVENTO_INVALIDO');
      throw e;
    }
    if (evento.chNFSe !== doc.chaveOuCodigo) {
      throw new AppError('dfe_evento_divergente: o evento cancela outra NFS-e (chNFSe ≠ chave deste documento).', 422, 'DFE_EVENTO_DIVERGENTE');
    }
    const resposta = evento.tipo === 'e105104' || evento.tipo === 'e105105';
    const esperados: readonly FiscalDocumentStatus[] = resposta ? ['CANCEL_ANALYSIS'] : AUTHORIZED_STATUSES;
    if (!esperados.includes(doc.status as FiscalDocumentStatus)) {
      throw new ConflictError(
        `dfe_status_invalido: o ${evento.tipo} pede a nota em ${esperados.join(' | ')} (status atual ${doc.status}).`,
        'DFE_STATUS_INVALIDO',
      );
    }
    const cMotivoEsperado = resposta ? doc.cancelMotivo : evento.cMotivo;
    if (cMotivoEsperado !== input.cMotivo) {
      throw new AppError(
        resposta
          ? `dfe_evento_divergente: cMotivo informado (${input.cMotivo}) difere do cMotivo do pedido de análise fiscal (${cMotivoEsperado ?? '—'}).`
          : `dfe_evento_divergente: cMotivo informado (${input.cMotivo}) difere do cMotivo do evento (${evento.cMotivo}).`,
        422,
        'DFE_EVENTO_DIVERGENTE',
      );
    }
    // BE-INCR-DFE-EVENTOS item 7: `cancelledAt` = o instante do fisco (infEvento/dhProc), não a hora do upload.
    const dhProc = new Date(evento.dhProc);
    switch (evento.tipo) {
      case 'e101101':
        await raceToConflict(() => this.markCancelled(scope, doc, evento.cMotivo, evento.xMotivo, dhProc, 'e101101'));
        break;
      case 'e101103':
        await raceToConflict(() => this.entrarEmAnalise(scope, doc, evento.cMotivo, evento.xMotivo));
        break;
      case 'e105104': {
        const motivo = this.motivoDaAnalise(doc);
        await raceToConflict(() => this.markCancelled(scope, doc, motivo.cMotivo, motivo.xMotivo, dhProc, 'e105104'));
        break;
      }
      case 'e105105':
        await raceToConflict(() => this.indeferirAnalise(scope, doc, evento.cMotivo));
        break;
    }

    // Item 7: a prova (XML do evento) vira anexo DEPOIS da transição — mesma ordem "transição antes, anexo depois" do
    // GAP-MAP `applyResult` (28/09). Só em produção (ADR §9.2 item 5). Falha aqui deixa a transição sem anexo (log),
    // nunca a desfaz.
    if (doc.ambiente === 'producao') {
      try {
        const att = await this.documentAttachmentService.upload(scope, {
          targetType: 'FISCAL_DOCUMENT',
          targetId: doc.id,
          fileName: `${doc.id}.evento-${evento.tipo.slice(1)}.xml`,
          mimeType: 'application/xml',
          buffer: eventoXml,
        }, { provaDeCancelamento: true });
        if (evento.tipo === 'e101101' || evento.tipo === 'e105104') {
          await this.repo.transition(scope, doc.id, { status: 'CANCELLED', whenStatusIn: ['CANCELLED'], cancelEventAttachmentId: att.id });
        }
      } catch (error) {
        logger.warn('dfe_cancelamento_manual: anexo do XML do evento falhou — transição feita sem a prova anexada', {
          documentId: doc.id,
          evento: evento.tipo,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return this.emissionService.getById(scope, documentId);
  }

  /**
   * POST …/documents/:id/substituir (BE-INCR-DFE-EVENTOS, nó X11, item 11). Substituir = emitir uma DPS NOVA com o grupo
   * `infDPS/subst` apontando a chave da original (Guia do Emissor Web v1.2 §5.2; Anexo II [27]–[29]); o `e105102` é
   * gerado pelo sistema quando a substituta é autorizada — o emitente não o envia (Anexo II [3]).
   *
   * Guardas, TODAS antes de qualquer escrita, cada uma com a RN que espelha:
   * - NF-e não tem substituição neste sentido (BRIEF §7) e o adaptador tem de declarar `substituir` (item 16) → 409
   *   `DFE_SUBST_NAO_SUPORTADA`;
   * - status ∈ AUTHORIZED | AUTHORIZED_DIVERGENT (E0046, Anexo I [172]: cancelada não substitui) → 409 `DFE_STATUS_INVALIDO`;
   * - um substituto por original (o rejeitado sai por `reenviar`) → 409 `DFE_SUBSTITUICAO_EXISTENTE`;
   * - agora ≤ `substituirTeto` (Anexo I [114], 2 anos) → 409 `DFE_SUBST_FORA_DO_TETO`;
   * - fora de `substituirAte` e `cMotivo ∉ {01, 02}` (E0050 [173], exceção do Simples) → só aviso (F-EVT-1 a);
   * - E0068 (análise fiscal de cancelamento aguardando resposta, Anexo I [179]; PR-3, item 20) → 409 `DFE_STATUS_INVALIDO`
   *   com a RN na mensagem (a nota em `CANCEL_ANALYSIS`);
   * - invariantes nível 2 (E0060/E0061, item 12) → 422 `SUBSTITUICAO_BLOQUEADA`.
   * Policy: `canEmitFiscalDocument` E `canCancelFiscalDocument` (emite uma nota e cancela outra).
   */
  async substituir(
    scope: AccountingScope,
    documentId: string,
    input: { cMotivo: SubstMotivo; xMotivo?: string; liberacaoAliquotaIss?: LiberacaoAliquotaIss },
  ): Promise<FiscalDocumentView & { avisos: string[] }> {
    if (!this.policy.canEmitFiscalDocument(scope) || !this.policy.canCancelFiscalDocument(scope)) {
      throw new ForbiddenError('Você não tem permissão para substituir documento fiscal (emitir e cancelar).');
    }
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    const selection = selectDfeEmissor(process.env, 'NFSE');
    if (doc.kind !== 'NFSE' || !selection.port.capabilities.substituir) {
      throw new ConflictError(
        `dfe_subst_nao_suportada: ${doc.kind !== 'NFSE' ? 'só NFS-e tem substituição (BRIEF §7)' : `o adaptador '${selection.port.name}' não substitui`}.`,
        'DFE_SUBST_NAO_SUPORTADA',
      );
    }
    if (doc.status === 'CANCEL_ANALYSIS') {
      throw new ConflictError(
        'dfe_status_invalido: a nota tem análise fiscal de cancelamento aguardando resposta — não substitui (E0068, Anexo I [179]).',
        'DFE_STATUS_INVALIDO',
      );
    }
    if (!AUTHORIZED_STATUSES.includes(doc.status as FiscalDocumentStatus)) {
      throw new ConflictError(
        `dfe_status_invalido: só documento autorizado é substituído (E0046 — status atual ${doc.status}).`,
        'DFE_STATUS_INVALIDO',
      );
    }
    if (await this.repo.findSubstituteOf(scope, doc.id)) {
      throw new ConflictError('dfe_substituicao_existente: esta nota já tem um documento substituto.', 'DFE_SUBSTITUICAO_EXISTENTE');
    }
    // LACUNA DE SPEC (registrada no retorno dfe-eventos-pr1): o item 14 diz "substituta assume saleKey = saleId"; a nota
    // de saldo VENCIDO tem saleKey = chave do movimento (BE-INCR-PACOTE-VALIDADE) e o re-drive procura por ela. A spec não
    // cobre o caso — recusa sem escrita até o dono decidir.
    if (doc.saleKey !== doc.saleId) {
      throw new ConflictError(
        'dfe_subst_nao_suportada: substituição de NFS-e de saldo de pacote vencido não está coberta pela spec (lacuna registrada).',
        'DFE_SUBST_NAO_SUPORTADA',
      );
    }
    // LACUNA DE SPEC (registrada): a substituta sai pela porta do env; a spec não diz o que fazer quando o ambiente do
    // env difere do da original (E0065 é do fisco). Recusa sem escrita, como o reenvio (F-AMB-2 a).
    if (selection.ambiente !== doc.ambiente) {
      throw new ValidationError('substituicao_bloqueada: ambiente_divergente', {
        faltantes: [`documento em ${doc.ambiente}, emissão configurada em ${selection.ambiente ?? 'nenhum'}`],
      });
    }

    const { janela } = await this.emissionService.getById(scope, documentId);
    const agora = new Date();
    if (foraDaJanela(janela.substituirTeto, agora)) {
      throw new ConflictError(
        `dfe_subst_fora_do_teto: o prazo máximo de substituição é 2 anos (Anexo I [114]) — teto ${janela.substituirTeto}.`,
        'DFE_SUBST_FORA_DO_TETO',
      );
    }
    const avisos = foraDaJanela(janela.substituirAte, agora) && input.cMotivo !== '01' && input.cMotivo !== '02' ? [AVISO_FORA_DA_JANELA] : [];

    // Mesmo caminho do reenvio: venda + perfil ATUAIS (item 11).
    const reassembled = await this.emissionService.reassembleGroupForReenvio(
      scope,
      doc.saleId,
      doc.kind as FiscalDocumentKind,
      doc.cTribNac,
      doc.ambiente as DfeAmbiente,
      doc.saleKey,
      input.liberacaoAliquotaIss,
    );
    const faltantes = invariantesSubstituicao(JSON.parse(this.currentAttempt(doc).payloadJson), reassembled.payload);
    if (faltantes.length) throw new SubstituicaoBloqueadaError(faltantes);

    const payload: DpsPayload = {
      ...reassembled.payload,
      infDPS: {
        ...reassembled.payload.infDPS,
        subst: { chSubstda: doc.chaveOuCodigo ?? '', cMotivo: input.cMotivo, ...(input.xMotivo ? { xMotivo: input.xMotivo } : {}) },
      },
    };
    let created: FiscalDocumentWithAttempts;
    try {
      created = await this.emissionService.createSubstitute(scope, doc, {
        payload,
        vServCents: reassembled.vServCents,
        cnpjEmitente: reassembled.cnpjEmitente,
        partnerAccountRef: reassembled.partnerAccountRef,
        subst: { cMotivo: input.cMotivo, xMotivo: input.xMotivo ?? null },
        aliquotaIssLiberada: reassembled.aliquotaIssLiberada,
      });
    } catch (e) {
      // Corrida de dois pedidos: o @@unique da saleKey temporária `subst:<id>:<saleId>` fecha (F-EVT-3 a).
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictError('dfe_substituicao_existente: esta nota já tem um documento substituto.', 'DFE_SUBSTITUICAO_EXISTENTE');
      }
      throw e;
    }
    return { ...(await this.emissionService.getById(scope, created.id)), avisos };
  }

  /** Documento do modo manual, no escopo, num dos status esperados — senão 404/409 nomeados. */
  private async manualDoc(scope: AccountingScope, documentId: string, esperados: readonly FiscalDocumentStatus[]): Promise<FiscalDocumentWithAttempts> {
    const doc = await this.repo.findById(scope, documentId);
    if (!doc) throw new ValidationError(`Documento fiscal '${documentId}' não encontrado.`, null);
    if (doc.partner !== 'manual') {
      throw new ConflictError('dfe_nao_manual: só documentos do modo manual recebem retorno manual.', 'DFE_NAO_MANUAL');
    }
    if (!esperados.includes(doc.status as FiscalDocumentStatus)) {
      throw new ConflictError(
        `dfe_status_invalido: status atual ${doc.status}, esperado ${esperados.join(' | ')}.`,
        'DFE_STATUS_INVALIDO',
      );
    }
    return doc;
  }

  private currentAttempt(doc: FiscalDocumentWithAttempts) {
    const attempt = doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo);
    if (!attempt) throw new Error(`fiscal_document_attempt_not_found: ${doc.id}:${doc.currentAttemptNo}`);
    return attempt;
  }

  /**
   * BE-INCR-DFE-MANUAL (item 9): o adaptador do DOCUMENTO. A porta desabilitada no env continua bloqueando toda
   * operação por máquina (mesmo contrato do X10b: "desabilitada com aviso, nunca em silêncio").
   */
  private portFor(doc: FiscalDocument): DfeEmissorPort {
    const kind = doc.kind as FiscalDocumentKind;
    const selection = selectDfeEmissor(process.env, kind);
    if (!selection.enabled) {
      throw new ValidationError(`dfe_disabled: ${selection.reason}`, { faltantes: [selection.reason ?? 'porta desabilitada'] });
    }
    return resolveEmissorFor(doc.partner, kind);
  }

  /**
   * Mesma regra do `reenviar` (F-AMB-2 a), para consultar/cancelar: a porta do env fala com o host/token do ambiente
   * do env (Focus: um host e um token por ambiente — `token_producao`/`token_homologacao`), então documento de outro
   * ambiente não passa por ela.
   */
  private assertAmbienteDoDocumento(doc: FiscalDocument): void {
    const selection = selectDfeEmissor(process.env, doc.kind as FiscalDocumentKind);
    if (selection.port.name === doc.partner && selection.ambiente !== doc.ambiente) {
      throw new ValidationError('dfe_ambiente_divergente', {
        faltantes: [`documento em ${doc.ambiente}, emissão configurada em ${selection.ambiente ?? 'nenhum'}`],
      });
    }
  }

  // ---- Item 24 (transição) + 25 (autorização/proveniência) + parte do 26 (rejeição) ----

  /**
   * `manual` (BE-INCR-DFE-MANUAL): presente só no retorno manual — liga a guarda de status DENTRO da escrita, grava a
   * releitura (item 5) e a série do XML (F-MAN-4 a), roda `insideTx` na tx da autorização e decide
   * AUTHORIZED × AUTHORIZED_DIVERGENT (F-MAN-2 c).
   */
  private async applyResult(
    scope: AccountingScope,
    doc: FiscalDocument,
    result: EmissaoResult,
    manual?: { releitura?: ReleituraJson; serie?: number; insideTx?: (tx: Parameters<Parameters<IFiscalDocumentRepository['runTransaction']>[0]>[0]) => Promise<void> },
    /** Guardado no resultado da tentativa corrente: a contagem das consultas "não consta" (F-ADN-8 a) ou a chave adotada depois da 539. */
    extra?: NaoConstaContagem | { chaveAdotada: { attemptNo: number; chave: string } },
  ): Promise<void> {
    if (!isValidResultTransition(doc.status as FiscalDocumentStatus, statusDoResultado(result))) {
      throw new Error(`invalid_transition: ${doc.status} -> ${result.status}`);
    }
    const attemptResult = {
      attemptNo: doc.currentAttemptNo,
      resultStatus: result.status,
      resultJson: JSON.stringify({ errors: result.errors, valores: result.valores, ...(manual?.releitura ?? {}), ...(extra ?? {}) }),
    };

    if (result.status === 'PROCESSING') {
      await this.repo.transition(scope, doc.id, { status: 'PROCESSING', attemptResult, whenStatusIn: guardaDoResultado(doc) });
      return;
    }

    if (result.status === 'CANCELLED_AT_FISCO') {
      // BE-INCR-DFE-DENIED-SUBSTITUIVEL item 13 (F-DEN-1 a, dono 25/11): a consulta achou a nota já cancelada no fisco (retCancNFe
      // 101/151, `[WS-CSTAT]` ER09). Transição PRÓPRIA (não `markCancelled`: ele exige NOTA_VALIDA_STATUSES e a nota nunca foi
      // autorizada aqui); rename da saleKey libera o @@unique; sem `retireSourceDocument` — nunca houve proveniência.
      const dh = result.dhProc ? new Date(result.dhProc) : null;
      const cancelledAt = dh && !Number.isNaN(dh.getTime()) ? dh : new Date();
      await this.repo.runTransaction(async (tx) => {
        await this.repo.transition(
          scope,
          doc.id,
          {
            status: 'CANCELLED',
            cancelledAt,
            saleKey: `cancelled:${doc.id}:${doc.saleId}`,
            chaveOuCodigo: result.partnerRef,
            cancelEvento: 'consulta_101_151',
            attemptResult,
            whenStatusIn: guardaDoResultado(doc),
          },
          tx,
        );
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'dfe.cancelled',
          targetType: 'fiscal_document',
          targetId: doc.id,
          payload: { documentId: doc.id, evento: 'consulta_101_151' },
        });
      });
      return;
    }

    if (result.status === 'REJECTED' || result.status === 'DENIED') {
      // DENIED (uso denegado, MOC 7.0 VG §5.1.6): terminal pelo mesmo caminho da rejeição (errorsJson + auditoria), mas fora de
      // `REENVIAVEIS` e dentro de `STATUS_QUE_OCUPAM_NUMERO` (esta última é premissa em gate humano 9b9d — não tocada aqui).
      // L-20261124-054021-cbc8. BE-INCR-DFE-DENIED-SUBSTITUIVEL item 1 (db50/4eaa): a denegada libera a `saleKey` por rename
      // (`denied:<id>:<saleId>`, como o `cancelled:`), então a venda aceita a nota nova — número novo — sem P2002.
      const denegada = result.status === 'DENIED';
      const alvo: 'REJECTED' | 'DENIED' = result.status;
      await this.repo.runTransaction(async (tx) => {
        await this.repo.transition(
          scope,
          doc.id,
          {
            status: alvo,
            errorsJson: JSON.stringify(result.errors),
            attemptResult,
            ...(denegada ? { saleKey: `denied:${doc.id}:${doc.saleId}` } : {}),
            whenStatusIn: guardaDoResultado(doc),
          },
          tx,
        );
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: denegada ? 'dfe.denied' : 'dfe.rejected',
          targetType: 'fiscal_document',
          targetId: doc.id,
          // JSON.stringify explícito — canonicalizeAuditPayload faz String(v) em cada valor, e
          // String(array) junta por vírgula sem colchetes (perde a forma); serializar aqui mantém
          // a lista legível e parseável de volta.
          payload: { documentId: doc.id, attemptNo: doc.currentAttemptNo, errorCodes: JSON.stringify(result.errors.map((e) => e.code)) },
        });
      });
      return;
    }

    // AUTHORIZED (item 25). O "número" do ADR D3 iv já está satisfeito por `doc.numero` quando a
    // numeração é LOCAL (capabilities.numbersDps === false, item 18) — o parceiro não precisa
    // ecoar de volta o que ele nunca atribuiu. Achado real da revisão independente do PR-3:
    // NullEmissor.consultar() nunca devolve numero/nNFSe (só emitir() ecoa, e aquele resultado
    // imediato é descartado por design, item 20/24) — sem este fallback, NENHUM documento chega a
    // AUTHORIZED pelo adaptador de referência do próprio BRIEF.
    if (!result.partnerRef || !(result.numero || result.nNFSe || doc.numero != null) || !result.chaveOuCodigo) {
      throw new ValidationError(
        'dfe_authorized_incompleto: retorno do parceiro não trouxe partnerRef + número + chaveOuCodigo (ADR D3 iv).',
      );
    }

    const divergente = manual?.releitura?.releitura.status === 'DIVERGENTE';
    const suplAutorizado = doc.kind === 'NFCE' && result.xml ? suplDoXml(result.xml.toString('utf8')) : null;
    const chaveOuCodigo = result.chaveOuCodigo;
    const nfseDhProc = result.dhProc ? new Date(result.dhProc) : null;
    let originalSourceARetirar = null as string | null; // atribuída dentro da tx (o `as` evita o estreitamento para null)
    const pending = await this.repo.runTransaction(async (tx) => {
      if (manual?.insideTx) await manual.insideTx(tx);
      // BE-INCR-DFE-EVENTOS item 14 (F-EVT-3 a, F-EVT-6 a): a substituta autorizada cancela a original NA MESMA tx (o
      // fisco gerou o e105102 — Anexo II [3], Guia §5.2). Status da original lido DENTRO da tx (gate autoritativo).
      // Ordem: a original libera a saleKey ANTES de a substituta assumir o saleId (@@unique).
      if (doc.substitutesDocumentId) {
        const original = await this.repo.findById(scope, doc.substitutesDocumentId, tx);
        if (!original) throw new Error(`fiscal_document_not_found: ${doc.substitutesDocumentId}`);
        if (AUTHORIZED_STATUSES.includes(original.status as FiscalDocumentStatus)) {
          await this.repo.transition(
            scope,
            original.id,
            {
              status: 'CANCELLED',
              cancelledAt: nfseDhProc ?? new Date(),
              saleKey: `cancelled:${original.id}:${original.saleId}`,
              substitutedByDocumentId: doc.id,
              cancelEvento: 'e105102', // PR-2 (Q2): o fisco gerou o e105102 ao autorizar a substituta (Anexo II [3])
              whenStatusIn: AUTHORIZED_STATUSES,
            },
            tx,
          );
          originalSourceARetirar = original.sourceDocumentId;
        } else {
          // F-EVT-6 (a): o fato do fisco vence — a original fica como está, só ganha o vínculo; a view acusa
          // `substituicao_sobre_cancelada`.
          await this.repo.transition(
            scope,
            original.id,
            { status: original.status as FiscalDocumentStatus, substitutedByDocumentId: doc.id, whenStatusIn: [original.status as FiscalDocumentStatus] },
            tx,
          );
        }
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'dfe.substituted',
          targetType: 'fiscal_document',
          targetId: original.id,
          payload: { documentId: original.id, substituteDocumentId: doc.id, cMotivo: doc.substMotivo ?? '' },
        });
      }
      await this.repo.transition(
        scope,
        doc.id,
        {
          status: divergente ? 'AUTHORIZED_DIVERGENT' : 'AUTHORIZED',
          ...(manual?.serie !== undefined ? { serie: manual.serie } : {}),
          // X10a PR-9 (revisão A): na NFC-e de contingência o DANFE passa a mostrar o QR do XML autorizado — o v2 do recuo
          // na 407 ou a chave nova do reenvio da rejeitada —, não o montado na emissão off-line.
          ...(suplAutorizado ? { contingenciaSuplJson: JSON.stringify(suplAutorizado) } : {}),
          whenStatusIn: guardaDoResultado(doc),
          partnerRef: result.partnerRef,
          nNFSe: result.nNFSe ?? null,
          chaveOuCodigo: result.chaveOuCodigo,
          numero: result.numero ? BigInt(result.numero) : undefined,
          baseIssCents: result.valores?.baseIssCents != null ? BigInt(result.valores.baseIssCents) : undefined,
          aliqIssBp: result.valores?.aliqIssBp,
          vIssCents: result.valores?.vIssCents != null ? BigInt(result.valores.vIssCents) : undefined,
          vIbsCents: result.valores?.vIbsCents != null ? BigInt(result.valores.vIbsCents) : undefined,
          vCbsCents: result.valores?.vCbsCents != null ? BigInt(result.valores.vCbsCents) : undefined,
          authorizedAt: new Date(),
          nfseDhProc, // BE-INCR-DFE-EVENTOS item 1
          ...(doc.substitutesDocumentId ? { saleKey: doc.saleId } : {}), // item 14 (F-EVT-3 a)
          xmlAttachmentId: null,
          pdfAttachmentId: null,
          sourceDocumentId: null,
          attemptResult,
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'dfe.authorized',
        targetType: 'fiscal_document',
        targetId: doc.id,
        payload: {
          documentId: doc.id,
          partnerRef: result.partnerRef ?? '',
          nNFSe: result.nNFSe ?? '',
          chaveOuCodigo: result.chaveOuCodigo ?? '',
          // proveniência só existe DEPOIS da autorização (GAP-MAP applyResult); o vínculo fica no audit do attachSourceDocument.
          sourceDocumentId: '',
        },
      });
      if (manual?.releitura) {
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'dfe.manual_result',
          targetType: 'fiscal_document',
          targetId: doc.id,
          payload: {
            documentId: doc.id,
            attemptNo: String(doc.currentAttemptNo),
            releitura: manual.releitura.releitura.status,
            nDivergencias: String(manual.releitura.releitura.divergencias.length),
          },
        });
      }
      // BE-INCR-DFE-ANEXO-PENDENTE item 3: em produção a pendência (com os bytes, F-PA-1 a) nasce NA MESMA tx da
      // autorização — recusa da tx não deixa pendência. Em homologação nada é anexado (ADR §9.2 item 5).
      if (doc.ambiente !== 'producao') return null;
      return this.repo.createPendingAttachment(
        scope,
        {
          documentId: doc.id,
          xmlBytes: result.xml ?? null,
          pdfBytes: result.pdf ?? null,
          resultJson: JSON.stringify(
            PendingAttachmentResultSchema.parse({
              chaveOuCodigo,
              nNFSe: result.nNFSe ?? null,
              numero: result.numero ?? null,
              valores: result.valores ?? null,
            }),
          ),
        },
        tx,
      );
    });

    // BE-INCR-DFE-EVENTOS item 14: depois da tx, aposenta a proveniência da original cancelada pela substituição (a da
    // substituta segue o caminho já existente abaixo). Falha não propaga — a substituição está commitada.
    if (originalSourceARetirar) {
      try {
        await this.postingService.retireSourceDocument(scope, originalSourceARetirar, `dfe_substituted:${doc.substMotivo ?? ''}`);
      } catch (error) {
        logger.error('dfe_substituted: falha ao aposentar a proveniência da original — ação manual', {
          documentId: doc.substitutesDocumentId,
          sourceDocumentId: originalSourceARetirar,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // RETENCOES-FONTE item 25: a substituição estorna o ISS da original e lança o da nota nova.
    if (doc.substitutesDocumentId) await this.contabilizarIssRetido(scope, doc.substitutesDocumentId);
    await this.contabilizarIssRetido(scope, doc.id);

    // BE-INCR-DFE-ANEXO-PENDENTE item 4 (F-PA-4 a): caminho rápido inline. Falha NÃO propaga — a autorização está
    // commitada e a pendência (gravada na tx acima) fica para a varredura do DfePollScheduler.
    if (pending) {
      try {
        await this.drainOne(pending);
      } catch (error) {
        logger.warn('dfe_authorized: anexo/proveniência falhou depois da autorização — pendência fica para a varredura', {
          documentId: doc.id,
          pendingAttachmentId: pending.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  // ---- BE-INCR-DFE-ANEXO-PENDENTE (BRIEF itens 5–8 e 11) ----

  /**
   * Item 5 (F-PA-3 a) — drena UMA pendência, idempotente por passo: cada upload só roda se o id do passo ainda é null
   * na pendência, e o id é gravado na pendência antes do passo seguinte (o `upload` não deduplica). A janela que sobra
   * (upload commitou e a gravação do id falhou) gera no máximo um anexo duplicado, nunca uma perda (BRIEF F-PA-3).
   * Item 6 (F-PA-5 c): documento que já não está autorizado ganha o anexo e a proveniência, que é aposentada em seguida
   * (o mesmo ramo do #420 para o cancelamento entre as duas escritas). Em todos os casos a pendência termina DONE.
   */
  private async drainOne(pending: FiscalDocumentPendingAttachment): Promise<void> {
    const scope = resolveAccountingScopeInternal({ userId: pending.userId }, pending.unitId);
    const doc = await this.repo.findById(scope, pending.documentId);
    if (!doc) throw new Error(`fiscal_document_not_found: ${pending.documentId}`);
    const result = PendingAttachmentResultSchema.parse(JSON.parse(pending.resultJson));

    let xmlAttachmentId = pending.xmlAttachmentId;
    let pdfAttachmentId = pending.pdfAttachmentId;
    let sourceDocumentId = pending.sourceDocumentId;

    if (pending.xmlBytes && !xmlAttachmentId) {
      const att = await this.documentAttachmentService.upload(scope, {
        targetType: 'FISCAL_DOCUMENT',
        targetId: doc.id,
        fileName: `${doc.id}.xml`,
        mimeType: 'application/xml',
        buffer: Buffer.from(pending.xmlBytes),
      });
      xmlAttachmentId = att.id;
      await this.repo.markPendingStep(pending.id, { xmlAttachmentId });
    }
    if (pending.pdfBytes && !pdfAttachmentId) {
      const att = await this.documentAttachmentService.upload(scope, {
        targetType: 'FISCAL_DOCUMENT',
        targetId: doc.id,
        fileName: `${doc.id}.pdf`,
        mimeType: 'application/pdf',
        buffer: Buffer.from(pending.pdfBytes),
      });
      pdfAttachmentId = att.id;
      await this.repo.markPendingStep(pending.id, { pdfAttachmentId });
    }
    if (!sourceDocumentId) {
      // attachSourceDocument já é idempotente por externalRef (0 lançamentos novos); o id gravado evita recriar uma
      // proveniência que o ramo F-PA-5 c já aposentou.
      const sourceDoc = await this.postingService.attachSourceDocument(scope, doc.anchorEntryId, {
        sourceType: 'dfe.nfse',
        externalRef: result.chaveOuCodigo,
        documentDate: doc.dCompet,
        description: `NFS-e ${result.nNFSe ?? result.numero}`,
        attachmentId: xmlAttachmentId ?? pdfAttachmentId ?? null,
        // sem PII — só o retorno estrutural do parceiro, nunca dados do tomador (§1.12).
        rawJson: JSON.stringify({
          status: 'AUTHORIZED',
          partnerRef: doc.partnerRef,
          numero: result.numero ?? undefined,
          nNFSe: result.nNFSe ?? undefined,
          chaveOuCodigo: result.chaveOuCodigo,
          valores: result.valores ?? undefined,
        }),
      });
      sourceDocumentId = sourceDoc.id;
      await this.repo.markPendingStep(pending.id, { sourceDocumentId });
    }

    // X11 PR-3 (revisão #1144, achado 1; dono 07/11 P1): a nota em análise fiscal do cancelamento segue válida — a
    // proveniência só é aposentada quando a nota deixou de ser válida (cancelada ou rejeitada), nunca por entrar ou sair
    // de CANCEL_ANALYSIS.
    let atual = doc.status as FiscalDocumentStatus;
    let aposentar = !NOTA_VALIDA_STATUSES.includes(atual);
    for (let tentativa = 0; !aposentar && tentativa < 2; tentativa++) {
      try {
        // Guarda na 2ª escrita (#420): um cancelamento no meio não pode deixar a proveniência viva num documento cancelado.
        await this.repo.transition(scope, doc.id, { status: atual, whenStatusIn: [atual], xmlAttachmentId, pdfAttachmentId, sourceDocumentId });
        break;
      } catch (e) {
        if (!(e instanceof Error && e.message.startsWith('fiscal_document_status_changed'))) throw e;
        // O status mudou no meio: se ainda é nota válida (ex.: entrou em análise), grava com o status novo; senão aposenta.
        const relido = await this.repo.findById(scope, doc.id);
        const novo = relido?.status as FiscalDocumentStatus | undefined;
        if (novo && NOTA_VALIDA_STATUSES.includes(novo) && tentativa === 0) atual = novo;
        else aposentar = true;
      }
    }
    if (aposentar) {
      await this.postingService.retireSourceDocument(scope, sourceDocumentId, 'dfe_status_changed');
      logger.warn('dfe_authorized: status mudou antes de gravar anexos — proveniência aposentada', { documentId: doc.id });
    }
    await this.repo.markPendingDone(pending.id);
  }

  /**
   * Item 7 (F-PA-2 a) — varredura chamada pelo MESMO tick do `DfePollScheduler`, depois do `pollPendingOnce`. Antes de
   * drenar, procura candidatos do backfill por reconsulta (item 11, F-PA-8 b: em todo tick). Item 8 (F-PA-6 a): falha
   * ⇒ `attempts++`, backoff exponencial de 2 min até 1 h, `lastError` truncado a 500; no teto (10) ⇒ FAILED +
   * `logger.error` (os bytes ficam, para reprocesso manual).
   */
  async drainPendingAttachmentsOnce(limit = PENDING_DRAIN_LIMIT): Promise<PendingAttachmentDrainSummary> {
    await this.backfillPendingAttachments(limit);
    const due = await this.repo.listDuePendingAttachments(new Date(), limit);
    const summary: PendingAttachmentDrainSummary = { total: due.length, done: 0, failed: 0, discarded: 0 };
    for (const pending of due) {
      try {
        await this.drainOne(pending);
        summary.done++;
      } catch (error) {
        summary.failed++;
        const message = (error instanceof Error ? error.message : String(error)).slice(0, PENDING_LAST_ERROR_MAX);
        const attempts = pending.attempts + 1;
        if (attempts >= PENDING_MAX_ATTEMPTS) {
          await this.repo.markPendingStep(pending.id, { attempts, lastError: message, status: 'FAILED' });
          logger.error('dfe_pending_attachment: teto de tentativas — pendência FAILED (reprocesso manual)', {
            pendingAttachmentId: pending.id,
            documentId: pending.documentId,
            attempts,
            error: message,
          });
        } else {
          const delay = Math.min(PENDING_BACKOFF_BASE_MS * 2 ** (attempts - 1), PENDING_BACKOFF_MAX_MS);
          await this.repo.markPendingStep(pending.id, { attempts, lastError: message, nextAttemptAt: new Date(Date.now() + delay) });
          logger.warn('dfe_pending_attachment: falha — nova tentativa com backoff', {
            pendingAttachmentId: pending.id,
            documentId: pending.documentId,
            attempts,
            error: message,
          });
        }
      }
    }
    return PendingAttachmentDrainSummarySchema.parse(summary);
  }

  /**
   * Item 11 (F-PA-7 b, F-PA-8 b) — documento autorizado em produção sem anexo, sem proveniência e sem pendência: reconsulta
   * o parceiro e, se o retorno trouxer XML, cria a pendência (PENDING) para a varredura drenar. Modo manual ou retorno
   * sem XML: skip + `logger.warn` com o `documentId` (lista para ação humana). Custo declarado no BRIEF: esses
   * documentos são reconsultados em todo tick. Dono 2026-10-13: o tick percorre TODOS os candidatos, página a página —
   * os pulados não escondem os demais.
   */
  private async backfillPendingAttachments(limit: number): Promise<void> {
    let cursor: string | null = null;
    do {
      const page = await this.repo.listAttachmentBackfillCandidates(limit, cursor);
      cursor = page.nextCursor;
      for (const doc of page.candidates) {
        try {
          const selection = selectDfeEmissor(process.env, doc.kind as FiscalDocumentKind);
          if (!selection.enabled) {
            logger.warn('dfe_pending_attachment_backfill: skip — porta desabilitada', { documentId: doc.id });
            continue;
          }
          const port = resolveEmissorFor(doc.partner, doc.kind as FiscalDocumentKind);
          if (!port.capabilities.consultar) {
            logger.warn('dfe_pending_attachment_backfill: skip — modo manual, sem de onde tirar o XML', { documentId: doc.id });
            continue;
          }
          if (selection.port.name === doc.partner && selection.ambiente !== doc.ambiente) {
            // F-AMB-2 a: a porta do env fala com o ambiente do env.
            logger.warn('dfe_pending_attachment_backfill: skip — ambiente divergente', { documentId: doc.id });
            continue;
          }
          const scope = resolveAccountingScopeInternal({ userId: doc.userId }, doc.unitId);
          // X10a PR-7 (E-8): na NF-e o XML só existe remontando a nota assinada — o contexto vem da unidade do documento.
          const ctx = port.capabilities.assinaturaRemota ? await this.ctxDe(scope, await this.comTentativas(scope, doc), port, false, doc.partnerRef) : undefined;
          const partnerRef = doc.partnerRef ?? attemptRef(doc.id, doc.currentAttemptNo);
          const result = ctx ? await port.consultar(partnerRef, ctx) : await port.consultar(partnerRef);
          if (!result.xml) {
            logger.warn('dfe_pending_attachment_backfill: skip — retorno sem XML', { documentId: doc.id });
            continue;
          }
          await this.repo.createPendingAttachment(scope, {
            documentId: doc.id,
            xmlBytes: result.xml,
            pdfBytes: result.pdf ?? null,
            resultJson: JSON.stringify(
              PendingAttachmentResultSchema.parse({
                chaveOuCodigo: doc.chaveOuCodigo ?? result.chaveOuCodigo,
                nNFSe: doc.nNFSe ?? result.nNFSe ?? null,
                numero: doc.numero != null ? String(doc.numero) : (result.numero ?? null),
                valores: result.valores ?? null,
              }),
            ),
          });
        } catch (error) {
          logger.error('dfe_pending_attachment_backfill: falha ao reconsultar documento — alerta', {
            documentId: doc.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    } while (cursor);
  }
}
