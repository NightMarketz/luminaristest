/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-10, critério 31 (lacuna L-20261223-143857-d560): o lançamento do ajuste de estoque não se estorna
 * pela rota comum. Estornar só o razão deixaria o estoque valorado e o físico de pé, sem conta que os sustente.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { authHeader, makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';

const app = makeApp();
let salao: Salao;

beforeAll(async () => {
  pushTestSchema();
  salao = await abrirSalao(app, 'est-porta');
}, 120_000);

afterAll(() => prisma.$disconnect());

it('critério 31: POST /accounting/reverse no lançamento da carga → 409 SUBLEDGER_OWNED_ENTRY; razão, subrazão e ajuste não mudam', async () => {
  const produto = await salao.produto('Condicionador');
  const ajuste = await salao.ajustar(salao.corpo('OPENING', [[produto, 10, 1_200]]));
  expect(ajuste).toMatchObject({ status: 'APPLIED', entryId: expect.any(String) });

  const res = await request(app)
    .post('/api/accounting/reverse')
    .set(authHeader(salao.user))
    .send({ unitId: salao.unitId, lancamentoId: ajuste.entryId, reversalPostingDate: DIA_AJUSTE, reason: 'engano', automaticWriter: true });

  expect(res.status).toBe(409);
  expect(res.body.code).toBe('SUBLEDGER_OWNED_ENTRY');
  expect(await salao.lancamentos('reversal', ajuste.entryId!)).toEqual([]);
  expect(await salao.saldo('1.1.3.01')).toBe(12_000);
  expect(await salao.valorado(produto)).toEqual({ qty: 10, cents: 12_000, movimentos: 1 });
  expect((await prisma.stockAdjustment.findUniqueOrThrow({ where: { id: ajuste.id } })).status).toBe('APPLIED');
});
