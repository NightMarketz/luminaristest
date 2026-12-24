/** Montagem comum dos testes da planilha de estoque inicial, EV-25 (não é suíte: não termina em `.test.ts`). */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { authHeader, makeApp } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE } from '@test/helpers/stockAdjustment';
import type { CadastroImportJobResponse, CadastroImportRowResponse } from '@/features/integration/dtos/CadastroImportDto';

export const app = makeApp();
export const DIA_ESTORNO = '2026-10-20';
export const CABECALHO = 'sku_ou_codigo*;quantidade*;custo_unitario*';

export async function abrirLoja(username: string) {
  const s = await abrirSalao(app, username);
  const auth = authHeader(s.user);
  const base = `/api/cadastro-imports/${s.unitId}`;
  const post = (url: string, corpo: object = {}) => request(app).post(`${base}${url}`).set(auth).send(corpo);
  const enviar = (linhas: string[] | Buffer, campos: Record<string, string> = {}) => {
    const buffer = Buffer.isBuffer(linhas) ? linhas : Buffer.from([CABECALHO, ...linhas].join('\r\n'), 'utf8');
    const { kind = 'IMPORT_STOCK', date = DIA_AJUSTE, ...resto } = campos;
    const pedido = request(app).post(base).set(auth).attach('file', buffer, Buffer.isBuffer(linhas) ? 'estoque.xlsx' : 'estoque.csv');
    return Object.entries({ kind, date, ...resto }).filter(([, v]) => v !== '').reduce((r, [k, v]) => r.field(k, v), pedido);
  };
  return {
    ...s,
    auth,
    enviar,
    /** Envia, confere o 201 e devolve o job. */
    previa: async (linhas: string[] | Buffer, campos: Record<string, string> = {}): Promise<CadastroImportJobResponse> => {
      const res = await enviar(linhas, campos);
      if (res.status !== 201) throw new Error(`envio recusado: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.data.job;
    },
    confirmar: (jobId: string) => post(`/jobs/${jobId}/commit`),
    desfazer: (jobId: string, reversalDate: string | null = DIA_ESTORNO) => post(`/jobs/${jobId}/undo`, reversalDate ? { reversalDate } : {}),
    ler: async (jobId: string): Promise<CadastroImportJobResponse> => (await request(app).get(`${base}/jobs/${jobId}`).set(auth)).body.data,
    lista: async (): Promise<CadastroImportJobResponse[]> => (await request(app).get(`${base}/jobs`).set(auth)).body.data.items,
    linhasDoJob: async (jobId: string): Promise<CadastroImportRowResponse[]> =>
      (await request(app).get(`${base}/jobs/${jobId}/rows`).query({ limit: 200 }).set(auth)).body.data.items,
    /** Produto de venda com `sku`; o plugin cria a linha de estoque com físico zero. */
    comSku: (sku: string, over: Record<string, unknown> = {}) => s.linha('products', { name: `Produto ${sku}`, usageType: 'Sale', sku, ...over }),
    ajustesDoJob: (jobId: string) => prisma.stockAdjustment.findMany({ where: { userId: s.user.id, clientKey: jobId }, include: { lines: true } }),
    jobNoBanco: (jobId: string) => prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id: jobId } }),
    /** Como se a última chamada tivesse caído há mais de 5 minutos. */
    parado: (jobId: string) => prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data: { updatedAt: new Date(Date.now() - 6 * 60_000) } }),
  };
}

export type Loja = Awaited<ReturnType<typeof abrirLoja>>;
