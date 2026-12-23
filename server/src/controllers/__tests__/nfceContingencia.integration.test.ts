/**
 * X10a PR-9 (BE-INCR-NFCE-EMENDA-1 E-9; D-2026-10-29-X10A-PR7-9-FORKS decisões 4, 6 e 8) — contrato HTTP da contingência
 * off-line da NFC-e por unidade e ambiente e o repositório Prisma real (estado e nota normal órfã): uma linha por
 * (unidade, ambiente), audit da allowlist sem o xJust, a saída AUTO que não derruba a MANUAL e tenancy.
 */
// Só a porta da SEFAZ é dublê: banco (SQLite), repositórios, numeração, transação da contingência, órfã e auditoria são os reais.
const mockPorta = { current: null as unknown };
jest.mock('@/features/accounting/adapters/dfe/resolveEmissor', () => ({ __esModule: true, resolveEmissorFor: () => mockPorta.current }));
jest.mock('@/features/accounting/adapters/dfe/selectDfeEmissor', () => ({ __esModule: true, selectDfeEmissor: () => ({ enabled: true, port: mockPorta.current, ambiente: 'homologacao' }) }));

import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { SefazTransporteError } from '@/features/accounting/adapters/dfe/sefaz/SefazSoapClient';
import { DfeTransporteIndisponivelError } from '@/features/accounting/ports/DfeEmissorPort';
import { POLL_MAX_ATTEMPTS } from '@/features/accounting/services/FiscalDocumentLifecycleService';
import { inputNfce } from '@/features/accounting/models/__tests__/nfeMontagem.fixture';
import { montarNfe, numerarNfe } from '@/features/accounting/models/nfeMontagem';
import { NfceContingenciaViewSchema } from '@/features/accounting/dtos/NfceContingenciaDto';
import { NfceContingenciaRepository } from '@/features/accounting/repositories/NfceContingenciaRepository';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();
const BASE = '/api/accounting/nfce-contingencia';
const XJUST = 'Queda do link de internet da loja desde as 10h';

let dono: { id: string; username: string };
let outro: { id: string; username: string };
let unitId: string;
const payloadOf = (p: unknown) => (typeof p === 'string' ? JSON.parse(p) : p) as Record<string, unknown>;

describe('X10a PR-9 — contingência off-line da NFC-e por unidade', () => {
  beforeAll(async () => {
    pushTestSchema();
    dono = await prisma.user.create({ data: { name: 'cont', username: 'cont-dono', email: 'cont@test.local', password: 'x', role: 'USER' } });
    outro = await prisma.user.create({ data: { name: 'cont2', username: 'cont-outro', email: 'cont2@test.local', password: 'x', role: 'USER' } });
    const units = await prisma.dynamicTable.create({
      data: { userId: dono.id, name: 'Units', internalName: 'units', category: 'business', schema: { fields: [] } as never },
    });
    unitId = (await prisma.dynamicTableData.create({ data: { dynamicTableId: units.id, data: { name: 'Centro', cnpj: '11.444.777/0001-61' } as never } })).id;
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('DTO: ligar sem xJust, xJust curto, xJust ao desligar ou campo extra ⇒ 400', async () => {
    for (const body of [
      { ambiente: 'homologacao', ativa: true },
      { ambiente: 'homologacao', ativa: true, xJust: 'curto' },
      { ambiente: 'homologacao', ativa: false, xJust: XJUST },
      { ambiente: 'homologacao', ativa: true, xJust: XJUST, extra: 1 },
    ]) {
      expect((await request(app).put(`${BASE}/${unitId}`).set(authHeader(dono)).send(body)).status).toBe(400);
    }
    expect(await prisma.nfceContingencia.count()).toBe(0);
  });

  it('GET sem linha ⇒ os dois ambientes desligados', async () => {
    const r = await request(app).get(`${BASE}/${unitId}`).set(authHeader(dono));
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual([
      { unitId, ambiente: 'homologacao', ativa: false, origem: null, dhCont: null, xJust: null },
      { unitId, ambiente: 'producao', ativa: false, origem: null, dhCont: null, xJust: null },
    ]);
  });

  it('PUT liga (MANUAL, dhCont, xJust); audit dfe.contingency_entered sem o xJust; a saída AUTO não a derruba; PUT desliga ⇒ contingency_left', async () => {
    const r = await request(app).put(`${BASE}/${unitId}`).set(authHeader(dono)).send({ ambiente: 'homologacao', ativa: true, xJust: XJUST });
    expect(r.status).toBe(200);
    expect(NfceContingenciaViewSchema.parse(r.body.data)).toMatchObject({ unitId, ambiente: 'homologacao', ativa: true, origem: 'MANUAL', xJust: XJUST });
    const [ev] = await prisma.auditEvent.findMany({ where: { eventType: 'dfe.contingency_entered' } });
    expect(Object.keys(payloadOf(ev.payload)).sort()).toEqual(['ambiente', 'dhCont', 'origem', 'unitId']);
    expect(JSON.stringify(ev.payload)).not.toContain(XJUST);

    const repo = new NfceContingenciaRepository();
    const scope = resolveAccountingScopeInternal({ userId: dono.id }, unitId);
    expect(await repo.desligar(scope, 'homologacao', 'AUTO')).toBe(false); // decisão 8: a saída automática não tira a manual
    expect((await repo.findEstado(scope, 'homologacao'))?.ativa).toBe(true);

    const off = await request(app).put(`${BASE}/${unitId}`).set(authHeader(dono)).send({ ambiente: 'homologacao', ativa: false });
    expect(off.body.data).toMatchObject({ ativa: false, dhCont: null, xJust: null });
    expect(await prisma.auditEvent.count({ where: { eventType: 'dfe.contingency_left' } })).toBe(1);
    expect(await prisma.nfceContingencia.count({ where: { userId: dono.id } })).toBe(1); // uma linha por (unidade, ambiente)
  });

  it('repositório real: AUTO sai pelo desligar(AUTO); órfã PENDING listada só depois de olderThan, atualizada e achada pelo documento', async () => {
    const repo = new NfceContingenciaRepository();
    const scope = resolveAccountingScopeInternal({ userId: dono.id }, unitId);
    await repo.ligar(scope, 'producao', { origem: 'AUTO', dhCont: new Date(), xJust: 'Falha de comunicacao com a SEFAZ' });
    expect(await repo.desligar(scope, 'producao', 'AUTO')).toBe(true);
    expect(await repo.desligar(scope, 'producao', 'AUTO')).toBe(false);

    const chave = `35261011444777000161650030000000011${'12345678'}0`;
    const orfa = await repo.createOrfa(scope, { documentId: 'doc-x', ambiente: 'homologacao', serie: 3, numero: 1n, chave });
    expect(orfa).toMatchObject({ status: 'PENDING', tentativas: 0, numero: 1n });
    expect(await repo.listOrfasPendentes(new Date(orfa.createdAt.getTime() - 1), 10)).toHaveLength(0);
    expect((await repo.listOrfasPendentes(new Date(Date.now() + 1000), 10)).map((o) => o.id)).toEqual([orfa.id]);
    await repo.updateOrfa(orfa.id, { status: 'FAILED', tentativas: 1, ultimoErro: '501 fora do prazo' });
    expect(await repo.listOrfasPendentes(new Date(Date.now() + 1000), 10)).toHaveLength(0);
    expect(await repo.listOrfasDosDocumentos(scope, ['doc-x'])).toEqual([expect.objectContaining({ status: 'FAILED', ultimoErro: '501 fora do prazo' })]);
    const alheio = resolveAccountingScopeInternal({ userId: outro.id }, unitId);
    expect(await repo.listOrfasDosDocumentos(alheio, ['doc-x'])).toHaveLength(0);
  });

  it('revisão F (órfãs): a que espera é tocada e vai para o fim do rodízio — não toma o teto das outras', async () => {
    const repo = new NfceContingenciaRepository();
    const scope = resolveAccountingScopeInternal({ userId: dono.id }, unitId);
    const chave = (n: number) => `352610114447770001616500300000000${n}9${'12345678'}0`;
    const a = await repo.createOrfa(scope, { documentId: 'doc-r1', ambiente: 'homologacao', serie: 3, numero: 11n, chave: chave(11) });
    await new Promise((r) => setTimeout(r, 15));
    const b = await repo.createOrfa(scope, { documentId: 'doc-r2', ambiente: 'homologacao', serie: 3, numero: 12n, chave: chave(12) });
    const futuro = new Date(Date.now() + 1000);
    expect((await repo.listOrfasPendentes(futuro, 1)).map((o) => o.id)).toEqual([a.id]);
    await new Promise((r) => setTimeout(r, 15));
    await repo.updateOrfa(a.id, { tentativas: 1 }); // o job tocou a que espera
    expect((await repo.listOrfasPendentes(futuro, 1)).map((o) => o.id)).toEqual([b.id]);
  });

  // D-2026-12-23-NFCE-DEMORA-CONSULTA: a NFC-e normal que ficou sem resposta é consultada; só depois a venda sai em contingência.
  describe('NFC-e normal sem resposta da SEFAZ (relógio injetado)', () => {
    const MIN = 60_000;
    const consultar = jest.fn();
    let n = 800;
    let t0: number;
    const scope = () => resolveAccountingScopeInternal({ userId: dono.id }, unitId);
    const lifecycle = () => getFactory().getFiscalDocumentLifecycleService();
    /** `depoisMs` é o relógio do tick; a carência (`olderThan`) fica no futuro para o `updatedAt` real não decidir nada aqui. */
    const poll = (depoisMs: number) => lifecycle().pollPendingOnce(new Date(Date.now() + 60 * MIN), { now: new Date(t0 + depoisMs) });
    const naoConsta = (chave: string) => ({ status: 'PROCESSING', partnerRef: chave, errors: [{ code: '217', message: 'NF-e nao consta na base de dados da SEFAZ' }] });
    const docDe = (id: string) => prisma.fiscalDocument.findUniqueOrThrow({ where: { id } });
    const tentativas = (id: string) => prisma.fiscalDocumentAttempt.findMany({ where: { documentId: id }, orderBy: { attemptNo: 'asc' } });
    const orfasDe = (id: string) => prisma.nfceContingenciaOrfa.findMany({ where: { documentId: id } });

    beforeEach(async () => {
      consultar.mockReset();
      t0 = Date.now();
      mockPorta.current = { name: 'sefaz', capabilities: { consultar: true, contingenciaOffline: true, assinaturaRemota: false, resultadoSincrono: false }, consultar };
      await prisma.nfceContingencia.updateMany({ data: { ativa: false } });
    });
    afterEach(async () => {
      await prisma.fiscalDocument.updateMany({ where: { status: { in: ['SENT', 'PROCESSING', 'CONTINGENCY'] } }, data: { deletedAt: new Date() } }); // não entra no tick do próximo teste
    });

    async function notaEnviada() {
      n += 1;
      const payload = numerarNfe(montarNfe(inputNfce({ ambiente: 'homologacao' })), n, String(48151623 + n));
      const doc = await getFactory().getFiscalDocumentRepository().createSent(scope(), {
        kind: 'NFCE', saleId: `sale-${n}`, cTribNac: '', anchorEntryId: `entry-${n}`, ambiente: 'homologacao', partner: 'sefaz',
        serie: payload.infNFe.ide.serie, numero: BigInt(payload.infNFe.ide.nNF), dCompet: '2026-12-23', vServCents: 6000n, tpRetISSQN: 1,
        payloadJson: JSON.stringify(payload),
      });
      return { id: doc.id, numero: doc.numero, chave: payload.infNFe.Id.slice(3) };
    }

    it('consulta falhando: a 1ª falha marca a hora, aos 5 min contingencia uma vez, com número novo, órfã, auditoria e o relógio zerado', async () => {
      const nota = await notaEnviada();
      consultar.mockRejectedValue(new SefazTransporteError('sefaz_timeout', 'resposta'));
      expect(await poll(0)).toMatchObject({ failed: 1, updated: 0 });
      expect((await docDe(nota.id)).pollCommFailingSince).toEqual(new Date(t0));
      expect(await poll(2 * MIN)).toMatchObject({ failed: 1, updated: 0 });
      expect(await docDe(nota.id)).toMatchObject({ status: 'SENT', pollAttempts: 2, nextPollAt: new Date(t0 + 5 * MIN) });
      expect(await poll(5 * MIN - 1)).toMatchObject({ total: 0 }); // agendada para os 5 min
      expect(await orfasDe(nota.id)).toHaveLength(0);

      const auditoria = await prisma.auditEvent.count({ where: { eventType: 'dfe.contingency_entered' } });
      expect(await poll(5 * MIN)).toMatchObject({ failed: 0, updated: 1 });
      const depois = await docDe(nota.id);
      expect(depois).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2, pollCommFailingSince: null, pollAttempts: 0, nextPollAt: null });
      expect(depois.numero).not.toBe(nota.numero);
      const [, offline] = await tentativas(nota.id);
      expect(JSON.parse(offline.payloadJson).infNFe.ide).toMatchObject({ tpEmis: 9, nNF: Number(depois.numero) });
      expect(await orfasDe(nota.id)).toEqual([expect.objectContaining({ status: 'PENDING', chave: nota.chave })]);
      expect(await prisma.nfceContingencia.findFirst({ where: { userId: dono.id, ambiente: 'homologacao' } })).toMatchObject({ ativa: true, origem: 'AUTO' });
      expect(await prisma.auditEvent.count({ where: { eventType: 'dfe.contingency_entered' } })).toBe(auditoria + 1);
      expect(await poll(10 * MIN)).toMatchObject({ total: 0 });
    });

    it('fila: a nota agendada entra sem esperar a carência; a recém-criada sem agendamento espera', async () => {
      const agendada = await notaEnviada();
      const comum = await notaEnviada();
      await prisma.fiscalDocument.update({ where: { id: agendada.id }, data: { nextPollAt: new Date(t0) } });
      const fila = await getFactory().getFiscalDocumentRepository().listPending(new Date(t0 - 2 * MIN), { now: new Date(t0) });
      expect(fila.map((d) => d.id)).toContain(agendada.id);
      expect(fila.map((d) => d.id)).not.toContain(comum.id);
    });

    it('lacuna e1f3: job e tela veem a mesma 2ª resposta 217 ao mesmo tempo ⇒ uma contingência, um número, uma órfã, e nenhum dos dois erra', async () => {
      const nota = await notaEnviada();
      consultar.mockResolvedValue(naoConsta(nota.chave));
      await poll(-3 * MIN);
      expect(await docDe(nota.id)).toMatchObject({ status: 'PROCESSING', nextPollAt: new Date(t0 - MIN) });
      let chegaram = 0;
      let soltar: () => void;
      const juntas = new Promise<void>((r) => (soltar = r));
      consultar.mockImplementation(async () => {
        if (++chegaram === 2) soltar();
        await juntas;
        return naoConsta(nota.chave);
      });
      const [tick, tela] = await Promise.all([poll(0), lifecycle().consultarUm(scope(), nota.id)]);
      expect(tick).toMatchObject({ updated: 1, failed: 0, skipped: 0 });
      expect(tela.status).toBe('CONTINGENCY');
      expect(await docDe(nota.id)).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2 });
      expect(await tentativas(nota.id)).toHaveLength(2);
      expect(await orfasDe(nota.id)).toHaveLength(1);
    });

    // A corrida acima tem ordem livre. Aqui ela é forçada: a consulta lenta só recebe a resposta depois de a outra ter resolvido a nota.
    describe.each(['job', 'tela'] as const)('a consulta lenta é a do %s', (lenta) => {
      const consultarPor = { job: () => poll(0), tela: () => lifecycle().consultarUm(scope(), docId) };
      let docId: string;

      /** Põe a lenta para esperar a SEFAZ, roda `outra` até o fim e só então entrega `resposta` à lenta (`Error` ⇒ a consulta dela falha). */
      async function corrida(resposta: unknown, outra: () => Promise<unknown>) {
        let entregar!: () => void;
        const liberada = new Promise<void>((r) => (entregar = r));
        let chegou!: () => void;
        const esperando = new Promise<void>((r) => (chegou = r));
        consultar.mockImplementationOnce(async () => {
          chegou();
          await liberada;
          if (resposta instanceof Error) throw resposta;
          return resposta;
        });
        const perdedora = consultarPor[lenta]();
        await esperando;
        await outra();
        const antes = await docDe(docId);
        entregar();
        return { antes, resultado: await perdedora };
      }
      const naoErrou = (resultado: unknown, status: string) =>
        expect(resultado).toMatchObject(lenta === 'job' ? { updated: 1, failed: 0, skipped: 0 } : { status });

      it('2ª resposta 217 depois de a outra já ter contingenciado: nada a fazer, a nota fica como a outra deixou', async () => {
        const nota = await notaEnviada();
        docId = nota.id;
        consultar.mockResolvedValue(naoConsta(nota.chave));
        await poll(-3 * MIN);
        const { antes, resultado } = await corrida(naoConsta(nota.chave), consultarPor[lenta === 'job' ? 'tela' : 'job']);
        expect(antes).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2 });
        naoErrou(resultado, 'CONTINGENCY');
        expect(await docDe(docId)).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2, pollAttempts: 0, pollLastError: null, nextPollAt: null });
        expect(await tentativas(docId)).toHaveLength(2);
        expect(await orfasDe(docId)).toHaveLength(1);
      });

      it('1ª resposta 217 depois de a outra ter contingenciado pelos 5 min de falha: a contagem não recomeça', async () => {
        const nota = await notaEnviada();
        docId = nota.id;
        await prisma.fiscalDocument.update({ where: { id: docId }, data: { pollCommFailingSince: new Date(Date.now() - 6 * MIN) } });
        const { antes, resultado } = await corrida(naoConsta(nota.chave), async () => {
          consultar.mockRejectedValueOnce(new SefazTransporteError('sefaz_timeout', 'total'));
          await consultarPor[lenta === 'job' ? 'tela' : 'job']();
        });
        expect(antes).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2 });
        naoErrou(resultado, 'CONTINGENCY');
        expect(await docDe(docId)).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2, pollAttempts: 0, pollLastError: null, nextPollAt: null });
        expect(await orfasDe(docId)).toHaveLength(1);
      });

      // A nota de contingência já transmitida volta a `SENT`: só o status não distingue as duas tentativas.
      it.each([
        ['não consta', (chave: string) => naoConsta(chave)],
        ['cancelada na SEFAZ', (chave: string) => ({ status: 'CANCELLED_AT_FISCO', partnerRef: chave, errors: [] })],
      ])('resposta "%s" da 1ª tentativa com a 2ª já transmitida: não é gravada em cima dela', async (_nome, resposta) => {
        const nota = await notaEnviada();
        docId = nota.id;
        await prisma.fiscalDocument.update({ where: { id: docId }, data: { pollCommFailingSince: new Date(Date.now() - 6 * MIN) } });
        const { resultado } = await corrida(resposta(nota.chave), async () => {
          consultar.mockRejectedValueOnce(new SefazTransporteError('sefaz_timeout', 'total'));
          await consultarPor[lenta === 'job' ? 'tela' : 'job']();
          await prisma.fiscalDocument.update({ where: { id: docId }, data: { status: 'SENT' } });
        });
        naoErrou(resultado, 'SENT');
        expect(await docDe(docId)).toMatchObject({ status: 'SENT', currentAttemptNo: 2, cancelledAt: null, nextPollAt: null });
        expect((await tentativas(docId)).map((t) => t.resultJson)).toEqual([null, null]);
      });

      const aOutra = () => consultarPor[lenta === 'job' ? 'tela' : 'job']();
      const contingenciaPelosCincoMin = async () => {
        consultar.mockRejectedValueOnce(new SefazTransporteError('sefaz_timeout', 'total'));
        await aOutra();
      };
      const canceladaNaSefaz = async () => {
        consultar.mockResolvedValueOnce({ status: 'CANCELLED_AT_FISCO', partnerRef: null, errors: [] });
        await aOutra();
      };

      // A consulta que perde nem sempre recebe resposta: a falha dela também é da tentativa que já teve desfecho.
      describe.each([
        ['contingenciado', contingenciaPelosCincoMin, 'CONTINGENCY'],
        ['achado a nota cancelada', canceladaNaSefaz, 'CANCELLED'],
      ])('depois de a outra ter %s', (_nome, outra, status) => {
        it.each([
          ['falha de comunicação', new SefazTransporteError('sefaz_timeout', 'total')],
          ['transporte local fora do ar', new DfeTransporteIndisponivelError('dfe_assinador_fora', 'assinador fora')],
          ['consulta recusada pela SEFAZ', { status: 'PROCESSING', partnerRef: null, errors: [{ code: '526', message: 'Consulta a uma chave muito antiga' }] }],
        ])('%s: nada a fazer, a nota fica como a outra deixou', async (_falha, resposta) => {
          docId = (await notaEnviada()).id;
          await prisma.fiscalDocument.update({ where: { id: docId }, data: { pollCommFailingSince: new Date(Date.now() - 6 * MIN) } });
          const { antes, resultado } = await corrida(resposta, outra);
          expect(antes.status).toBe(status);
          naoErrou(resultado, status);
          expect(await docDe(docId)).toMatchObject({ status, pollAttempts: 0, pollLastError: null, nextPollAt: null, pollDeferredSince: null });
          expect(await orfasDe(docId)).toHaveLength(status === 'CONTINGENCY' ? 1 : 0);
        });

        it('defeito de código sobe mesmo assim, mas a falha não é gravada na nota já resolvida', async () => {
          docId = (await notaEnviada()).id;
          await prisma.fiscalDocument.update({ where: { id: docId }, data: { pollCommFailingSince: new Date(Date.now() - 6 * MIN) } });
          const perdida = corrida(new TypeError('x is not a function'), outra);
          if (lenta === 'job') expect((await perdida).resultado).toMatchObject({ failed: 1, updated: 0 });
          else await expect(perdida).rejects.toThrow('x is not a function');
          expect(await docDe(docId)).toMatchObject({ status, pollAttempts: 0, pollLastError: null, nextPollAt: null });
        });
      });

      it('duplicidade 539: as duas acham a tentativa anterior, uma grava e a outra encerra sem erro', async () => {
        const nota = await notaEnviada();
        docId = nota.id;
        const reenviada = numerarNfe(montarNfe(inputNfce({ ambiente: 'homologacao' })), n, String(28151623 + n));
        await prisma.fiscalDocumentAttempt.create({
          data: {
            documentId: docId, attemptNo: 2, ref: `${docId}:2`, payloadJson: JSON.stringify(reenviada), resultStatus: 'PROCESSING',
            resultJson: JSON.stringify({ errors: [{ code: '539', message: `Duplicidade de NF-e, com diferenca na Chave de Acesso [chNFe:${nota.chave}]` }] }),
          },
        });
        await prisma.fiscalDocument.update({ where: { id: docId }, data: { currentAttemptNo: 2 } });
        (mockPorta.current as { capabilities: { assinaturaRemota: boolean } }).capabilities.assinaturaRemota = true;
        const emissao = getFactory().getFiscalDocumentEmissionService();
        const dubles = [
          jest.spyOn(emissao, 'assinaturaDaUnidade').mockResolvedValue({ ok: false, motivo: 'SEM_CREDENCIAL' }),
          jest.spyOn(emissao, 'cscDaUnidade').mockResolvedValue(undefined),
        ];
        const { antes, resultado } = await corrida({ status: 'CANCELLED_AT_FISCO', partnerRef: nota.chave, errors: [] }, canceladaNaSefaz).finally(() => dubles.forEach((d) => d.mockRestore()));
        expect(antes.status).toBe('CANCELLED');
        naoErrou(resultado, 'CANCELLED');
        expect(await docDe(docId)).toMatchObject({ status: 'CANCELLED', pollAttempts: 0, pollLastError: null, nextPollAt: null });
      });
    });

    it('lacuna e1f3: aos 5 min job e tela falham juntos, em ordem livre ⇒ uma contingência, uma órfã, e nenhum dos dois erra', async () => {
      const nota = await notaEnviada();
      await prisma.fiscalDocument.update({ where: { id: nota.id }, data: { pollCommFailingSince: new Date(Date.now() - 6 * MIN) } });
      let chegaram = 0;
      let soltar!: () => void;
      const juntas = new Promise<void>((r) => (soltar = r));
      consultar.mockImplementation(async () => {
        if (++chegaram === 2) soltar();
        await juntas;
        throw new SefazTransporteError('sefaz_timeout', 'total');
      });
      const [tick, tela] = await Promise.all([poll(0), lifecycle().consultarUm(scope(), nota.id)]);
      expect(tick).toMatchObject({ updated: 1, failed: 0, skipped: 0 });
      expect(tela.status).toBe('CONTINGENCY');
      expect(await docDe(nota.id)).toMatchObject({ status: 'CONTINGENCY', currentAttemptNo: 2, pollAttempts: 0, pollLastError: null, nextPollAt: null });
      expect(await orfasDe(nota.id)).toHaveLength(1);
    });

    it('erro que não é da corrida sobe: a consulta conta como falha e a nota segue no polling', async () => {
      const nota = await notaEnviada();
      consultar.mockResolvedValue(naoConsta(nota.chave));
      const repo = getFactory().getFiscalDocumentRepository();
      const gravar = jest.spyOn(repo, 'transition').mockRejectedValueOnce(new Error('banco ocupado'));
      expect(await poll(0)).toMatchObject({ failed: 1, updated: 0 });
      gravar.mockRestore();
      expect(await docDe(nota.id)).toMatchObject({ status: 'SENT', pollAttempts: 1, pollLastError: 'banco ocupado' });
    });

    it('lacuna e1f3: a transação atrasada desfaz tentativa, número e órfã', async () => {
      const nota = await notaEnviada();
      const velho = (await getFactory().getFiscalDocumentRepository().findById(scope(), nota.id))!;
      const payload = JSON.parse(velho.attempts[0].payloadJson) as unknown;
      const entrar = () =>
        getFactory().getNfceContingenciaService().aoFalharComunicacao(scope(), velho, mockPorta.current as never, {
          kind: 'NFCE', ref: 'r', ambiente: 'homologacao', cnpjEmitente: '11444777000161', partnerAccountRef: null, payload,
        } as never);
      await entrar();
      const sequencia = await prisma.fiscalDocumentSequence.findMany();
      await expect(entrar()).rejects.toThrow();
      expect(await prisma.fiscalDocumentSequence.findMany()).toEqual(sequencia);
      expect(await tentativas(nota.id)).toHaveLength(2);
      expect(await orfasDe(nota.id)).toHaveLength(1);
    });

    it('lacuna f5fb (F-PD-4 a): a contingência falha sempre ⇒ conta tentativa, espaça e no teto o alerta é devido; a nota segue consultável, nunca REJECTED', async () => {
      const nota = await notaEnviada();
      consultar.mockResolvedValue(naoConsta(nota.chave));
      const handler = getFactory().getFiscalDocumentEmissionService().contingenciaHandler();
      lifecycle().setContingenciaHandler(async () => {
        throw new Error('PSC fora');
      });
      try {
        await poll(0);
        let agora = 2 * MIN;
        for (let i = 1; i < POLL_MAX_ATTEMPTS; i++) {
          expect(await poll(agora)).toMatchObject({ failed: 1, skipped: 0, updated: 0 });
          const d = await docDe(nota.id);
          expect(d).toMatchObject({ status: 'PROCESSING', pollAttempts: i, pollLastError: expect.stringContaining('PSC fora') });
          expect(d.nextPollAt!.getTime()).toBeGreaterThan(t0 + agora);
          agora = d.nextPollAt!.getTime() - t0;
        }
        expect(await poll(agora)).toMatchObject({ failed: 1, gaveUp: 1, gaveUpIds: [nota.id] });
        expect(await docDe(nota.id)).toMatchObject({ status: 'PROCESSING', currentAttemptNo: 1 });
        await expect(lifecycle().consultarUm(scope(), nota.id)).rejects.toMatchObject({ statusCode: 409, errorCode: 'DFE_CONTINGENCIA_FALHOU' });
      } finally {
        lifecycle().setContingenciaHandler(handler);
      }
      expect((await lifecycle().consultarUm(scope(), nota.id)).status).toBe('CONTINGENCY');
      expect(await orfasDe(nota.id)).toHaveLength(1);
    });
  });

  it('tenancy: outro usuário não lê nem liga a contingência desta unidade', async () => {
    expect((await request(app).get(`${BASE}/${unitId}`).set(authHeader(outro))).status).toBeGreaterThanOrEqual(403);
    expect((await request(app).put(`${BASE}/${unitId}`).set(authHeader(outro)).send({ ambiente: 'homologacao', ativa: true, xJust: XJUST })).status).toBeGreaterThanOrEqual(403);
    expect(await prisma.nfceContingencia.count({ where: { userId: outro.id } })).toBe(0);
  });
});
