/**
 * BE-INCR-DFE-ANEXO-PENDENTE — guardas pós-merge do backfill (revisão de #602, autorização do dono 2026-10-13).
 *
 * B: documento que o backfill pula (modo manual) não pode, por ocupar a frente da fila `authorizedAt asc / take`,
 *    impedir que um documento mais novo e reconsultável seja reconsultado.
 * A: o número de pendências históricas (DONE ficam para sempre) não pode derrubar a seleção de candidatos — com
 *    mais pendências que o limite de variáveis do SQLite (32 766), a varredura continua de pé.
 */
const mockPort = {
  name: 'null',
  capabilities: { numbersDps: false, consultar: true, cancelar: true, webhook: false },
  emitir: jest.fn(),
  consultar: jest.fn(),
  cancelar: jest.fn(),
  verifyWebhook: jest.fn(),
};
jest.mock('@/features/accounting/dfe/selectDfeEmissor', () => ({
  __esModule: true,
  selectDfeEmissor: () => ({ enabled: true, ambiente: 'producao', port: mockPort }),
}));

import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { FiscalDocumentRepository, attemptRef } from '@/features/accounting/repositories/FiscalDocumentRepository';
import { FiscalDocumentLifecycleService } from '@/features/accounting/services/FiscalDocumentLifecycleService';
import { resolveAccountingScope } from '@/features/accounting/scope/AccountingScope';
import type { EmissaoResult } from '@/features/accounting/dfe/DfeEmissorPort';

const DONO = 'u-dfe-backfill';
const UNIT = 'unit-dfe-backfill';
const scope = resolveAccountingScope({ userId: DONO }, UNIT);
const repo = new FiscalDocumentRepository();
const upload = jest.fn(async () => {
  throw new Error('disco');
});

const service = new FiscalDocumentLifecycleService(
  repo,
  { getById: jest.fn(async (_s: unknown, id: string) => ({ id })) } as never,
  { upload } as never,
  { attachSourceDocument: jest.fn(), retireSourceDocument: jest.fn() } as never,
  { canEmitFiscalDocument: () => true, canCancelFiscalDocument: () => true } as never,
  { append: jest.fn() } as never,
);

async function autorizado(saleId: string, partner: string, authorizedAt: Date) {
  const doc = await repo.createSent(scope, {
    kind: 'NFSE',
    saleId,
    cTribNac: '060101',
    anchorEntryId: 'entry-x',
    ambiente: 'producao',
    partner,
    serie: 1,
    numero: 1n,
    dCompet: '2026-10-09',
    vServCents: 10000n,
    tpRetISSQN: 1,
    payloadJson: '{"v":1}',
  });
  await repo.transition(scope, doc.id, { status: 'AUTHORIZED', partnerRef: attemptRef(doc.id, 1), chaveOuCodigo: `CHAVE-${saleId}`, authorizedAt });
  return doc;
}

const auth = (docId: string): EmissaoResult => ({
  status: 'AUTHORIZED',
  partnerRef: attemptRef(docId, 1),
  numero: '1',
  chaveOuCodigo: `CHAVE-${docId}`,
  xml: Buffer.from(`<NFSe id="${docId}"/>`),
  errors: [],
});

describe('DFE-ANEXO-PENDENTE — backfill: seleção de candidatos', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' } });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  afterEach(() => {
    mockPort.consultar.mockReset();
  });

  it('B: 50 documentos de modo manual mais antigos não impedem o documento reconsultável mais novo de ganhar pendência', async () => {
    const base = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 50; i++) await autorizado(`sale-manual-${i}`, 'manual', new Date(base + i * 60_000));
    const novo = await autorizado('sale-novo', 'null', new Date(base + 24 * 3_600_000));
    mockPort.consultar.mockImplementation(async () => auth(novo.id));

    for (let tick = 0; tick < 3; tick++) await service.drainPendingAttachmentsOnce();

    expect(await prisma.fiscalDocumentPendingAttachment.count({ where: { documentId: novo.id } })).toBe(1);
  }, 60000);

  it('A: com mais pendências históricas que o limite de variáveis do SQLite, a varredura não estoura e o candidato ganha pendência', async () => {
    await prisma.$executeRawUnsafe(`
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 33000)
      INSERT INTO fiscal_document_pending_attachments
        (id, userId, unitId, documentId, status, resultJson, attempts, nextAttemptAt, createdAt, updatedAt)
      SELECT 'hist-' || i, '${DONO}', '${UNIT}', 'doc-hist-' || i, 'DONE', '{}', 0, 0, 0, 0 FROM n`);
    const doc = await autorizado('sale-apos-historico', 'null', new Date(Date.UTC(2020, 0, 1)));
    mockPort.consultar.mockImplementation(async () => auth(doc.id));

    await service.drainPendingAttachmentsOnce();

    expect(await prisma.fiscalDocumentPendingAttachment.count({ where: { documentId: doc.id } })).toBe(1);
  }, 120000);
});
