/**
 * F-DFE-14 (a) — a nota rejeitada é remontada com o perfil e o cliente ATUAIS. A retenção do ISS pode mudar entre a
 * emissão e o reenvio, e o relatório de ISS lê o documento: ele tem de dizer o mesmo que a tentativa enviada.
 * Repositório (SQLite), ciclo e `NullEmissor` reais; a remontagem é dublê (o teste dela é o da emissão, F-DFE-14).
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { FiscalDocumentRepository } from '@/features/accounting/repositories/FiscalDocumentRepository';
import { FiscalDocumentLifecycleService } from '@/features/accounting/services/FiscalDocumentLifecycleService';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const DONO = 'u-dfe-reenvio-retencao';
const scope = resolveAccountingScopeInternal({ userId: DONO }, 'unit-dfe-reenvio-retencao');
const repo = new FiscalDocumentRepository();
const reassembleGroupForReenvio = jest.fn();
const append = jest.fn();
const service = new FiscalDocumentLifecycleService(
  repo,
  { getById: jest.fn(async (_s: unknown, id: string) => ({ id })), reassembleGroupForReenvio } as never,
  {} as never,
  {} as never,
  { canEmitFiscalDocument: () => true } as never,
  { append } as never,
  { findOverlapping: async () => [] } as never,
);

const dps = (tpRetISSQN: 1 | 2) => ({
  versao: '1.01',
  infDPS: {
    id: 'DPS' + '0'.repeat(42), tpAmb: 1, dhEmi: '2026-11-10T10:00:00-03:00', verAplic: 'x', serie: 1, nDPS: 1, dCompet: '2026-11-10',
    tpEmit: 1, cLocEmi: '3550308',
    prest: { CNPJ: '11222333000181', regTrib: { opSimpNac: 1, regEspTrib: 0 } },
    toma: {
      CNPJ: '11222333000181', xNome: 'Empresa Teste',
      ...(tpRetISSQN === 2 ? { end: { endNac: { cMun: '3550308', CEP: '01001000' }, xLgr: 'Rua das Flores', nro: '100', xBairro: 'Centro' } } : {}),
    },
    serv: { locPrest: { cLocPrestacao: '3550308' }, cServ: { cTribNac: '060101', xDescServ: 'Corte' } },
    valores: {
      vServPrest: { vServ: '100.00' },
      trib: { tribMun: { tribISSQN: 1, tpRetISSQN }, totTrib: { pTotTrib: { pTotTribFed: '0.00', pTotTribEst: '0.00', pTotTribMun: '0.00' } } },
    },
  },
});

const ENV = { DFE_PARTNER_NFSE: process.env.DFE_PARTNER_NFSE, DFE_PARTNER_ENV_NFSE: process.env.DFE_PARTNER_ENV_NFSE };

describe('reenvio da NFS-e rejeitada — a retenção do documento é a da tentativa enviada', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, name: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x', role: 'USER' } });
    process.env.DFE_PARTNER_NFSE = 'null';
    process.env.DFE_PARTNER_ENV_NFSE = 'producao';
  }, 120000);

  afterAll(async () => {
    for (const [k, v] of Object.entries(ENV)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await prisma.$disconnect();
  });

  it.each([
    ['com retenção → sem', 'REJECTED', 2, 1],
    ['sem retenção → com', 'REJECTED', 1, 2],
    ['com retenção, sem mudança', 'REJECTED', 2, 2],
    ['pendente de assinatura, sem retenção → com', 'PENDING_SIGNATURE', 1, 2],
  ] as const)('%s', async (nome, status, antes, depois) => {
    const criado = await repo.createSent(scope, {
      kind: 'NFSE', saleId: `sale-${nome}`, cTribNac: '060101', anchorEntryId: 'entry-x', ambiente: 'producao', partner: 'null', serie: 1,
      numero: BigInt(antes * 10 + depois + (status === 'REJECTED' ? 0 : 100)), dCompet: '2026-11-10', vServCents: 10000n,
      tpRetISSQN: antes, payloadJson: JSON.stringify(dps(antes)),
    });
    await repo.transition(scope, criado.id, { status });
    reassembleGroupForReenvio.mockResolvedValueOnce({ vServCents: 10000, payload: dps(depois), cnpjEmitente: '11222333000181', partnerAccountRef: null });

    await service.reenviar(scope, criado.id);

    const doc = (await repo.findById(scope, criado.id))!;
    const enviada = JSON.parse(doc.attempts.find((a) => a.attemptNo === doc.currentAttemptNo)!.payloadJson) as ReturnType<typeof dps>;
    expect(doc.currentAttemptNo).toBe(2);
    expect(enviada.infDPS.valores.trib.tribMun.tpRetISSQN).toBe(depois);
    expect(doc.tpRetISSQN).toBe(depois);

    // A linha do relatório de ISS (próprio ou retido) sai deste campo.
    await repo.transition(scope, doc.id, { status: 'AUTHORIZED' });
    const noRelatorio = (await repo.findForIssReport(scope, '2026-11-01', '2026-11-30', ['AUTHORIZED'])).find((d) => d.id === doc.id);
    expect(noRelatorio?.tpRetISSQN).toBe(depois);
  });

  it('item 25 (P2): o motivo da alíquota divergente chega à remontagem e a trilha registra a tentativa nova', async () => {
    const criado = await repo.createSent(scope, {
      kind: 'NFSE', saleId: 'sale-aliquota', cTribNac: '060101', anchorEntryId: 'entry-x', ambiente: 'producao', partner: 'null', serie: 1,
      numero: 900n, dCompet: '2026-11-10', vServCents: 10000n, tpRetISSQN: 2, payloadJson: JSON.stringify(dps(2)),
    });
    await repo.transition(scope, criado.id, { status: 'REJECTED' });
    const motivo = 'orientação do contador por escrito';
    reassembleGroupForReenvio.mockResolvedValueOnce({
      vServCents: 10000, payload: dps(2), cnpjEmitente: '11222333000181', partnerAccountRef: null,
      aliquotaIssLiberada: { cTribNac: '060101', competencia: '2026-11', aliquotaNota: '5.00', aliquotaEfetiva: '3.4320', mesReferencia: '2026-10', detalhe: null, motivo },
    });
    append.mockClear();

    await service.reenviar(scope, criado.id, { motivo });

    expect(reassembleGroupForReenvio.mock.lastCall).toContainEqual({ motivo });
    expect(append.mock.calls.map((c) => c[2]).filter((e) => e.eventType === 'dfe.iss_rate_override')).toEqual([
      expect.objectContaining({ targetId: criado.id, payload: expect.objectContaining({ attemptNo: 2, aliquotaNota: '5.00', reason: motivo }) }),
    ]);
  });
});
