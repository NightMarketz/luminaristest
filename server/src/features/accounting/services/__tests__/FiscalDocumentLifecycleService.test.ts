// Mock da SELEÇÃO da porta — controle total sobre emitir/consultar/cancelar por teste, sem
// depender das particularidades de NullEmissor/ManualEmissor (mesmo espírito do mock de
// getFactory() em FiscalDocumentEmissionService.test.ts: isola o que este arquivo testa).
const mockPort = {
  name: 'null',
  capabilities: { kinds: ['NFSE', 'NFE', 'NFCE'], numbersDps: false, consultar: true, cancelar: true, webhook: false },
  emitir: jest.fn(),
  consultar: jest.fn(),
  cancelar: jest.fn(),
  verifyWebhook: jest.fn(),
};
const mockSelection: { enabled: boolean; ambiente: string | null; reason?: string; port: typeof mockPort } = {
  enabled: true,
  ambiente: 'homologacao',
  port: mockPort,
};
jest.mock('../../adapters/dfe/selectDfeEmissor', () => ({
  __esModule: true,
  selectDfeEmissor: () => mockSelection,
}));

import { ConflictError, ValidationError } from '../../../../lib/errors';
import { FiscalDocumentLifecycleService, isValidResultTransition } from '../FiscalDocumentLifecycleService';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import type { CancelResult, EmissaoResult } from '../../ports/DfeEmissorPort';

// BE-INCR-DFE-EVENTOS (item 5): o `cancelar` lê a janela da view — sem prazo configurado, nunca há aviso.
const JANELA_DESCONHECIDA = { cancelarAte: null, substituirAte: null, substituirTeto: null, fonte: 'desconhecida' };

const SCOPE: AccountingScope = {
  ownerUserId: 'u1',
  actorUserId: 'u1',
  unitId: 'unit-1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

function baseDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    userId: 'u1',
    unitId: 'unit-1',
    kind: 'NFSE',
    status: 'SENT',
    saleId: 'sale-1',
    saleKey: 'sale-1',
    cTribNac: '060101',
    anchorEntryId: 'entry-1',
    ambiente: 'homologacao',
    partner: 'null',
    partnerRef: 'doc-1:1',
    serie: 1,
    numero: 1n,
    nNFSe: null,
    chaveOuCodigo: null,
    dCompet: '2026-09-01',
    vServCents: 10000n,
    vDescIncondCents: 0n,
    baseIssCents: null,
    aliqIssBp: null,
    vIssCents: null,
    tpRetISSQN: 1,
    vIbsCents: null,
    vCbsCents: null,
    currentAttemptNo: 1,
    authorizedAt: null,
    cancelledAt: null,
    cancelMotivo: null,
    cancelReason: null,
    errorsJson: null,
    xmlAttachmentId: null,
    pdfAttachmentId: null,
    sourceDocumentId: null,
    createdById: 'u1',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

function pendingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pend-1',
    userId: 'u1',
    unitId: 'unit-1',
    documentId: 'doc-1',
    status: 'PENDING',
    xmlBytes: null as Buffer | null,
    pdfBytes: null as Buffer | null,
    xmlAttachmentId: null as string | null,
    pdfAttachmentId: null as string | null,
    sourceDocumentId: null as string | null,
    resultJson: JSON.stringify({ chaveOuCodigo: 'CHAVE-XYZ', nNFSe: 'NF123', numero: '123', valores: null }),
    attempts: 0,
    nextAttemptAt: new Date(),
    lastError: null as string | null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const REASSEMBLED_PAYLOAD = {
  versao: '1.01' as const,
  infDPS: {
    id: 'DPS' + '0'.repeat(42),
    tpAmb: 2 as const, // baseDoc é homologacao (BE-INCR-DFE-TPAMB)
    dhEmi: new Date().toISOString(),
    verAplic: 'x',
    serie: 1,
    nDPS: 1,
    dCompet: '2026-09-01',
    tpEmit: 1 as const,
    cLocEmi: '3550308',
    prest: { CNPJ: '11222333000181', regTrib: { opSimpNac: 1 as const, regEspTrib: 0 } },
    toma: { CPF: '11144477735', xNome: 'Consumidor' },
    serv: { locPrest: { cLocPrestacao: '3550308' }, cServ: { cTribNac: '060101', xDescServ: 'x' } },
    valores: {
      vServPrest: { vServ: '100.00' },
      trib: { tribMun: { tribISSQN: 1 as const, tpRetISSQN: 1 as const }, totTrib: { pTotTrib: { pTotTribFed: '0.00', pTotTribEst: '0.00', pTotTribMun: '0.00' } } },
    },
  },
};

function makeService(opts: { docs?: Record<string, ReturnType<typeof baseDoc>> } = {}) {
  const docsById = opts.docs ?? { 'doc-1': baseDoc() };
  const repo = {
    findById: jest.fn(async (_scope: unknown, id: string) => (docsById[id] ? { ...docsById[id], attempts: [] } : null)),
    findByPartnerRef: jest.fn(async (ref: string) => Object.values(docsById).find((d) => d.partnerRef === ref) ?? null),
    listPending: jest.fn(async () => Object.values(docsById).filter((d) => d.status === 'SENT' || d.status === 'PROCESSING')),
    listAbandonoDefinitivo: jest.fn(async () => []),
    updatePollState: jest.fn(async () => true),
    // stateful no status: a drenagem da pendência (DFE-ANEXO-PENDENTE) relê o documento depois da autorização.
    transition: jest.fn(async (_scope: unknown, id: string, data: { status: string }) => {
      if (docsById[id]) docsById[id] = { ...docsById[id], status: data.status };
      return baseDoc();
    }),
    appendAttempt: jest.fn(async () => ({ id: 'att-2', documentId: 'doc-1', attemptNo: 2, ref: 'doc-1:2', payloadJson: '{}', sentAt: new Date(), resultStatus: null, resultJson: null })),
    runTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
    createPendingAttachment: jest.fn(async (_scope: unknown, data: { documentId: string; xmlBytes: Buffer | null; pdfBytes: Buffer | null; resultJson: string }) =>
      pendingRow({ documentId: data.documentId, xmlBytes: data.xmlBytes, pdfBytes: data.pdfBytes, resultJson: data.resultJson })),
    listDuePendingAttachments: jest.fn(async () => [] as ReturnType<typeof pendingRow>[]),
    listAttachmentBackfillCandidates: jest.fn(async () => ({ candidates: [] as ReturnType<typeof baseDoc>[], nextCursor: null })),
    markPendingStep: jest.fn(async () => undefined),
    markPendingDone: jest.fn(async () => undefined),
  };
  const emissionService = {
    getById: jest.fn(async (_scope: unknown, id: string) => ({ id, status: docsById[id]?.status ?? 'UNKNOWN', pendencias: [], janela: JANELA_DESCONHECIDA })),
    reassembleGroupForReenvio: jest.fn(async () => ({
      vServCents: 10000,
      payload: REASSEMBLED_PAYLOAD,
      cnpjEmitente: '11222333000181',
      partnerAccountRef: null,
    })),
  };
  const documentAttachmentService = { upload: jest.fn(async () => ({ id: 'att-1' })) };
  const postingService = {
    attachSourceDocument: jest.fn(async () => ({ id: 'srcdoc-1' })),
    retireSourceDocument: jest.fn(async () => undefined),
  };
  const policy = {
    canEmitFiscalDocument: () => true,
    canCancelFiscalDocument: () => true,
    canReadFiscalDocument: () => true, canRead: () => true,
  };
  const auditService = { append: jest.fn() };

  const service = new FiscalDocumentLifecycleService(
    repo as never,
    emissionService as never,
    documentAttachmentService as never,
    postingService as never,
    policy as never,
    auditService as never,
    { findOverlapping: async () => [] } as never, // BE-INCR-NFCE PR-4: faixas inutilizadas (reenvio)
  );
  return { service, repo, emissionService, documentAttachmentService, postingService, policy, auditService, docsById };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSelection.enabled = true;
  mockSelection.ambiente = 'homologacao';
  mockSelection.reason = undefined;
  mockPort.name = 'null';
  mockPort.capabilities = { kinds: ['NFSE', 'NFE', 'NFCE'], numbersDps: false, consultar: true, cancelar: true, webhook: false };
});

describe('isValidResultTransition — item 24, tabela pura (mutation target)', () => {
  it('SENT/PROCESSING aceitam AUTHORIZED, REJECTED, PROCESSING e DENIED (uso denegado)', () => {
    for (const from of ['SENT', 'PROCESSING'] as const) {
      expect(isValidResultTransition(from, 'DENIED')).toBe(true);
      expect(isValidResultTransition(from, 'AUTHORIZED')).toBe(true);
      expect(isValidResultTransition(from, 'REJECTED')).toBe(true);
      expect(isValidResultTransition(from, 'PROCESSING')).toBe(true);
    }
  });

  it('F-DEN-1 a (BE-INCR-DFE-DENIED-SUBSTITUIVEL): CANCELLED só é alvo a partir de SENT/PROCESSING/CONTINGENCY — e só o resultado CANCELLED_AT_FISCO o produz', () => {
    for (const from of ['SENT', 'PROCESSING', 'CONTINGENCY'] as const) expect(isValidResultTransition(from, 'CANCELLED')).toBe(true);
    // MUTATION TARGET: a transição AUTHORIZED -> CANCELLED direta segue só pelo cancelar() — nunca por resultado da porta.
    for (const from of ['AUTHORIZED', 'AUTHORIZED_DIVERGENT', 'CANCEL_ANALYSIS', 'REJECTED', 'PENDING_SIGNATURE'] as const) expect(isValidResultTransition(from, 'CANCELLED')).toBe(false);
  });

  it('estados terminais (AUTHORIZED/REJECTED/CANCELLED) não aceitam nenhuma transição de resultado', () => {
    for (const from of ['AUTHORIZED', 'REJECTED', 'CANCELLED', 'DENIED'] as const) {
      for (const to of ['SENT', 'PROCESSING', 'AUTHORIZED', 'REJECTED', 'CANCELLED', 'DENIED'] as const) {
        expect(isValidResultTransition(from, to)).toBe(false);
      }
    }
  });
});

describe('FiscalDocumentLifecycleService — consultarUm (itens 24-25)', () => {
  it('documento terminal: NÃO toca a porta, devolve a view atual', async () => {
    const { service, emissionService } = makeService({ docs: { 'doc-1': baseDoc({ status: 'AUTHORIZED' }) } });
    await service.consultarUm(SCOPE, 'doc-1');
    expect(mockPort.consultar).not.toHaveBeenCalled();
    expect(emissionService.getById).toHaveBeenCalledWith(SCOPE, 'doc-1');
  });

  it('AUTHORIZED em producao: cria attachment XML+PDF, anexa proveniência (0 lançamentos), grava dfe.authorized', async () => {
    mockSelection.ambiente = 'producao';
    const { service, repo, documentAttachmentService, postingService, auditService } = makeService({
      docs: { 'doc-1': baseDoc({ ambiente: 'producao' }) },
    });
    const result: EmissaoResult = {
      status: 'AUTHORIZED',
      partnerRef: 'ref-1',
      numero: '123',
      nNFSe: 'NF123',
      chaveOuCodigo: 'CHAVE-XYZ',
      xml: Buffer.from('<xml/>'),
      pdf: Buffer.from('%PDF'),
      errors: [],
    };
    mockPort.consultar.mockResolvedValueOnce(result);

    await service.consultarUm(SCOPE, 'doc-1');

    expect(documentAttachmentService.upload).toHaveBeenCalledTimes(2); // xml + pdf
    expect(postingService.attachSourceDocument).toHaveBeenCalledWith(
      SCOPE,
      'entry-1',
      expect.objectContaining({ externalRef: 'CHAVE-XYZ', sourceType: 'dfe.nfse' }),
    );
    expect(repo.transition).toHaveBeenCalledWith(
      SCOPE,
      'doc-1',
      expect.objectContaining({ status: 'AUTHORIZED', chaveOuCodigo: 'CHAVE-XYZ' }),
      expect.anything(),
    );
    // GAP-MAP applyResult (fork do dono 28/09): anexos e proveniência gravados DEPOIS da tx de autorização.
    expect(repo.transition).toHaveBeenLastCalledWith(
      SCOPE,
      'doc-1',
      { status: 'AUTHORIZED', whenStatusIn: ['AUTHORIZED'], xmlAttachmentId: expect.any(String), pdfAttachmentId: expect.any(String), sourceDocumentId: 'srcdoc-1' },
    );
    expect(auditService.append).toHaveBeenCalledWith(
      expect.anything(),
      SCOPE,
      expect.objectContaining({ eventType: 'dfe.authorized' }),
    );
  });

  it('AUTHORIZED em producao: status mudou (cancelamento) entre a autorização e a gravação dos anexos → proveniência aposentada, sem erro', async () => {
    mockSelection.ambiente = 'producao';
    const { service, repo, postingService, docsById } = makeService({ docs: { 'doc-1': baseDoc({ ambiente: 'producao' }) } });
    mockPort.consultar.mockResolvedValueOnce({ status: 'AUTHORIZED', partnerRef: 'ref-1', numero: '123', chaveOuCodigo: 'CHAVE-XYZ', xml: Buffer.from('<xml/>'), errors: [] } as EmissaoResult);
    repo.transition
      .mockImplementationOnce(async () => {
        docsById['doc-1'] = { ...docsById['doc-1'], status: 'AUTHORIZED' };
        return baseDoc({ status: 'AUTHORIZED' });
      })
      .mockImplementationOnce(async () => {
        // O repositório real só lança status_changed quando o status mudou: aqui, o cancelamento ganhou a corrida. A releitura
        // (X11 PR-3, revisão #1144) vê CANCELLED — nota que deixou de ser válida → proveniência aposentada.
        docsById['doc-1'] = { ...docsById['doc-1'], status: 'CANCELLED' };
        throw new Error('fiscal_document_status_changed: doc-1');
      });
    await expect(service.consultarUm(SCOPE, 'doc-1')).resolves.toBeDefined();
    expect(repo.transition).toHaveBeenLastCalledWith(SCOPE, 'doc-1', expect.objectContaining({ whenStatusIn: ['AUTHORIZED'], sourceDocumentId: 'srcdoc-1' }));
    expect(postingService.retireSourceDocument).toHaveBeenCalledWith(SCOPE, 'srcdoc-1', 'dfe_status_changed');
  });

  it('AUTHORIZED em homologacao: NÃO anexa attachment nem proveniência (ADR §9.2 item 5)', async () => {
    const { service, repo, documentAttachmentService, postingService } = makeService({
      docs: { 'doc-1': baseDoc({ ambiente: 'homologacao' }) },
    });
    mockPort.consultar.mockResolvedValueOnce({ status: 'AUTHORIZED', partnerRef: 'ref-1', numero: '123', chaveOuCodigo: 'CHAVE-XYZ', errors: [] } as EmissaoResult);
    await service.consultarUm(SCOPE, 'doc-1');
    expect(documentAttachmentService.upload).not.toHaveBeenCalled();
    expect(postingService.attachSourceDocument).not.toHaveBeenCalled();
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'AUTHORIZED', sourceDocumentId: null }), expect.anything());
  });

  it('AUTHORIZED sem chaveOuCodigo no retorno -> lança (ADR D3 iv), nunca transiciona', async () => {
    const { service, repo } = makeService();
    mockPort.consultar.mockResolvedValueOnce({ status: 'AUTHORIZED', partnerRef: 'ref-1', numero: '123', errors: [] } as EmissaoResult);
    await expect(service.consultarUm(SCOPE, 'doc-1')).rejects.toThrow(/dfe_authorized_incompleto/);
    expect(repo.transition).not.toHaveBeenCalled();
  });

  // ACHADO REAL da revisão independente (PR #350): NullEmissor.consultar() nunca devolve
  // numero/nNFSe (só emitir() ecoa, e aquele resultado imediato é descartado por design) — sem o
  // fallback pra doc.numero (numeração LOCAL, numbersDps=false), NENHUM documento chegaria a
  // AUTHORIZED pelo adaptador de referência do próprio BRIEF. Reproduz exatamente o shape real de
  // NullEmissor.consultar(): { status, partnerRef, chaveOuCodigo, errors } — sem numero/nNFSe.
  it('AUTHORIZED sem numero/nNFSe no retorno, mas doc.numero já atribuído localmente -> autoriza (numeração local, numbersDps=false)', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ ambiente: 'homologacao', numero: 7n }) } });
    mockPort.consultar.mockResolvedValueOnce({ status: 'AUTHORIZED', partnerRef: 'doc-1:1', chaveOuCodigo: 'NULLCHAVE123', errors: [] } as EmissaoResult);
    await service.consultarUm(SCOPE, 'doc-1');
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'AUTHORIZED', chaveOuCodigo: 'NULLCHAVE123' }), expect.anything());
  });

  it('AUTHORIZED sem numero/nNFSe E sem doc.numero atribuído -> ainda lança (nada supre o número)', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ numero: null }) } });
    mockPort.consultar.mockResolvedValueOnce({ status: 'AUTHORIZED', partnerRef: 'ref-1', chaveOuCodigo: 'X', errors: [] } as EmissaoResult);
    await expect(service.consultarUm(SCOPE, 'doc-1')).rejects.toThrow(/dfe_authorized_incompleto/);
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('REJECTED: grava errorsJson e audita dfe.rejected com errorCodes', async () => {
    const { service, repo, auditService } = makeService();
    const result: EmissaoResult = { status: 'REJECTED', partnerRef: 'ref-1', errors: [{ code: 'E123', message: 'CNPJ inválido' }] };
    mockPort.consultar.mockResolvedValueOnce(result);
    await service.consultarUm(SCOPE, 'doc-1');
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'REJECTED', errorsJson: JSON.stringify(result.errors) }), expect.anything());
    expect(auditService.append).toHaveBeenCalledWith(expect.anything(), SCOPE, expect.objectContaining({ eventType: 'dfe.rejected', payload: expect.objectContaining({ errorCodes: JSON.stringify(['E123']) }) }));
  });

  it('DENIED (uso denegado, L-20261124-054021-cbc8): terminal, grava errorsJson e audita dfe.denied — nunca dfe.rejected', async () => {
    const { service, repo, auditService } = makeService();
    const result: EmissaoResult = { status: 'DENIED', partnerRef: 'ref-1', errors: [{ code: '110', message: 'Uso Denegado' }] };
    mockPort.consultar.mockResolvedValueOnce(result);
    await service.consultarUm(SCOPE, 'doc-1');
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'DENIED', errorsJson: JSON.stringify(result.errors) }), expect.anything());
    expect(auditService.append).toHaveBeenCalledWith(expect.anything(), SCOPE, expect.objectContaining({ eventType: 'dfe.denied', payload: expect.objectContaining({ errorCodes: JSON.stringify(['110']) }) }));
    expect(auditService.append).not.toHaveBeenCalledWith(expect.anything(), SCOPE, expect.objectContaining({ eventType: 'dfe.rejected' }));
  });

  it('DENIED não é reenviável (só REJECTED/PENDING_SIGNATURE reenviam)', async () => {
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'DENIED' }) } });
    await expect(service.reenviar(SCOPE, 'doc-1')).rejects.toThrow(/reenvio_bloqueado/);
  });

  it('porta desabilitada -> 400 nomeado, porta nunca chamada', async () => {
    mockSelection.enabled = false;
    mockSelection.reason = 'DFE_PARTNER não configurado';
    const { service, repo } = makeService();
    await expect(service.consultarUm(SCOPE, 'doc-1')).rejects.toThrow(/dfe_disabled/);
    expect(repo.transition).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentLifecycleService — reenviar (item 26)', () => {
  it('só de REJECTED — outro status bloqueia sem tocar a porta', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    await expect(service.reenviar(SCOPE, 'doc-1')).rejects.toThrow(/reenvio_bloqueado/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
    expect(mockPort.emitir).not.toHaveBeenCalled();
  });

  it('de REJECTED: cria tentativa n+1 com a numeração ORIGINAL, volta pra SENT, chama a porta de novo', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', currentAttemptNo: 1, numero: 42n }) } });
    mockPort.emitir.mockResolvedValueOnce({ status: 'PROCESSING', partnerRef: 'doc-1:2', errors: [] });

    await service.reenviar(SCOPE, 'doc-1');

    expect(repo.appendAttempt).toHaveBeenCalledWith(SCOPE, expect.objectContaining({ documentId: 'doc-1', attemptNo: 2 }), expect.anything());
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'SENT', currentAttemptNo: 2, errorsJson: null }), expect.anything());
    const appendAttemptCalls = repo.appendAttempt.mock.calls as unknown as Array<[unknown, { payloadJson: string }]>;
    const sentPayload = JSON.parse(appendAttemptCalls[0][1].payloadJson);
    expect(sentPayload.infDPS.nDPS).toBe(42); // numeração original, não reconsumida
    expect(mockPort.emitir).toHaveBeenCalledWith(expect.objectContaining({ ref: 'doc-1:2' }));
  });

  it('falha de rede no reenvio: grava errorsJson, mantém SENT, sem tentativa n+2 automática', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', currentAttemptNo: 1, numero: 42n }) } });
    mockPort.emitir.mockRejectedValueOnce(new Error('timeout de rede'));
    await service.reenviar(SCOPE, 'doc-1');
    expect(repo.appendAttempt).toHaveBeenCalledTimes(1); // só a tentativa 2 — nenhuma 3ª automática
    const transitionCalls = repo.transition.mock.calls as unknown as Array<[unknown, unknown, Record<string, unknown>]>;
    const lastTransitionCall = transitionCalls[transitionCalls.length - 1];
    expect(lastTransitionCall[2]).toEqual(expect.objectContaining({ status: 'SENT', errorsJson: expect.stringContaining('dfe_reenvio_failed') }));
  });
});

describe('FiscalDocumentLifecycleService — reenviar e tpAmb [103] (BE-INCR-DFE-TPAMB itens 5-6)', () => {
  // A remontagem real (FiscalDocumentEmissionService) deriva tpAmb do ambiente que recebe; sem ambiente
  // (o contrato de hoje) ela grava 1. O mock reproduz as duas coisas para o teste medir o que o reenvio PASSA.
  function withAmbienteAwareReassemble(emissionService: ReturnType<typeof makeService>['emissionService']) {
    emissionService.reassembleGroupForReenvio.mockImplementation((async (...args: unknown[]) => ({
      vServCents: 10000,
      payload: { ...REASSEMBLED_PAYLOAD, infDPS: { ...REASSEMBLED_PAYLOAD.infDPS, tpAmb: args[4] === 'homologacao' ? 2 : 1 } },
      cnpjEmitente: '11222333000181',
      partnerAccountRef: null,
    })) as never);
  }

  it('item 5 — mesmo ambiente (homologacao): remonta com o ambiente do documento e a tentativa + a porta levam tpAmb 2', async () => {
    const { service, repo, emissionService } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', ambiente: 'homologacao', numero: 42n }) } });
    withAmbienteAwareReassemble(emissionService);
    mockPort.emitir.mockResolvedValueOnce({ status: 'PROCESSING', partnerRef: 'doc-1:2', errors: [] });

    await service.reenviar(SCOPE, 'doc-1');

    const appendAttemptCalls = repo.appendAttempt.mock.calls as unknown as Array<[unknown, { payloadJson: string }]>;
    const emitirCalls = mockPort.emitir.mock.calls as unknown as Array<[{ ambiente: string; payload: { infDPS: { tpAmb: number } } }]>;
    expect({
      remontadoCom: (emissionService.reassembleGroupForReenvio.mock.calls[0] as unknown[])[4],
      tentativa: JSON.parse(appendAttemptCalls[0][1].payloadJson).infDPS.tpAmb,
      porta: { ambiente: emitirCalls[0][0].ambiente, tpAmb: emitirCalls[0][0].payload.infDPS.tpAmb },
    }).toEqual({ remontadoCom: 'homologacao', tentativa: 2, porta: { ambiente: 'homologacao', tpAmb: 2 } });
  });

  it.each([
    ['homologacao', 'producao'],
    ['producao', 'homologacao'],
  ])('item 6 (F-AMB-2 a) — tpAmb: documento em %s com a emissão configurada em %s → 400 ambiente_divergente, nada escrito', async (docAmbiente, envAmbiente) => {
    const { service, repo, auditService, emissionService } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', ambiente: docAmbiente }) } });
    withAmbienteAwareReassemble(emissionService);
    mockSelection.ambiente = envAmbiente;

    let caught: unknown;
    try {
      await service.reenviar(SCOPE, 'doc-1');
    } catch (e) {
      caught = e;
    }
    expect({
      erro: caught instanceof ValidationError ? caught.message : String(caught),
      faltantes: (caught as { details?: { faltantes?: string[] } } | undefined)?.details?.faltantes ?? [],
      appendAttempt: repo.appendAttempt.mock.calls.length,
      audit: auditService.append.mock.calls.length,
      porta: mockPort.emitir.mock.calls.length,
    }).toEqual({
      erro: expect.stringContaining('reenvio_bloqueado: ambiente_divergente'),
      faltantes: [expect.stringMatching(new RegExp(`${docAmbiente}.*${envAmbiente}`))],
      appendAttempt: 0,
      audit: 0,
      porta: 0,
    });
  });

  it('item 7 (F-AMB-3 a) — tpAmb da remontagem ≠ ambiente do documento: lança dfe_tpamb_invariant antes de qualquer escrita', async () => {
    const { service, repo, auditService, emissionService } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', ambiente: 'homologacao' }) } });
    emissionService.reassembleGroupForReenvio.mockResolvedValueOnce({
      vServCents: 10000,
      payload: { ...REASSEMBLED_PAYLOAD, infDPS: { ...REASSEMBLED_PAYLOAD.infDPS, tpAmb: 1 as never } },
      cnpjEmitente: '11222333000181',
      partnerAccountRef: null,
    });
    await expect(service.reenviar(SCOPE, 'doc-1')).rejects.toThrow(/dfe_tpamb_invariant/);
    expect(repo.appendAttempt).not.toHaveBeenCalled();
    expect(auditService.append).not.toHaveBeenCalled();
    expect(mockPort.emitir).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentLifecycleService — cancelar (item 29)', () => {
  it('só de AUTHORIZED — outro status bloqueia sem tocar a porta', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    await expect(service.cancelar(SCOPE, 'doc-1', { cMotivo: 1, xMotivo: 'x'.repeat(20) })).rejects.toThrow(/cancelamento_bloqueado/);
    expect(repo.runTransaction).not.toHaveBeenCalled();
    expect(mockPort.cancelar).not.toHaveBeenCalled();
  });

  it('CANCELLED: transiciona, audita dfe.cancelled, retira a proveniência — nunca toca venda/razão', async () => {
    const { service, repo, postingService, auditService } = makeService({
      docs: { 'doc-1': baseDoc({ status: 'AUTHORIZED', sourceDocumentId: 'srcdoc-1' }) },
    });
    mockPort.cancelar.mockResolvedValueOnce({ status: 'CANCELLED', errors: [] } as CancelResult);
    await service.cancelar(SCOPE, 'doc-1', { cMotivo: 2, xMotivo: 'serviço não prestado xxxx' });
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'CANCELLED', cancelMotivo: 2, saleKey: 'cancelled:doc-1:sale-1' }), expect.anything());
    expect(auditService.append).toHaveBeenCalledWith(expect.anything(), SCOPE, expect.objectContaining({ eventType: 'dfe.cancelled', payload: { documentId: 'doc-1', cMotivo: '2', evento: 'e101101' } })); // + evento (X11 PR-2, Q2)
    expect(postingService.retireSourceDocument).toHaveBeenCalledWith(SCOPE, 'srcdoc-1', expect.stringContaining('dfe_cancelled'));
  });

  it('OUT_OF_WINDOW -> 409 (E0822), documento NÃO transiciona', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'AUTHORIZED' }) } });
    mockPort.cancelar.mockResolvedValueOnce({ status: 'OUT_OF_WINDOW', errors: [] } as CancelResult);
    await expect(service.cancelar(SCOPE, 'doc-1', { cMotivo: 1, xMotivo: 'x'.repeat(20) })).rejects.toThrow(ConflictError);
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('REJECTED pelo parceiro -> 409, documento NÃO transiciona', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'AUTHORIZED' }) } });
    mockPort.cancelar.mockResolvedValueOnce({ status: 'REJECTED', errors: [{ code: 'X', message: 'negado' }] } as CancelResult);
    await expect(service.cancelar(SCOPE, 'doc-1', { cMotivo: 1, xMotivo: 'x'.repeat(20) })).rejects.toThrow(ConflictError);
    expect(repo.transition).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentLifecycleService — pollPendingOnce (item 27, skip+log vs alerta)', () => {
  it('erro de código próprio dfe_* -> skip+log (não conta como failed)', async () => {
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    mockPort.consultar.mockRejectedValueOnce(new ValidationError('dfe_algum_erro_de_dominio'));
    const summary = await service.pollPendingOnce(new Date());
    expect(summary.skipped).toBe(1);
    expect(summary.failed).toBe(0);
  });

  it('erro genérico (não dfe_*) -> conta como failed (alerta)', async () => {
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    mockPort.consultar.mockRejectedValueOnce(new Error('erro de infraestrutura, não é dfe_*'));
    const summary = await service.pollPendingOnce(new Date());
    expect(summary.failed).toBe(1);
    expect(summary.skipped).toBe(0);
  });

  it('sucesso: aplica o resultado e conta como updated', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    mockPort.consultar.mockResolvedValueOnce({ status: 'PROCESSING', partnerRef: 'doc-1:1', errors: [] } as EmissaoResult);
    const summary = await service.pollPendingOnce(new Date());
    expect(summary.updated).toBe(1);
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'PROCESSING' }));
  });

  it('porta desabilitada globalmente -> skip em lote, nenhum documento tocado', async () => {
    mockSelection.enabled = false;
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT' }) } });
    const summary = await service.pollPendingOnce(new Date());
    expect(summary.skipped).toBe(1);
    expect(mockPort.consultar).not.toHaveBeenCalled();
  });
});

describe('FiscalDocumentLifecycleService — webhookReceived (item 28)', () => {
  it('adaptador sem capabilities.webhook -> 401 sempre, 0 escrita (Null/File deste BRIEF)', async () => {
    mockPort.capabilities = { kinds: ['NFSE', 'NFE', 'NFCE'], numbersDps: false, consultar: true, cancelar: true, webhook: false };
    const { service, repo } = makeService();
    const result = await service.webhookReceived('null', {}, Buffer.from('{}'));
    expect(result.status).toBe(401);
    expect(repo.transition).not.toHaveBeenCalled();
    expect(repo.runTransaction).not.toHaveBeenCalled();
    expect(mockPort.verifyWebhook).not.toHaveBeenCalled(); // nem chega a verificar — capability já reprova
  });

  it("':partner' diferente do parceiro habilitado -> 401", async () => {
    const { service } = makeService();
    const result = await service.webhookReceived('outro-parceiro', {}, Buffer.from('{}'));
    expect(result.status).toBe(401);
  });

  it('assinatura inválida (mesmo com capability) -> 401, 0 escrita', async () => {
    mockPort.capabilities = { kinds: ['NFSE', 'NFE', 'NFCE'], numbersDps: false, consultar: true, cancelar: true, webhook: true };
    mockPort.verifyWebhook.mockReturnValueOnce({ ok: false });
    const { service, repo } = makeService();
    const result = await service.webhookReceived('null', {}, Buffer.from('{}'));
    expect(result.status).toBe(401);
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('assinatura válida: acorda a re-consulta do partnerRef, nunca transiciona pelo corpo diretamente', async () => {
    mockPort.capabilities = { kinds: ['NFSE', 'NFE', 'NFCE'], numbersDps: false, consultar: true, cancelar: true, webhook: true };
    mockPort.verifyWebhook.mockReturnValueOnce({ ok: true, partnerRef: 'doc-1:1' });
    mockPort.consultar.mockResolvedValueOnce({ status: 'PROCESSING', partnerRef: 'doc-1:1', errors: [] } as EmissaoResult);
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT', partnerRef: 'doc-1:1' }) } });
    const result = await service.webhookReceived('null', {}, Buffer.from('{}'));
    expect(result.status).toBe(200);
    expect(mockPort.consultar).toHaveBeenCalledWith('doc-1:1');
    expect(repo.transition).toHaveBeenCalledWith(SCOPE, 'doc-1', expect.objectContaining({ status: 'PROCESSING' }));
  });
});

describe('BE-INCR-DFE-MANUAL — adaptador do documento (item 9) e documento que não consulta (item 10)', () => {
  it('job: documento do modo manual é PULADO sem escrita — nunca consultado pelo adaptador do env (null)', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT', partner: 'manual' }) } });
    const summary = await service.pollPendingOnce(new Date());
    expect(summary).toEqual({ total: 1, updated: 0, skipped: 1, failed: 0 });
    expect(mockPort.consultar).not.toHaveBeenCalled();
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('job: documento do parceiro do env continua sendo consultado (a mudança não cega o caminho normal)', async () => {
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT', partner: 'null' }) } });
    mockPort.consultar.mockResolvedValueOnce({ status: 'PROCESSING', partnerRef: 'doc-1:1', errors: [] } as EmissaoResult);
    const summary = await service.pollPendingOnce(new Date());
    expect(summary.updated).toBe(1);
    expect(mockPort.consultar).toHaveBeenCalledTimes(1);
  });

  it('job: documento de parceiro sem adaptador (ex.: o antigo file) → skip+log por dfe_adapter_unknown', async () => {
    const { service } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT', partner: 'file' }) } });
    const summary = await service.pollPendingOnce(new Date());
    expect(summary).toEqual({ total: 1, updated: 0, skipped: 1, failed: 0 });
  });

  it('consultar um documento manual → 409 DFE_CONSULTA_MANUAL, porta nunca tocada', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'SENT', partner: 'manual' }) } });
    await expect(service.consultarUm(SCOPE, 'doc-1')).rejects.toMatchObject({ statusCode: 409, errorCode: 'DFE_CONSULTA_MANUAL' });
    expect(mockPort.consultar).not.toHaveBeenCalled();
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('cancelar pela porta um documento manual → 409 DFE_CANCEL_MANUAL (o caminho é o cancelamento-manual)', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'AUTHORIZED', partner: 'manual' }) } });
    await expect(service.cancelar(SCOPE, 'doc-1', { cMotivo: 1, xMotivo: 'erro de digitação no portal' })).rejects.toMatchObject({ statusCode: 409, errorCode: 'DFE_CANCEL_MANUAL' });
    expect(mockPort.cancelar).not.toHaveBeenCalled();
    expect(repo.transition).not.toHaveBeenCalled();
  });

  it('reenviar um documento manual REJECTED: a DPS reenviada sai sem id/serie/nDPS (F-MAN-4 a)', async () => {
    const { service, repo } = makeService({ docs: { 'doc-1': baseDoc({ status: 'REJECTED', partner: 'manual', numero: null }) } });
    await service.reenviar(SCOPE, 'doc-1');
    const payload = JSON.parse((repo.appendAttempt.mock.calls[0] as unknown[])[1] ? ((repo.appendAttempt.mock.calls[0] as unknown[])[1] as { payloadJson: string }).payloadJson : '{}');
    expect(payload.infDPS).not.toHaveProperty('nDPS');
    expect(payload.infDPS).not.toHaveProperty('serie');
    expect(payload.infDPS).not.toHaveProperty('id');
    expect(mockPort.emitir).not.toHaveBeenCalled(); // o adaptador do documento é o ManualEmissor, não o do env
  });
});

// GAP-MAP "DF-e — consultar, cancelar e webhook usam o ambiente do env, não o do documento" — teste-guarda
// (sessao-instrumentacao, 07/10). Assere só o que as duas correções possíveis (bloquear ou rotear pelo ambiente do
// documento) têm em comum: a porta configurada para OUTRO ambiente nunca é chamada com este documento.
describe('GAP-MAP — ambiente do documento × ambiente do env (consultar/cancelar)', () => {
  it('documento de homologacao com env em producao: a porta do env não é chamada para consultar nem cancelar', async () => {
    mockSelection.ambiente = 'producao';
    const { service } = makeService({
      docs: {
        'doc-1': baseDoc({ status: 'PROCESSING', ambiente: 'homologacao' }),
        'doc-2': baseDoc({ id: 'doc-2', status: 'AUTHORIZED', ambiente: 'homologacao', partnerRef: 'doc-2:1', chaveOuCodigo: 'CH' }),
      },
    });
    mockPort.consultar.mockResolvedValue({ status: 'PROCESSING', partnerRef: 'doc-1:1', errors: [] } satisfies EmissaoResult);
    mockPort.cancelar.mockResolvedValue({ status: 'CANCELLED', errors: [] } satisfies CancelResult);

    await service.consultarUm(SCOPE, 'doc-1').catch(() => undefined);
    await service.cancelar(SCOPE, 'doc-2', { cMotivo: 1, xMotivo: 'erro na emissão — guarda' }).catch(() => undefined);

    expect({ consultar: mockPort.consultar.mock.calls.length, cancelar: mockPort.cancelar.mock.calls.length }).toEqual({ consultar: 0, cancelar: 0 });
  });
});
