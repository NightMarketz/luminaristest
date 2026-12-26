import prisma from '../../../lib/prisma';
import type { FiscalDocument, FiscalDocumentAttempt, FiscalDocumentPendingAttachment, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type {
  AppendAttemptData,
  CreatePendingAttachmentData,
  PendingAttachmentStepPatch,
  CreateSentFiscalDocumentData,
  FiscalDocumentKind,
  FiscalDocumentStatus,
  FiscalDocumentWithAttempts,
  FiscalSequenceView,
  IFiscalDocumentRepository,
  NumberedDocumentView,
  PollStateGuard,
  PollStatePatch,
  SequenceAmbiente,
  TransitionData,
} from './IFiscalDocumentRepository';
import { NOTA_VALIDA_STATUSES } from './IFiscalDocumentRepository';
import { locaisDoPayload } from '../models/issCompetencia';
import type { NotaComIss } from '../models/issNaBasePisCofins';

/** Lançamento da venda do pacote (`SalePackageSoldMapper`), a âncora da NFS-e emitida na venda. */
const PACOTE_VENDIDO = 'sale.package.sold';

export function attemptRef(documentId: string, attemptNo: number): string {
  return `${documentId}:${attemptNo}`;
}

/** Prisma-backed `fiscal_documents` + `fiscal_document_attempts` + `fiscal_document_sequences` (BRIEF itens 3-5). */
export class FiscalDocumentRepository implements IFiscalDocumentRepository {
  private db(tx?: Prisma.TransactionClient) {
    return tx ?? prisma;
  }

  public async findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts | null> {
    return this.db(tx).fiscalDocument.findFirst({
      where: { id, ...accountingScopeWhere(scope), deletedAt: null },
      include: { attempts: { orderBy: { attemptNo: 'asc' } } },
    });
  }

  public async findAttemptById(scope: AccountingScope, attemptId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentAttempt | null> {
    return this.db(tx).fiscalDocumentAttempt.findFirst({
      where: { id: attemptId, document: { ...accountingScopeWhere(scope), deletedAt: null } },
    });
  }

  public async findLiveBySale(scope: AccountingScope, saleId: string, kind?: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), saleId, deletedAt: null, status: { not: 'CANCELLED' }, ...(kind ? { kind } : {}) },
      orderBy: [{ kind: 'asc' }, { cTribNac: 'asc' }],
    });
  }

  public async listBySale(scope: AccountingScope, saleId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), saleId, deletedAt: null },
      include: { attempts: { orderBy: { attemptNo: 'asc' } } },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  public async listByStatus(scope: AccountingScope, status: FiscalDocumentStatus, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), status, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  public async listIssDasNfse(scope: AccountingScope, from: string, to: string, tx?: Prisma.TransactionClient): Promise<NotaComIss[]> {
    const docs = await this.db(tx).fiscalDocument.findMany({
      where: {
        ...accountingScopeWhere(scope),
        kind: 'NFSE',
        ambiente: 'producao',
        status: { in: [...NOTA_VALIDA_STATUSES] },
        dCompet: { gte: from, lte: to },
        deletedAt: null,
      },
      select: { vServCents: true, vIssCents: true, tpRetISSQN: true, anchorEntryId: true },
    });
    const pacotes: { id: string }[] = [];
    for (let i = 0; i < docs.length; i += 500) {
      const ids = docs.slice(i, i + 500).map((d) => d.anchorEntryId);
      pacotes.push(...(await this.db(tx).journalEntry.findMany({ where: { ...accountingScopeWhere(scope), id: { in: ids }, sourceType: PACOTE_VENDIDO }, select: { id: true } })));
    }
    const ehPacote = new Set(pacotes.map((p) => p.id));
    return docs.map((d) => ({ vServCents: d.vServCents, vIssCents: d.vIssCents, issRetido: d.tpRetISSQN === 2, pacoteVendido: ehPacote.has(d.anchorEntryId) }));
  }

  public async findForIssReport(
    scope: AccountingScope,
    from: string,
    to: string,
    statuses: readonly FiscalDocumentStatus[],
    tx?: Prisma.TransactionClient,
  ): Promise<Array<FiscalDocument & { cLocPrestacao: string | null; cLocEmi: string | null }>> {
    const docs = await this.db(tx).fiscalDocument.findMany({
      where: {
        ...accountingScopeWhere(scope),
        kind: 'NFSE',
        ambiente: 'producao',
        status: { in: [...statuses] },
        dCompet: { gte: from, lte: to },
        deletedAt: null,
      },
      include: { attempts: { select: { attemptNo: true, payloadJson: true } } },
      orderBy: [{ dCompet: 'asc' }, { createdAt: 'asc' }],
    });
    return docs.map(({ attempts, ...doc }) => {
      const corrente = attempts.find((a) => a.attemptNo === doc.currentAttemptNo);
      return { ...doc, ...(corrente ? locaisDoPayload(corrente.payloadJson) : { cLocEmi: null, cLocPrestacao: null }) };
    });
  }

  public async findForIbsCbs(scope: AccountingScope, from: string, to: string, statuses: readonly FiscalDocumentStatus[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), ambiente: 'producao', status: { in: [...statuses] }, dCompet: { gte: from, lte: to }, deletedAt: null },
      orderBy: [{ dCompet: 'asc' }, { createdAt: 'asc' }],
    });
  }

  public async saleIdsWithAuthorizedDocument(scope: AccountingScope, saleIds: readonly string[], tx?: Prisma.TransactionClient): Promise<string[]> {
    if (saleIds.length === 0) return [];
    const rows = await this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), ambiente: 'producao', status: { in: [...NOTA_VALIDA_STATUSES] }, saleId: { in: [...saleIds] }, deletedAt: null },
      select: { saleId: true },
      distinct: ['saleId'],
    });
    return rows.map((r) => r.saleId);
  }

  public async listIssRetidoForaDoRazao(sourceType: string): Promise<Array<{ id: string; userId: string; unitId: string }>> {
    const docs = await prisma.fiscalDocument.findMany({
      where: { kind: 'NFSE', ambiente: 'producao', tpRetISSQN: 2, status: { in: [...NOTA_VALIDA_STATUSES, 'CANCELLED'] }, deletedAt: null },
      select: { id: true, userId: true, unitId: true, status: true },
      orderBy: { id: 'asc' },
    });
    const out: Array<{ id: string; userId: string; unitId: string }> = [];
    for (let i = 0; i < docs.length; i += 500) {
      const lote = docs.slice(i, i + 500);
      const lancamentos = await prisma.journalEntry.findMany({
        where: { sourceType, sourceId: { in: lote.map((d) => d.id) } },
        select: { userId: true, unitId: true, sourceId: true, reversedById: true },
      });
      const porNota = new Map(lancamentos.map((e) => [`${e.userId}|${e.unitId}|${e.sourceId}`, e]));
      for (const { status, ...d } of lote) {
        const e = porNota.get(`${d.userId}|${d.unitId}|${d.id}`);
        if (status === 'CANCELLED' ? e && !e.reversedById : !e) out.push(d);
      }
    }
    return out;
  }

  public async listNfseIssRetido(scope: AccountingScope, saleIds: readonly string[], competencia: string | null, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    const retidas = await this.db(tx).fiscalDocument.findMany({
      where: { ...accountingScopeWhere(scope), kind: 'NFSE', ambiente: 'producao', tpRetISSQN: 2, status: { in: [...NOTA_VALIDA_STATUSES] }, deletedAt: null },
      orderBy: [{ dCompet: 'asc' }, { id: 'asc' }],
    });
    const vendas = new Set(saleIds);
    return retidas.filter((d) => vendas.has(d.saleId) || (competencia !== null && d.dCompet.startsWith(`${competencia}-`)));
  }

  public async somaNfseAutorizadaNaCompetencia(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<bigint> {
    const r = await this.db(tx).fiscalDocument.aggregate({
      where: {
        ...accountingScopeWhere(scope),
        kind: 'NFSE',
        ambiente: 'producao',
        status: { in: [...NOTA_VALIDA_STATUSES] },
        dCompet: { startsWith: `${competencia}-` },
        deletedAt: null,
      },
      _sum: { vServCents: true, vDescIncondCents: true },
    });
    // F-EF-16 a: a receita da nota é vServ − vDescIncond (o desconto destacado não é receita — LC 123 art. 3º § 1º).
    return (r._sum.vServCents ?? 0n) - (r._sum.vDescIncondCents ?? 0n);
  }

  public async listPending(
    olderThan: Date,
    opts: { limit?: number; now?: Date; rearme?: { aposMs: number; idadeMaxMs: number } } = {},
    tx?: Prisma.TransactionClient,
  ): Promise<FiscalDocument[]> {
    const now = opts.now ?? new Date();
    // P1.1: o abandonado volta uma vez por ciclo (`aposMs`), enquanto jovem (`createdAt > now − idadeMaxMs`); o complemento (idade >= teto)
    // é de `listAbandonoDefinitivo`. `nextPollAt` vale para todos: o re-armado que o adiamento por transporte empurrou não volta antes.
    const rearmado: Prisma.FiscalDocumentWhereInput[] = opts.rearme
      ? [{ pollGaveUpAt: { lte: new Date(now.getTime() - opts.rearme.aposMs) }, createdAt: { gt: new Date(now.getTime() - opts.rearme.idadeMaxMs) } }]
      : [];
    return this.db(tx).fiscalDocument.findMany({
      where: {
        status: { in: ['SENT', 'PROCESSING'] },
        deletedAt: null,
        // Onda 4 / 4.1: o documento em backoff não volta à fila; o manual nunca é consultado. Sem agendamento vale a carência
        // (`olderThan`); com ele, a hora marcada: somar os dois atrasava a consulta em uma rodada inteira do job.
        partner: { not: 'manual' },
        AND: [{ OR: [{ nextPollAt: null, updatedAt: { lt: olderThan } }, { nextPollAt: { lte: now } }] }, { OR: [{ pollGaveUpAt: null }, ...rearmado] }],
      },
      orderBy: [{ updatedAt: 'asc' }],
      ...(opts.limit !== undefined ? { take: opts.limit } : {}),
    });
  }

  public async listAbandonoDefinitivo(now: Date, opts: { idadeMaxMs: number; limit?: number }, tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: {
        status: { in: ['SENT', 'PROCESSING'] }, // nota terminal não alerta (lacuna 153d)
        deletedAt: null,
        partner: { not: 'manual' },
        pollGaveUpAt: { not: null },
        pollAlertedAt: null,
        createdAt: { lte: new Date(now.getTime() - opts.idadeMaxMs) },
      },
      orderBy: [{ updatedAt: 'asc' }],
      ...(opts.limit !== undefined ? { take: opts.limit } : {}),
    });
  }

  public async updatePollState(scope: AccountingScope, id: string, patch: PollStatePatch, tx?: Prisma.TransactionClient): Promise<boolean> {
    const r = await this.db(tx).fiscalDocument.updateMany({
      where: { id, ...accountingScopeWhere(scope), deletedAt: null },
      data: patch,
    });
    return r.count === 1;
  }

  public async updatePollStateWhen(scope: AccountingScope, id: string, guard: PollStateGuard, patch: PollStatePatch, tx?: Prisma.TransactionClient): Promise<boolean> {
    const r = await this.db(tx).fiscalDocument.updateMany({
      where: {
        id,
        ...accountingScopeWhere(scope),
        deletedAt: null,
        status: { in: [...guard.statusIn] },
        ...(guard.pollGaveUpAt !== undefined ? { pollGaveUpAt: guard.pollGaveUpAt } : {}),
        ...(guard.pollAlertedAt === null ? { pollAlertedAt: null } : {}),
        ...(guard.hasPollLastError ? { pollLastError: { not: null } } : {}),
        ...(guard.pollAttempts !== undefined ? { pollAttempts: guard.pollAttempts } : {}),
        ...(guard.pollDeferredSince ? { pollDeferredSince: guard.pollDeferredSince } : {}),
      },
      data: patch,
    });
    return r.count === 1;
  }

  public async findManyByIds(ids: readonly string[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    if (ids.length === 0) return [];
    return this.db(tx).fiscalDocument.findMany({ where: { id: { in: [...ids] }, deletedAt: null } });
  }

  public async listParaEventos(desde: Date, limit: number, partners: readonly string[], tx?: Prisma.TransactionClient): Promise<FiscalDocument[]> {
    const alvo = {
      kind: 'NFSE',
      partner: { in: [...partners] },
      status: { in: [...NOTA_VALIDA_STATUSES] },
      deletedAt: null,
      chaveOuCodigo: { not: null },
      nfseDhProc: { gte: desde },
    };
    const emVoo = await this.db(tx).fiscalDocument.findMany({
      where: { ...alvo, cancelRequestedAt: { not: null } },
      orderBy: [{ cancelRequestedAt: 'asc' }],
    });
    const rodizio = await this.db(tx).fiscalDocument.findMany({
      where: { ...alvo, cancelRequestedAt: null },
      orderBy: [{ updatedAt: 'asc' }],
      take: limit,
    });
    return [...emVoo, ...rodizio];
  }

  public async listContingencia(limit: number, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: { status: 'CONTINGENCY', deletedAt: null },
      include: { attempts: { orderBy: { attemptNo: 'asc' } } },
      // Rodízio (revisão F): a que não sai é tocada pelo job e vai para o fim — nota parada não toma o teto das outras.
      orderBy: [{ updatedAt: 'asc' }],
      take: limit,
    });
  }

  public async listContingenciaNaoAutorizada(desde: Date, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts[]> {
    return this.db(tx).fiscalDocument.findMany({
      where: {
        kind: 'NFCE',
        // DENIED (BE-INCR-DFE-DENIED-SUBSTITUIVEL item 6): a denegada NÃO foi autorizada — segue no alerta até a substituta autorizar (F-DEN-3 a).
        status: { in: ['CONTINGENCY', 'SENT', 'PROCESSING', 'REJECTED', 'PENDING_SIGNATURE', 'DENIED'] },
        deletedAt: null,
        // Revisão J: a janela é a da TENTATIVA de contingência (o documento pode ser antigo e cair em contingência hoje,
        // no reenvio da rejeitada ou da que esperava a assinatura).
        attempts: { some: { payloadJson: { contains: '"tpEmis":9' }, sentAt: { gte: desde } } },
      },
      include: { attempts: { orderBy: { attemptNo: 'asc' } } },
      // Revisões E e G: sem teto — a janela `desde` é que limita (a abandonada há muito sai sozinha; a que vence primeiro
      // nunca fica de fora por haver muitas pendentes depois dela).
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  public async findByPartnerRef(partnerRef: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null> {
    // Pendente ainda não tem `partnerRef` (só o AUTHORIZED grava): o parceiro conhece o `ref` da tentativa CORRENTE.
    const attempt = await this.db(tx).fiscalDocumentAttempt.findUnique({ where: { ref: partnerRef }, include: { document: true } });
    const doc = attempt?.document;
    if (doc && !doc.deletedAt && (doc.status === 'SENT' || doc.status === 'PROCESSING') && attempt.attemptNo === doc.currentAttemptNo) {
      return doc;
    }
    return this.db(tx).fiscalDocument.findFirst({
      where: { partnerRef, status: { in: ['SENT', 'PROCESSING'] }, deletedAt: null },
    });
  }

  public async findByChaveOuCodigo(scope: AccountingScope, chaveOuCodigo: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null> {
    return this.db(tx).fiscalDocument.findFirst({ where: { chaveOuCodigo, userId: scope.ownerUserId, deletedAt: null } });
  }

  public async findBySaleKey(scope: AccountingScope, saleKey: string, kind: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null> {
    return this.db(tx).fiscalDocument.findFirst({ where: { ...accountingScopeWhere(scope), saleKey, kind, deletedAt: null } });
  }

  public async findSubstituteOf(scope: AccountingScope, originalId: string, tx?: Prisma.TransactionClient): Promise<FiscalDocument | null> {
    return this.db(tx).fiscalDocument.findFirst({
      where: { ...accountingScopeWhere(scope), substitutesDocumentId: originalId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  public async createSent(scope: AccountingScope, data: CreateSentFiscalDocumentData, tx?: Prisma.TransactionClient): Promise<FiscalDocumentWithAttempts> {
    const { userId, unitId } = accountingScopeWhere(scope);
    const { payloadJson, initialStatus, certFingerprintSha256 = null, ...doc } = data;
    const created = await this.db(tx).fiscalDocument.create({
      data: {
        userId,
        unitId,
        ...doc,
        saleKey: data.saleKey ?? data.saleId,
        status: initialStatus ?? 'SENT',
        currentAttemptNo: 1,
        createdById: scope.actorUserId,
      },
    });
    await this.db(tx).fiscalDocumentAttempt.create({
      data: { documentId: created.id, attemptNo: 1, ref: attemptRef(created.id, 1), payloadJson, certFingerprintSha256 },
    });
    return (await this.findById(scope, created.id, tx)) as FiscalDocumentWithAttempts;
  }

  public async appendAttempt(scope: AccountingScope, data: AppendAttemptData, tx?: Prisma.TransactionClient): Promise<FiscalDocumentAttempt> {
    const doc = await this.db(tx).fiscalDocument.findFirst({ where: { id: data.documentId, ...accountingScopeWhere(scope), deletedAt: null } });
    if (!doc) throw new Error(`fiscal_document_not_found: ${data.documentId}`);
    return this.db(tx).fiscalDocumentAttempt.create({
      data: {
        documentId: doc.id,
        attemptNo: data.attemptNo,
        ref: attemptRef(doc.id, data.attemptNo),
        payloadJson: data.payloadJson,
        certFingerprintSha256: data.certFingerprintSha256 ?? null,
      },
    });
  }

  public async transition(scope: AccountingScope, id: string, data: TransitionData, tx?: Prisma.TransactionClient): Promise<FiscalDocument> {
    const { attemptResult, whenStatusIn, ...fields } = data;
    // A transição que troca a tentativa grava o resultado da nova; nas outras ele só vale se a tentativa dele ainda for a corrente.
    const daCorrente = attemptResult && fields.currentAttemptNo === undefined ? { currentAttemptNo: attemptResult.attemptNo } : null;
    const r = await this.db(tx).fiscalDocument.updateMany({
      where: {
        id,
        ...accountingScopeWhere(scope),
        deletedAt: null,
        ...(whenStatusIn ? { status: { in: [...whenStatusIn] } } : {}),
        ...daCorrente,
      },
      data: fields,
    });
    if (r.count !== 1) {
      throw new Error(whenStatusIn || daCorrente ? `fiscal_document_status_changed: ${id}` : `fiscal_document_not_found: ${id}`);
    }
    if (attemptResult) {
      await this.db(tx).fiscalDocumentAttempt.update({
        where: { documentId_attemptNo: { documentId: id, attemptNo: attemptResult.attemptNo } },
        data: { resultStatus: attemptResult.resultStatus, resultJson: attemptResult.resultJson },
      });
    }
    return (await this.db(tx).fiscalDocument.findFirst({ where: { id } })) as FiscalDocument;
  }

  public async nextNumber(
    scope: AccountingScope,
    kind: FiscalDocumentKind,
    ambiente: SequenceAmbiente,
    serie: number,
    tx: Prisma.TransactionClient,
  ): Promise<bigint> {
    const { userId, unitId } = accountingScopeWhere(scope);
    const row = await tx.fiscalDocumentSequence.upsert({
      where: { userId_unitId_kind_ambiente_serie: { userId, unitId, kind, ambiente, serie } },
      create: { userId, unitId, kind, ambiente, serie, last: 1n },
      update: { last: { increment: 1n } },
    });
    return row.last;
  }

  public async listSequences(scope: AccountingScope, kind: FiscalDocumentKind, tx?: Prisma.TransactionClient): Promise<FiscalSequenceView[]> {
    const { userId, unitId } = accountingScopeWhere(scope);
    const rows = await this.db(tx).fiscalDocumentSequence.findMany({
      where: { userId, unitId, kind },
      orderBy: [{ ambiente: 'asc' }, { serie: 'asc' }],
    });
    return rows.map((r) => ({ ambiente: r.ambiente, serie: r.serie, last: r.last }));
  }

  public async listNumbered(
    scope: AccountingScope,
    kind: FiscalDocumentKind,
    faixa?: { ambiente: string; serie: number; nIni: bigint; nFin: bigint },
    tx?: Prisma.TransactionClient,
  ): Promise<NumberedDocumentView[]> {
    const rows = await this.db(tx).fiscalDocument.findMany({
      where: {
        ...accountingScopeWhere(scope),
        kind,
        deletedAt: null,
        ...(faixa
          ? { ambiente: faixa.ambiente, serie: faixa.serie, numero: { gte: faixa.nIni, lte: faixa.nFin } }
          : { numero: { not: null } }),
      },
      select: { id: true, ambiente: true, serie: true, numero: true, status: true },
      orderBy: [{ ambiente: 'asc' }, { serie: 'asc' }, { numero: 'asc' }],
    });
    return rows.map((r) => ({ id: r.id, ambiente: r.ambiente, serie: r.serie, numero: r.numero as bigint, status: r.status as FiscalDocumentStatus }));
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  // ---- BE-INCR-DFE-ANEXO-PENDENTE (BRIEF item 2) ----

  public async createPendingAttachment(
    scope: AccountingScope,
    data: CreatePendingAttachmentData,
    tx?: Prisma.TransactionClient,
  ): Promise<FiscalDocumentPendingAttachment> {
    const { userId, unitId } = accountingScopeWhere(scope);
    return this.db(tx).fiscalDocumentPendingAttachment.create({
      data: {
        userId,
        unitId,
        documentId: data.documentId,
        status: 'PENDING',
        xmlBytes: data.xmlBytes ? new Uint8Array(data.xmlBytes) : null,
        pdfBytes: data.pdfBytes ? new Uint8Array(data.pdfBytes) : null,
        resultJson: data.resultJson,
      },
    });
  }

  public async listDuePendingAttachments(now: Date, limit: number, tx?: Prisma.TransactionClient): Promise<FiscalDocumentPendingAttachment[]> {
    return this.db(tx).fiscalDocumentPendingAttachment.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: [{ nextAttemptAt: 'asc' }],
      take: limit,
    });
  }

  public async markPendingStep(id: string, patch: PendingAttachmentStepPatch, tx?: Prisma.TransactionClient): Promise<void> {
    await this.db(tx).fiscalDocumentPendingAttachment.update({ where: { id }, data: patch });
  }

  public async markPendingDone(id: string, tx?: Prisma.TransactionClient): Promise<void> {
    await this.db(tx).fiscalDocumentPendingAttachment.update({
      where: { id },
      data: { status: 'DONE', xmlBytes: null, pdfBytes: null, lastError: null },
    });
  }

  public async listAttachmentBackfillCandidates(
    limit: number,
    afterId: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<{ candidates: FiscalDocument[]; nextCursor: string | null }> {
    const page = await this.db(tx).fiscalDocument.findMany({
      where: {
        status: { in: [...NOTA_VALIDA_STATUSES] },
        ambiente: 'producao',
        deletedAt: null,
        xmlAttachmentId: null,
        sourceDocumentId: null,
        ...(afterId ? { id: { gt: afterId } } : {}),
      },
      orderBy: [{ id: 'asc' }],
      take: limit,
    });
    const comPendencia = await this.db(tx).fiscalDocumentPendingAttachment.findMany({
      where: { documentId: { in: page.map((d) => d.id) } },
      select: { documentId: true },
    });
    const ids = new Set(comPendencia.map((p) => p.documentId));
    return {
      candidates: page.filter((d) => !ids.has(d.id)),
      nextCursor: page.length === limit ? page[page.length - 1].id : null,
    };
  }
}
