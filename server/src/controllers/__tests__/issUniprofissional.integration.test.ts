/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29; I-16; lacuna 3 do dono, 28/10) — ISS fixo da SUP pelo HTTP.
 *
 * Números (SP, 2026, subitem 4.01 ⇒ 2 %, 7 profissionais): trimestral = 5 × 144,81 + 2 × 362,90 = 1.449,85; ano = 5.799,40.
 * ISS das notas do ano (próprio, SP) = R$ 8.000,00 ⇒ economia = 8.000,00 − 5.799,40 = 2.200,60.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';
import { canonicalizeAuditPayload } from '@/features/accounting/audit/auditCanonical';
import { getFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/accounting/scope/AccountingScope';

const app = makeApp();
const SP = '3550308';
type Dono = { id: string; username: string; unitId: string };

let seq = 0;
async function novoDono(regime: string): Promise<Dono> {
  seq += 1;
  const u = await prisma.user.create({ data: { name: `ef5b-${seq}`, username: `ef5b-${seq}`, email: `ef5b-${seq}@test.local`, password: 'x', role: 'USER' } });
  await prisma.companyFiscalProfile.create({ data: { userId: u.id, anoCalendario: 2026, regime, createdById: u.id, updatedById: u.id } });
  const unitId = `unit-ef5b-${seq}`;
  await seedUnit({ userId: u.id, id: unitId });
  await prisma.fiscalProfile.create({ data: { userId: u.id, unitId, regimeTributario: regime, icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO', codMun: SP } });
  return { ...u, unitId };
}
const documento = async (dono: Dono) => (await prisma.sourceDocument.create({ data: { userId: dono.id, unitId: dono.unitId, sourceType: 'SUP_INSCRICAO', description: 'inscrição SUP' } })).id;
const enquadrar = (dono: Dono, body: Record<string, unknown>) =>
  request(app).post('/api/accounting/iss-uniprofissional/enquadramentos').set(authHeader(dono)).send({ unitId: dono.unitId, codMun: SP, subitem: '04.01', profissionaisHabilitados: 7, documentoTipo: 'INSCRICAO_MUNICIPAL', vigenteDesde: '2026-01-01', ...body });

describe('EFICIENCIA-FISCAL PR-5 — SUP (itens 28 e 29)', () => {
  beforeAll(() => pushTestSchema(), 120000);
  afterAll(() => prisma.$disconnect());

  it('item 29: só com documento da unidade (404), sem sobreposição no município (409), subitem do caput (400); auditado sem texto livre', async () => {
    const dono = await novoDono('PRESUMIDO');
    expect((await enquadrar(dono, { sourceDocumentId: 'nao-existe' })).status).toBe(404);
    expect((await enquadrar(dono, { sourceDocumentId: await documento(dono), subitem: '06.01' })).status).toBe(400);
    const doc = await documento(dono);
    const ok = await enquadrar(dono, { sourceDocumentId: doc });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ codMun: SP, subitem: '04.01', profissionaisHabilitados: 7, sourceDocumentId: doc });
    expect((await enquadrar(dono, { sourceDocumentId: doc, vigenteDesde: '2026-06-01' })).status).toBe(409);
    const ev = await prisma.auditEvent.findMany({ where: { scopeUserId: dono.id, eventType: 'iss_uniprofissional_enquadramento.created' } });
    expect(ev).toHaveLength(1);
    expect(() => canonicalizeAuditPayload('iss_uniprofissional_enquadramento.created', JSON.parse(ev[0].payload))).not.toThrow();
    const del = await request(app).delete(`/api/accounting/iss-uniprofissional/enquadramentos/${ok.body.data.id}?unitId=${dono.unitId}`).set(authHeader(dono));
    expect(del.status).toBe(204);
    expect((await request(app).get(`/api/accounting/iss-uniprofissional/enquadramentos?unitId=${dono.unitId}`).set(authHeader(dono))).body.data).toEqual([]);
  });

  it('I-16: regime SIMPLES ⇒ 400 SUP_VEDADO_NO_SIMPLES no cadastro e na simulação', async () => {
    const dono = await novoDono('SIMPLES');
    const r = await enquadrar(dono, { sourceDocumentId: await documento(dono) });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('SUP_VEDADO_NO_SIMPLES');
    const s = await request(app).get(`/api/accounting/simulacoes/iss-uniprofissional?unitId=${dono.unitId}&ano=2026&profissionais=3&subitem=04.01`).set(authHeader(dono));
    expect(s.status).toBe(400);
    expect(JSON.stringify(s.body)).toContain('SUP_VEDADO_NO_SIMPLES');
  });

  it('item 28: simulação = ISS das notas do ano × ISS fixo (4 trimestres) pelo enquadramento; checklist e sha256', async () => {
    const dono = await novoDono('PRESUMIDO');
    await enquadrar(dono, { sourceDocumentId: await documento(dono) });
    const svc = getFactory().getIssUniprofissionalService() as unknown as { issDocuments: { findForIssReport: (...a: unknown[]) => Promise<unknown[]> } };
    const docs = [
      { dCompet: '2026-02-10', cTribNac: '040101', cLocEmi: SP, cLocPrestacao: SP, tpRetISSQN: 1, vIssCents: 5_000_00n },
      { dCompet: '2026-05-10', cTribNac: '040101', cLocEmi: SP, cLocPrestacao: SP, tpRetISSQN: 1, vIssCents: 3_000_00n },
      { dCompet: '2026-05-10', cTribNac: '040101', cLocEmi: SP, cLocPrestacao: SP, tpRetISSQN: 2, vIssCents: 9_999_00n }, // retido: fora
    ];
    const spy = jest.spyOn(svc.issDocuments, 'findForIssReport').mockResolvedValue(docs);
    const r = await request(app).get(`/api/accounting/simulacoes/iss-uniprofissional?unitId=${dono.unitId}&ano=2026`).set(authHeader(dono));
    spy.mockRestore();
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ codMun: SP, regime: 'PRESUMIDO', profissionais: 7, issFaturamentoCents: '800000', issFixoCents: '579940', economiaCents: '220060' });
    expect(r.body.data.checklist).toHaveLength(5);
    expect(r.body.data.parametrosSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('item 29: ISS fixo por competência — 0 nos meses 1–2 do trimestre e o trimestral no 3º, dentro da vigência', async () => {
    const dono = await novoDono('PRESUMIDO');
    await enquadrar(dono, { sourceDocumentId: await documento(dono), vigenteDesde: '2026-04-01' });
    const scope = { ownerUserId: dono.id, actorUserId: dono.id, unitId: dono.unitId, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL' } as AccountingScope;
    const f = await getFactory().getIssUniprofissionalService().issFixoPorCompetencia(scope, ['2026-03', '2026-04', '2026-05', '2026-06']);
    expect(f.map((x) => [x.competencia, x.vIssCents])).toEqual([['2026-04', 0n], ['2026-05', 0n], ['2026-06', 144_985n]]);
  });
});
