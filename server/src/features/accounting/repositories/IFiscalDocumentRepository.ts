import type { FiscalDocument, FiscalDocumentAttempt, FiscalDocumentPendingAttachment, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { NotaComIss } from '../models/issNaBasePisCofins';

export const FISCAL_DOCUMENT_KINDS = ['NFSE', 'NFE', 'NFCE'] as const; // NFCE: BE-INCR-NFCE item 3
export type FiscalDocumentKind = (typeof FISCAL_DOCUMENT_KINDS)[number];

// AUTHORIZED_DIVERGENT — BE-INCR-DFE-MANUAL F-MAN-2 (c): nota autorizada no ambiente nacional cuja releitura (XML ×
// DPS enviada) achou divergência de conteúdo. Só sai cancelando (F-MAN-2b → b).
// PENDING_SIGNATURE — EMENDA-PSC E-13 (F-PSC-6 a): a sessão do PSC da unidade venceu; a nota espera a reautorização
// (sem número, se venceu antes de numerar; com o número, se o PSC recusou no envio). Sai pelo `reenviar` ou pelo envio
// das pendentes no callback OAuth (D-2026-10-29-X10A-PR7-9-FORKS decisão 5).
// CONTINGENCY — X10a PR-9 (E-9, F-NFCE-E1-5 b): NFC-e emitida em contingência off-line (tpEmis=9), com número e DANFE,
// ainda não transmitida. O job a transmite enquanto a SEFAZ responder (decisão 7); o resultado sai pelo `applyResult`.
// DENIED — NF-e/NFC-e de uso denegado (cStat 110/301/302; L-20261124-054021-cbc8): terminal; tem protocolo e CONSOME o número
// (MOC 7.0 VG §5.1.6, Tab. 5-4), então ocupa a numeração (inutilizacao.ts) e NÃO é reenviável (≠ REJECTED).
// CANCEL_ANALYSIS — BE-INCR-DFE-EVENTOS (nó X11, PR-3, item 20; F-EVT-4 b): NFS-e com a Solicitação de Análise Fiscal
// para Cancelamento (e101103, Anexo II [4]) registrada e sem resposta. Sai por e105104 (deferido → CANCELLED) ou e105105
// (indeferido → o status de antes, `statusAntesAnalise`). Com ela pendente o fisco recusa cancelamento direto (matriz
// `RN EVENTOSxEVENTOS` [8]) e substituição (E0068, Anexo I [179]).
export const FISCAL_DOCUMENT_STATUSES = [
  'SENT',
  'PROCESSING',
  'AUTHORIZED',
  'AUTHORIZED_DIVERGENT',
  'REJECTED',
  'CANCELLED',
  'PENDING_SIGNATURE',
  'CONTINGENCY',
  'CANCEL_ANALYSIS',
  'DENIED',
] as const;
export type FiscalDocumentStatus = (typeof FISCAL_DOCUMENT_STATUSES)[number];

/**
 * Documento autorizado no ambiente nacional — com ou sem divergência na releitura (F-MAN-2 c). É o "de onde" das
 * operações do emitente (cancelar, pedir análise, substituir): NÃO inclui `CANCEL_ANALYSIS`.
 */
export const AUTHORIZED_STATUSES: readonly FiscalDocumentStatus[] = ['AUTHORIZED', 'AUTHORIZED_DIVERGENT'];

/**
 * BE-INCR-DFE-EVENTOS PR-3 (decisão do dono 07/11, pergunta "Apuração"): nota VÁLIDA no fisco — as autorizadas e a que
 * espera a análise fiscal do cancelamento (só o e105104 a cancela). É o filtro das apurações (ISS, IBS/CBS, Simples), do
 * DANFE e dos buscadores de nota viva. Se o deferimento vier, ela sai como qualquer cancelamento (vale o status atual).
 */
export const NOTA_VALIDA_STATUSES: readonly FiscalDocumentStatus[] = [...AUTHORIZED_STATUSES, 'CANCEL_ANALYSIS'];

/**
 * PR-3 — o status "de autorização" da nota: o próprio, ou o de antes da análise fiscal (`statusAntesAnalise`). É o que diz
 * se a nota em análise é divergente (F-MAN-2 c / F-TC-4 a) nas apurações que contam a divergência à parte.
 */
export function statusDeAutorizacao(doc: { status: string; statusAntesAnalise?: string | null }): 'AUTHORIZED' | 'AUTHORIZED_DIVERGENT' | null {
  const s = doc.status === 'CANCEL_ANALYSIS' ? (doc.statusAntesAnalise ?? 'AUTHORIZED') : doc.status;
  return s === 'AUTHORIZED' || s === 'AUTHORIZED_DIVERGENT' ? s : null;
}

/** Dados do documento no `SENT` inicial (BRIEF item 20 — criado junto com a tentativa 1 e o número). */
export interface CreateSentFiscalDocumentData {
  kind: FiscalDocumentKind;
  saleId: string;
  /** F-DFE-16 (b): código de serviço do documento; '' para NFE. */
  cTribNac: string;
  anchorEntryId: string;
  ambiente: 'producao' | 'homologacao';
  partner: string;
  serie: number;
  /** null quando o adaptador numera (capabilities.numbersDps). */
  numero: bigint | null;
  dCompet: string;
  vServCents: bigint;
  /** EFICIENCIA-FISCAL PR-1 (F-EF-16 a): desconto incondicional destacado (`vDescIncond`); ausente = 0. */
  vDescIncondCents?: bigint;
  tpRetISSQN: number;
  /** payload da tentativa 1 (imutável — ADR §9.1). */
  payloadJson: string;
  /** EN-3 (F-NE-7 a): impressão digital do certificado que assina a tentativa 1; ausente = não assinada por nós. */
  certFingerprintSha256?: string | null;
  /** X10a PR-7 (E-13, F-PSC-6 a): `PENDING_SIGNATURE` quando o token do PSC venceu antes do envio. Ausente = `SENT`. */
  initialStatus?: 'SENT' | 'PENDING_SIGNATURE' | 'CONTINGENCY';
  /**
   * BE-INCR-PACOTE-VALIDADE (§5.2 item 14a, F-PV-9d a): chave de unicidade do documento. Ausente = `saleId`
   * (toda NFS-e de venda); a NFS-e do saldo vencido usa a chave do movimento `expiry:<balanceId>:<expiresOn>`
   * — uma nota por vencimento pela `@@unique([userId, unitId, saleKey, kind, cTribNac])`.
   */
  saleKey?: string;
  /** BE-INCR-DFE-EVENTOS (item 11) — documento substituto: a original, o `cMotivo` (TSCodJustSubst) e o `xMotivo`. */
  substitutesDocumentId?: string;
  substMotivo?: string;
  substReason?: string | null;
}

export interface AppendAttemptData {
  documentId: string;
  attemptNo: number;
  payloadJson: string;
  /** EN-3 (F-NE-7 a): impressão digital do certificado que assina a tentativa; ausente = não assinada por nós. */
  certFingerprintSha256?: string | null;
}

/** Campos que uma transição de status pode gravar (BRIEF item 24 — a máquina de estados é do serviço). */
/** Onda 4 / 4.1 — o controle de retentativa da consulta do job; `null` limpa. */
export interface PollStatePatch {
  pollAttempts?: number;
  nextPollAt?: Date | null;
  pollGaveUpAt?: Date | null;
  pollLastError?: string | null;
  /** Lacuna 6e13 — episódio de adiamento por transporte indisponível (início e "alertado"); `null` encerra. */
  pollDeferredSince?: Date | null;
  pollAlertedAt?: Date | null;
  /** D-2026-12-23-NFCE-DEMORA-CONSULTA — desde quando a consulta da NFC-e normal falha por comunicação; `null` encerra. */
  pollCommFailingSince?: Date | null;
}

/**
 * Ressalva (c) do revisor do #1414 — estado que a escrita CONDICIONAL do marcador exige ainda valer no momento da gravação
 * (a releitura anterior pode estar velha: uma consulta que deu certo zera o controle de falha entre a releitura e a escrita).
 * Todos os campos dados são conjuntivos (AND no `where`).
 */
export interface PollStateGuard {
  /** O documento ainda está nestes status. */
  statusIn: readonly FiscalDocumentStatus[];
  /**
   * `null` ⇒ exige `pollGaveUpAt` ainda nulo; `Date` ⇒ exige o MESMO instante lido (compare-and-set do #1409: o re-arme manual no meio
   * do tick vence — a escrita do tick não o desfaz).
   */
  pollGaveUpAt?: Date | null;
  /** `null` ⇒ exige `pollAlertedAt` ainda nulo. */
  pollAlertedAt?: null;
  /** `true` ⇒ exige `pollLastError` ainda preenchido (a falha que originou o alerta). */
  hasPollLastError?: true;
  /** Compare-and-set do ESTADO que originou o alerta: mesma contagem de tentativas / mesmo início de episódio de adiamento. */
  pollAttempts?: number;
  pollDeferredSince?: Date;
}

export interface TransitionData {
  status: FiscalDocumentStatus;
  /** A entrada em contingência encerra o relógio da consulta falhando, na mesma escrita. */
  pollCommFailingSince?: null;
  partnerRef?: string | null;
  nNFSe?: string | null;
  chaveOuCodigo?: string | null;
  numero?: bigint | null;
  /** BE-INCR-DFE-MANUAL (F-MAN-4 a): série da DPS atribuída pelo portal, lida do XML autorizado. */
  serie?: number;
  /** F-DFE-14 (a): o reenvio remonta a NFS-e, e a retenção do ISS acompanha a tentativa enviada (relatório de ISS). */
  tpRetISSQN?: number;
  baseIssCents?: bigint | null;
  aliqIssBp?: number | null;
  vIssCents?: bigint | null;
  vIbsCents?: bigint | null;
  vCbsCents?: bigint | null;
  authorizedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelMotivo?: number | null;
  cancelReason?: string | null;
  errorsJson?: string | null;
  /** Onda 4 / 4.1 — controle de retentativa da consulta do job (`dfe_poll_pending`). */
  pollAttempts?: number;
  nextPollAt?: Date | null;
  pollGaveUpAt?: Date | null;
  pollLastError?: string | null;
  xmlAttachmentId?: string | null;
  pdfAttachmentId?: string | null;
  sourceDocumentId?: string | null;
  currentAttemptNo?: number;
  /**
   * rename-on-cancel: `cancelled:<id>:<saleId>` libera o @@unique (memória unique-de-idempotencia-x-soft-delete). A nota
   * DENEGADA também renomeia: `denied:<id>:<saleId>` (BE-INCR-DFE-DENIED-SUBSTITUIVEL item 1) — nenhum código decide nada pelo prefixo.
   */
  saleKey?: string;
  /** BE-INCR-DFE-EVENTOS (item 1) — infNFSe/dhProc [19], gravado no AUTHORIZED. */
  nfseDhProc?: Date | null;
  /** BE-INCR-DFE-EVENTOS (item 14) — a original aponta a substituta autorizada. */
  substitutedByDocumentId?: string | null;
  /** BE-INCR-DFE-EVENTOS (item 7) — anexo do XML do evento e101101. */
  cancelEventAttachmentId?: string | null;
  /** BE-INCR-DFE-EVENTOS (PR-2, item 19) — cancelamento em voo: a porta devolveu PROCESSING. */
  cancelRequestedAt?: Date | null;
  /** BE-INCR-DFE-EVENTOS (PR-2, item 18; decisão do dono 07/11 Q2) — evento do fisco que cancelou a nota. */
  cancelEvento?: string | null;
  /** BE-INCR-DFE-EVENTOS (PR-3, item 20) — status antes do CANCEL_ANALYSIS, restaurado no indeferimento (e105105). */
  statusAntesAnalise?: string | null;
  /** X10a PR-9 (E-9): o infNFeSupl {qrCode, urlChave} da NFC-e off-line, em JSON. */
  contingenciaSuplJson?: string | null;
  /**
   * Guarda autoritativa DENTRO da escrita (memória authoritative-gate-inside-tx): a transição só acontece se o status
   * atual estiver aqui; senão o repositório lança `fiscal_document_status_changed`.
   */
  whenStatusIn?: readonly FiscalDocumentStatus[];
  /**
   * Resultado gravado na tentativa corrente, quando houver. Também é guarda: se a nota já está em outra tentativa, a resposta atrasada não
   * decide nada e o repositório lança `fiscal_document_status_changed` (não vale para a transição que troca `currentAttemptNo`).
   */
  attemptResult?: { attemptNo: number; resultStatus: string; resultJson: string | null };
}

export type FiscalDocumentWithAttempts = FiscalDocument & { attempts: FiscalDocumentAttempt[] };

/** BE-INCR-NFCE item 23 — o ambiente da sequência: o do documento na NF-e/NFC-e, `''` na NFS-e. */
export type SequenceAmbiente = 'producao' | 'homologacao' | '';

export interface FiscalSequenceView {
  ambiente: string;
  serie: number;
  last: bigint;
}

export interface NumberedDocumentView {
  id: string;
  ambiente: string;
  serie: number;
  numero: bigint;
  status: FiscalDocumentStatus;
}

/** BE-INCR-DFE-ANEXO-PENDENTE (BRIEF item 2) — criação da pendência, na tx da autorização. */
export interface CreatePendingAttachmentData {
  documentId: string;
  xmlBytes: Buffer | null;
  pdfBytes: Buffer | null;
  /** `PendingAttachmentResultSchema` serializado. */
  resultJson: string;
}

/** Progresso por passo (F-PA-3 a) e controle de retentativa (F-PA-6 a). */
export interface PendingAttachmentStepPatch {
  xmlAttachmentId?: string;
  pdfAttachmentId?: string;
  sourceDocumentId?: string;
  attempts?: number;
  nextAttemptAt?: Date;
  lastError?: string | null;
  status?: 'PENDING' | 'FAILED';
}

/**
 * BE-INCR-DFE (nó X10b, BRIEF item 5) — único lugar com `prisma.fiscalDocument.*`, `prisma.fiscalDocumentAttempt.*`
 * e `prisma.fiscalDocumentSequence.*`. `tx?` em todos. O repositório NÃO expõe update de `payloadJson`
 * (F-DFE-10 a: imutável por tentativa) nem de `status` fora de `transition`.
 */
export interface IFiscalDocumentRepository {
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts | null>;
  findAttemptById(scope: AccountingScope, attemptId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentAttempt | null>;
  /** Documentos VIVOS (status ≠ CANCELLED, deletedAt null) da venda, opcionalmente por kind. */
  findLiveBySale(scope: AccountingScope, saleId: string, kind?: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  listBySale(scope: AccountingScope, saleId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]>;
  listByStatus(scope: AccountingScope, status: FiscalDocumentStatus, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /**
   * RETENCOES-FONTE item 25 — NFS-e de produção com ISS retido em desacordo com o razão: válida sem lançamento, ou cancelada com o
   * lançamento ainda não estornado. Leitura de sistema (todos os donos), para a reconciliação contábil.
   */
  listIssRetidoForaDoRazao(sourceType: string): Promise<Array<{ id: string; userId: string; unitId: string }>>;
  /** RETENCOES-FONTE item 25: NFS-e válidas de produção com ISS retido, das vendas pedidas ou da competência (quando informada). */
  listNfseIssRetido(scope: AccountingScope, saleIds: readonly string[], competencia: string | null, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /**
   * X14 PR-4 (item 31) — Σ `vServCents` das NFS-e AUTORIZADAS em produção (com ou sem divergência na releitura), vivas,
   * cuja `dCompet` cai na competência YYYY-MM.
   */
  somaNfseAutorizadaNaCompetencia(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<bigint>;
  /**
   * L-20261225-171717-61f8 — valor, ISS e origem das NFS-e válidas em produção com `dCompet` em [from, to] (AAAA-MM-DD). A do pacote vendido
   * é reconhecida pelo lançamento âncora (`sale.package.sold`).
   */
  listIssDasNfse(scope: AccountingScope, from: string, to: string, tx?: Prisma.TransactionClient): Promise<NotaComIss[]>;
  /**
   * X7 Fase C PR-2 (BRIEF C item 14) — NFS-e vivas em produção do escopo, `dCompet` em [from, to] (AAAA-MM-DD), nos
   * `statuses` pedidos, cada uma com o `cLocPrestacao` lido do payload da tentativa CORRENTE (F-TC-1 a; null se o
   * payload não o tiver).
   */
  findForIssReport(scope: AccountingScope, from: string, to: string, statuses: readonly FiscalDocumentStatus[], tx?: Prisma.TransactionClient): Promise<Array<FiscalDocument & { cLocPrestacao: string | null; cLocEmi: string | null }>>;
  /**
   * IBS-CBS-2027 PR-2 (BRIEF item 6) — documentos vivos em produção do escopo (NFS-e e NF-e), `dCompet` em [from, to]
   * (AAAA-MM-DD, o dia escrito), nos `statuses` pedidos.
   */
  findForIbsCbs(scope: AccountingScope, from: string, to: string, statuses: readonly FiscalDocumentStatus[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /** IBS-CBS-2027 PR-2 (item 7; dono 21/10): das vendas pedidas, as que têm documento AUTHORIZED/AUTHORIZED_DIVERGENT vivo em produção, em qualquer mês. */
  saleIdsWithAuthorizedDocument(scope: AccountingScope, saleIds: readonly string[], tx?: Prisma.TransactionClient): Promise<string[]>;
  /**
   * SENT|PROCESSING mais velhos que `olderThan` — alvo do job de polling (BRIEF item 27). Sem escopo: o job varre todos.
   * Onda 4 / 4.1: só os DEVIDOS (`nextPollAt` nulo ou `<= now`, sem `pollGaveUpAt`, fora do modo manual, que nunca é
   * consultado), em rodízio por `updatedAt`, até `limit` — o documento que falha sai da vez (backoff) e não ocupa o teto.
   * Lacunas 3cf5/cf36 (P1.1, dono 25/11): com `opts.rearme`, o documento ABANDONADO volta à fila quando `pollGaveUpAt <= now − aposMs`
   * e a idade (`createdAt`) é menor que `idadeMaxMs` — e, como todo documento, só se `nextPollAt` permite. Sem `rearme`, o abandonado
   * nunca volta (comportamento anterior).
   */
  listPending(
    olderThan: Date,
    opts?: { limit?: number; now?: Date; rearme?: { aposMs: number; idadeMaxMs: number } },
    tx?: Prisma.TransactionClient,
  ): Promise<FiscalDocument[]>;
  /**
   * Lacunas 3cf5/92c5 (P1.3, F-PD-2 a) — o documento SENT|PROCESSING abandonado (`pollGaveUpAt`) cuja idade (`createdAt`) já
   * alcançou `idadeMaxMs` (o complemento do re-arme de `listPending`) e que ainda não teve o alerta final (`pollAlertedAt` nulo).
   * Fora do modo manual, vivo, em rodízio por `updatedAt`, até `limit`. Sem escopo: o job varre todos.
   */
  listAbandonoDefinitivo(now: Date, opts: { idadeMaxMs: number; limit?: number }, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /**
   * Onda 4 / 4.1 — grava SÓ o controle de retentativa da consulta (nunca o `status`: o resultado da consulta pode ter
   * mudado o documento entre a leitura e esta escrita). Escrever bumpa o `updatedAt`, que é o que manda o documento
   * para o fim do rodízio. `false` se o documento não existe mais no escopo.
   */
  updatePollState(scope: AccountingScope, id: string, patch: PollStatePatch, tx?: Prisma.TransactionClient): Promise<boolean>;
  /**
   * `updatePollState` numa ÚNICA escrita condicional (`updateMany` com o estado esperado no `where`): só grava se o documento
   * AINDA está no estado que originou a escrita (`guard`). `false` se não gravou (estado mudou, ou o documento não existe mais).
   */
  updatePollStateWhen(scope: AccountingScope, id: string, guard: PollStateGuard, patch: PollStatePatch, tx?: Prisma.TransactionClient): Promise<boolean>;
  /**
   * Lacuna 2374 — os documentos vivos destes ids, de qualquer escopo (mesmo desenho de `listPending`: o job não tem escopo, o
   * escopo sai de cada linha). Serve à confirmação de alerta entregue, que precisa do escopo de cada linha para gravar o
   * marcador (a decisão de gravar é da escrita condicional `updatePollStateWhen`, não desta leitura).
   */
  findManyByIds(ids: readonly string[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /**
   * BE-INCR-DFE-EVENTOS (PR-2, item 18) — alvo da consulta de eventos: NFS-e `AUTHORIZED*` vivas, com chave, e com
   * `nfseDhProc >= desde` (o teto de 2 anos, Anexo I [114]), de todas as unidades (mesmo desenho de `listPending`). Vêm
   * TODAS as com cancelamento em voo (item 19, sem teto) e, depois, até `limit` das demais em rodízio por `updatedAt`
   * (decisão do dono 07/11 Q3: a consultada é tocada e vai para o fim). Só os `partners` pedidos (os adaptadores que
   * consultam eventos): nota de outro adaptador nunca é tocada, e não pode ocupar o teto do rodízio.
   */
  listParaEventos(desde: Date, limit: number, partners: readonly string[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]>;
  /**
   * X10a PR-9 (decisão 7) — `CONTINGENCY` de todas as unidades, em rodízio: a tocada há mais tempo primeiro (`updatedAt`); a
   * que o job não consegue transmitir é tocada e vai para o fim.
   */
  listContingencia(limit: number, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]>;
  /**
   * X10a PR-9 (decisão 7, revisão D) — NFC-e com alguma tentativa `tpEmis=9` ainda sem autorização (CONTINGENCY, SENT,
   * PROCESSING, REJECTED, PENDING_SIGNATURE), de todas as unidades, com tentativa tpEmis=9 enviada a partir de `desde` (a
   * âncora é a tentativa, não o documento) — todas, sem teto: o prazo
   * corre para cada uma, e a que vence primeiro não pode ficar de fora da janela.
   */
  listContingenciaNaoAutorizada(desde: Date, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]>;
  /**
   * BE-INCR-DFE (PR-3, item 28) — busca cross-tenant por `partnerRef`, mesmo desenho de
   * `listPending`: o webhook chega ANTES de o serviço saber a qual escopo pertence (a
   * identidade do documento é reconstruída DEPOIS, a partir do `userId`/`unitId` da linha —
   * mesmo padrão do job de polling). Só documentos vivos (`SENT`/`PROCESSING`) interessam.
   */
  findByPartnerRef(partnerRef: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null>;
  /**
   * BE-INCR-DFE-MANUAL (item 11 ii) — documento vivo (deletedAt null) do escopo com esta chave de NFS-e. Chamado DENTRO
   * da tx do retorno manual (guarda autoritativa: a mesma nota não autoriza dois documentos).
   */
  findByChaveOuCodigo(scope: AccountingScope, chaveOuCodigo: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null>;
  /** BE-INCR-PACOTE-VALIDADE (§5.2 item 9.5) — documento (deletedAt null, qualquer status) com este `saleKey`/kind. */
  findBySaleKey(scope: AccountingScope, saleKey: string, kind: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null>;
  /**
   * BE-INCR-DFE-EVENTOS (item 11) — o substituto (deletedAt null, qualquer status) já criado para esta original, se
   * houver. "Um por original": o rejeitado sai por `reenviar`, não por um 2º pedido.
   */
  findSubstituteOf(scope: AccountingScope, originalId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null>;
  /** Cria documento em SENT + tentativa 1 (`ref = <id>:1`). */
  createSent(scope: AccountingScope, data: CreateSentFiscalDocumentData, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts>;
  appendAttempt(scope: AccountingScope, data: AppendAttemptData, tx?: Prisma.TransactionClient): Promise<FiscalDocumentAttempt>;
  transition(scope: AccountingScope, id: string, data: TransitionData, tx?: Prisma.TransactionClient): Promise<FiscalDocument>;
  /**
   * Próximo número por (escopo, kind, ambiente, serie) — DENTRO da tx do SENT (ACC-015 por analogia). BE-INCR-NFCE item 23
   * (F-NFCE-4 a): NF-e/NFC-e passam o ambiente do documento; a NFS-e passa `''` (sem ambiente, lacuna no GAP-MAP).
   */
  nextNumber(scope: AccountingScope, kind: FiscalDocumentKind, ambiente: SequenceAmbiente, serie: number, tx: Prisma.TransactionClient): Promise<bigint>;
  /** BE-INCR-NFCE item 25 — as sequências do escopo para o tipo (todas as séries e ambientes), com o último número consumido. */
  listSequences(scope: AccountingScope, kind: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalSequenceView[]>;
  /**
   * BE-INCR-NFCE itens 24–25 — documentos (deletedAt null, qualquer status) do tipo com número, opcionalmente só os da
   * faixa `[nIni, nFin]` de um (ambiente, serie). Chamado DENTRO da tx da inutilização para a guarda da rej. 241.
   */
  listNumbered(
    scope: AccountingScope,
    kind: FiscalDocumentKind,
    faixa?: { ambiente: string; serie: number; nIni: bigint; nFin: bigint },
    tx?: Prisma.TransactionClient,
  ): Promise<NumberedDocumentView[]>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;

  // ---- BE-INCR-DFE-ANEXO-PENDENTE (BRIEF item 2) — único lugar com `prisma.fiscalDocumentPendingAttachment.*` ----
  /** Cria a pendência (PENDING) — chamado DENTRO da tx da autorização. `documentId @unique`. */
  createPendingAttachment(scope: AccountingScope, data: CreatePendingAttachmentData, tx?: Prisma.TransactionClient): Promise<FiscalDocumentPendingAttachment>;
  /** PENDING com `nextAttemptAt <= now`, mais antigas primeiro. Sem escopo: cross-tenant, mesmo desenho de `listPending`. */
  listDuePendingAttachments(now: Date, limit: number, tx?: Prisma.TransactionClient): Promise<FiscalDocumentPendingAttachment[]>;
  markPendingStep(id: string, patch: PendingAttachmentStepPatch, tx?: Prisma.TransactionClient): Promise<void>;
  /** DONE e bytes zerados (F-PA-6 a). */
  markPendingDone(id: string, tx?: Prisma.TransactionClient): Promise<void>;
  /**
   * Candidatos do backfill por reconsulta (BRIEF item 11, F-PA-7 b): AUTHORIZED|AUTHORIZED_DIVERGENT em produção, vivos,
   * com `xmlAttachmentId` e `sourceDocumentId` nulos e sem pendência. Cross-tenant. Uma página por chamada, em ordem de
   * `id` depois de `afterId`; `nextCursor` nulo = última página.
   */
  listAttachmentBackfillCandidates(
    limit: number,
    afterId: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<{ candidates: FiscalDocument[]; nextCursor: string | null }>;
}
