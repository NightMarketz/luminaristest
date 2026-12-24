/**
 * Montador único, item 8 — a entrada da elegibilidade lida do banco: todas as unidades do dono entram na soma, inclusive a que
 * só tem histórico, e nada de outro dono entra (receita, histórico, perfil, sócio).
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { CompanyFiscalProfileRepository } from '@/features/accounting/repositories/CompanyFiscalProfileRepository';
import { PartnerRepository } from '@/features/accounting/repositories/PartnerRepository';
import { ReceitaFiscalRepository } from '@/features/accounting/repositories/ReceitaFiscalRepository';
import { SimplesEntradasRepository } from '@/features/accounting/repositories/SimplesEntradasRepository';
import type { TetoPresumidoResultado } from '@/features/accounting/models/presumidoTeto';
import { ElegibilidadeEntradaMontador } from '../ElegibilidadeEntradaMontador';

// O teto e os parâmetros legais têm suíte própria; aqui só importam as leituras novas.
const receitaRepo = new ReceitaFiscalRepository();
const entradasRepo = new SimplesEntradasRepository();
const montador = new ElegibilidadeEntradaMontador(
  receitaRepo,
  entradasRepo,
  new CompanyFiscalProfileRepository(),
  new PartnerRepository(),
  { avaliar: async () => ({}) as TetoPresumidoResultado },
  { fotografia: async () => [] },
);

let a: AccountingScope;
let b: AccountingScope;
let seq = 0;

const dono = async (username: string): Promise<AccountingScope> => {
  const u = await prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
  return resolveAccountingScopeInternal({ userId: u.id }, 'matriz');
};
const receita = (s: AccountingScope, unitId: string, competencia: string, receitaCents: bigint, cotaProfissionalCents = 0n) => {
  seq += 1;
  return prisma.receitaFiscalLinha.create({
    data: { userId: s.ownerUserId, unitId, competencia, dia: `${competencia}-10`, saleId: `s-${seq}`, itemRef: 'i', natureza: 'SERVICO', receitaCents, cotaProfissionalCents, excluir: [], tipo: 'VENDA', tomadorTipo: 'NAO_IDENTIFICADO' },
  });
};
const historico = (s: AccountingScope, unitId: string, competencia: string, receitaBrutaCents: bigint) =>
  prisma.simplesHistoricoMensal.create({ data: { userId: s.ownerUserId, unitId, competencia, receitaBrutaCents, createdById: s.ownerUserId, updatedById: s.ownerUserId } });
const socio = (s: AccountingScope, nome: string, deletedAt: Date | null = null) =>
  prisma.partner.create({ data: { userId: s.ownerUserId, nome, taxId: '52998224725', tipoPessoa: 'PF', residenteBrasil: true, participacaoBp: 10_000, entradaEm: '2020-01-01', deletedAt } });

beforeAll(() => pushTestSchema());
beforeAll(async () => {
  [a, b] = [await dono('elegib-a'), await dono('elegib-b')];
  await receita(a, 'matriz', '2026-01', 1_000n, 300n);
  await receita(a, 'filial', '2026-01', 20_000n);
  await receita(a, 'filial', '2024-12', 5n); // fora da janela
  await historico(a, 'matriz', '2026-01', 999_999n); // perde para o subrazão da mesma unidade e mês
  await historico(a, 'so-historico', '2025-06', 400_000n);
  // O outro dono usa os mesmos ids de unidade: só o dono os separa.
  await receita(b, 'matriz', '2026-01', 7_000_000n);
  await historico(b, 'so-historico', '2025-06', 8_000_000n);
  await historico(b, 'outra', '2025-07', 9_000_000n);
  await prisma.companyFiscalProfile.create({ data: { userId: a.ownerUserId, anoCalendario: 2026, regime: 'SIMPLES', inicioAtividadeEm: '2025-03-10' } });
  await prisma.companyFiscalProfile.create({ data: { userId: b.ownerUserId, anoCalendario: 2026, regime: 'REAL', lucroRealObrigatorio: true } });
  await socio(a, 'Sócio A');
  await socio(a, 'Sócio A removido', new Date());
  await socio(b, 'Sócio B');
});
afterAll(() => prisma.$disconnect());

it('soma as unidades do dono, com a que só tem histórico, e não lê o outro dono', async () => {
  const e = await montador.montar(a, 2026, '2026-12');
  expect([...e.receitaMensalPj]).toEqual([['2025-06', 400_000n], ['2026-01', 20_700n]]);
  expect(e).toMatchObject({ regimeAtual: 'SIMPLES', inicioAtividade: '2025-03', lucroRealObrigatorioDeclarado: null, locacaoImovelProprio: null });
  expect(e.socios.map((s) => s.nome)).toEqual(['Sócio A']);
});

it('as unidades listadas são só as do dono e só as das competências pedidas', async () => {
  await receita(b, 'so-do-b', '2026-01', 1n);
  expect(await receitaRepo.unitIdsComLinhas(a.ownerUserId, ['2026-01'])).toEqual(['filial', 'matriz']);
  expect(await receitaRepo.unitIdsComLinhas(a.ownerUserId, ['2024-12'])).toEqual(['filial']);
  expect(await entradasRepo.unitIdsComHistorico(a.ownerUserId, ['2025-06', '2025-07'])).toEqual(['so-historico']);
  expect(await entradasRepo.unitIdsComHistorico(a.ownerUserId, ['2026-01'])).toEqual(['matriz']);
});

it('a entrada do outro dono é só a dele', async () => {
  const e = await montador.montar(b, 2026, '2026-12');
  expect([...e.receitaMensalPj]).toEqual([['2025-06', 8_000_000n], ['2025-07', 9_000_000n], ['2026-01', 7_000_001n]]);
  expect(e).toMatchObject({ regimeAtual: 'REAL', lucroRealObrigatorioDeclarado: true });
  expect(e.socios.map((s) => s.nome)).toEqual(['Sócio B']);
});

it('dentro de uma transação lê o que ela gravou e o banco ainda não mostra', async () => {
  await expect(prisma.$transaction(async (tx) => {
    await tx.simplesHistoricoMensal.create({ data: { userId: a.ownerUserId, unitId: 'nova', competencia: '2026-02', receitaBrutaCents: 11n, createdById: a.ownerUserId, updatedById: a.ownerUserId } });
    const e = await montador.montar(a, 2026, '2026-12', tx);
    expect(e.receitaMensalPj.get('2026-02')).toBe(11n);
    throw new Error('desfaz');
  })).rejects.toThrow('desfaz');
  expect((await montador.montar(a, 2026, '2026-12')).receitaMensalPj.has('2026-02')).toBe(false);
});
