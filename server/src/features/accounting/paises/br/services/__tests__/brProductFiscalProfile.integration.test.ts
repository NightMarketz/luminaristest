/**
 * EMISSAO-NATIVA EN-21 (F-NE-3 a) — código de atividade do Simples por produto, pela rota, em SQLite real: gravar, trocar,
 * limpar, dono alheio, exclusão pelo centro e DTO fechado.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit } from '@test/helpers';

const app = makeApp();
const B = '/api/accounting/product-fiscal-profiles';
type Dono = { id: string; username: string };

async function dono(nome: string, unidades: string[]): Promise<Dono> {
  const u = await prisma.user.create({ data: { name: nome, username: nome, email: `${nome}@test.local`, password: 'x', role: 'USER' } });
  for (const id of unidades) await seedUnit({ userId: u.id, id });
  return { id: u.id, username: u.username };
}
const perfil = (u: Dono, unitId: string, ref: string) =>
  request(app)
    .put(`${B}/${ref}`)
    .set(authHeader(u))
    .send({ unitId, ncm: '33051000', origem: 0, cfopPadrao: '5102', csosn: '102', uCom: 'UN', cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49' });
const gravar = (u: Dono, unitId: string, ref: string, over: Record<string, unknown> = {}) =>
  request(app).put(`${B}/${ref}/br`).set(authHeader(u)).send({ unitId, cAtivSN: '01', ...over });
const ler = (u: Dono, unitId: string, ref: string) => request(app).get(`${B}/${ref}/br`).query({ unitId }).set(authHeader(u));

beforeAll(() => pushTestSchema());
afterAll(() => prisma.$disconnect());

describe('BrProductFiscalProfile — rota /br (EN-21)', () => {
  it('sem código ⇒ null; grava, troca e limpa na mesma linha; as unidades do dono leem o mesmo; trilha só com códigos', async () => {
    const u = await dono('bpf-a', ['bpf-a-u1', 'bpf-a-u2']);
    expect((await perfil(u, 'bpf-a-u1', 'p1')).status).toBe(200);
    expect((await ler(u, 'bpf-a-u1', 'p1')).body.data).toEqual({ productRef: 'p1', cAtivSN: null, updatedAt: null });

    expect((await gravar(u, 'bpf-a-u1', 'p1')).body.data).toMatchObject({ productRef: 'p1', cAtivSN: '01' });
    expect((await gravar(u, 'bpf-a-u1', 'p1', { cAtivSN: '90' })).status).toBe(200);
    expect((await ler(u, 'bpf-a-u2', 'p1')).body.data.cAtivSN).toBe('90');
    expect((await gravar(u, 'bpf-a-u1', 'p1', { cAtivSN: null })).body.data.cAtivSN).toBeNull();

    const centro = await prisma.productFiscalProfile.findFirstOrThrow({ where: { userId: u.id } });
    expect(await prisma.brProductFiscalProfile.count({ where: { productFiscalProfileId: centro.id } })).toBe(1);
    const trilha = await prisma.auditEvent.findMany({ where: { eventType: 'br_product_fiscal_profile.updated', targetId: centro.id } });
    expect(trilha).toHaveLength(3);
  });

  it('atualizar o perfil do centro não apaga o código', async () => {
    const u = await dono('bpf-b', ['bpf-b-u1']);
    await perfil(u, 'bpf-b-u1', 'p1');
    await gravar(u, 'bpf-b-u1', 'p1', { cAtivSN: '02' });
    expect((await perfil(u, 'bpf-b-u1', 'p1')).status).toBe(200);
    expect((await ler(u, 'bpf-b-u1', 'p1')).body.data.cAtivSN).toBe('02');
  });

  it('produto sem perfil fiscal e dono alheio ⇒ 404, sem gravar', async () => {
    const a = await dono('bpf-c', ['bpf-c-u1']);
    const b = await dono('bpf-d', ['bpf-d-u1']);
    await perfil(a, 'bpf-c-u1', 'p1');
    await gravar(a, 'bpf-c-u1', 'p1');
    const antes = await prisma.brProductFiscalProfile.count();
    expect((await gravar(a, 'bpf-c-u1', 'sem-perfil')).status).toBe(404);
    expect((await gravar(b, 'bpf-d-u1', 'p1', { cAtivSN: '90' })).status).toBe(404);
    expect((await ler(b, 'bpf-d-u1', 'p1')).status).toBe(404);
    expect(await prisma.brProductFiscalProfile.count()).toBe(antes);
    expect((await ler(a, 'bpf-c-u1', 'p1')).body.data.cAtivSN).toBe('01');
  });

  it('excluir o perfil esconde o código; recriar começa sem código; expurgar o perfil leva o satélite junto', async () => {
    const u = await dono('bpf-e', ['bpf-e-u1']);
    await perfil(u, 'bpf-e-u1', 'p1');
    await gravar(u, 'bpf-e-u1', 'p1');
    const antigo = await prisma.productFiscalProfile.findFirstOrThrow({ where: { userId: u.id } });
    expect((await request(app).delete(`${B}/p1`).query({ unitId: 'bpf-e-u1' }).set(authHeader(u))).status).toBe(200);
    expect((await ler(u, 'bpf-e-u1', 'p1')).status).toBe(404);
    await perfil(u, 'bpf-e-u1', 'p1');
    expect((await ler(u, 'bpf-e-u1', 'p1')).body.data.cAtivSN).toBeNull();

    await prisma.productFiscalProfile.delete({ where: { id: antigo.id } });
    expect(await prisma.brProductFiscalProfile.count({ where: { productFiscalProfileId: antigo.id } })).toBe(0);
  });

  it('só os códigos da NT 2026.005; campo extra ou ausente ⇒ 400', async () => {
    const u = await dono('bpf-f', ['bpf-f-u1']);
    await perfil(u, 'bpf-f-u1', 'p1');
    for (const cod of ['01', '02', '03', '04', '90']) expect([cod, (await gravar(u, 'bpf-f-u1', 'p1', { cAtivSN: cod })).status]).toEqual([cod, 200]);
    for (const over of [{ cAtivSN: '05' }, { cAtivSN: '1' }, { cAtivSN: undefined }, { extra: 1 }]) {
      expect([JSON.stringify(over), (await gravar(u, 'bpf-f-u1', 'p1', over)).status]).toEqual([JSON.stringify(over), 400]);
    }
  });
});
