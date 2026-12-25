import type { CompanyFiscalProfile, Partner, SimplesHistoricoMensal } from 'generated/prisma';
import type { TetoPresumidoResultado } from '../../../../../models/presumidoTeto';
import type { EntradaElegibilidade } from '../../../models/regimeElegibilidade';
import type { AccountingScope } from '../../../../../../platform/public/accountingScope.types';
import { elegibilidadeRegimeAno } from '../../../domain/elegibilidadeRegimeAno';
import { ElegibilidadeEntradaMontador } from '../ElegibilidadeEntradaMontador';

const scope: AccountingScope = {
  ownerUserId: 'dono-1',
  actorUserId: 'ator-1',
  unitId: 'u1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

interface LinhaFake { dono: string; unidade: string; mes: string; receita: bigint; cota?: bigint }

type PerfilFake = Partial<CompanyFiscalProfile> & { dono: string; anoCalendario: number };

const TETO: TetoPresumidoResultado = { situacao: 'NAO_CONFERIDO', receitaUsadaCents: null, limiteCents: null, mesesConsiderados: null, fonte: null, avisos: [] };
const LINHAS: EntradaElegibilidade['linhas'] = [
  { id: 'l1', tabela: 'SIMPLES_LIMITE', chave: 'EPP', discriminador: null, valorInt: 480_000_000, valorTexto: null, valorJson: null, fonte: 'LC 123 art. 3º II', vigenteDesde: '2018-01-01', vigenteAte: null, status: 'PUBLISHED', supersedesId: null },
];

/** Repositórios falsos que filtram por dono, unidade e meses pedidos, como os reais. */
function cenario(subrazao: LinhaFake[], historico: LinhaFake[] = [], cadastro: { perfis?: PerfilFake[]; socios?: Partner[] } = {}) {
  const doEscopo = (linhas: LinhaFake[], s: AccountingScope, meses: readonly string[]) =>
    linhas.filter((l) => l.dono === s.ownerUserId && l.unidade === s.unitId && meses.includes(l.mes));
  const somaPorCompetencia = jest.fn(async (s: AccountingScope, meses: readonly string[]) =>
    new Map(doEscopo(subrazao, s, meses).map((l) => [l.mes, { receitaCents: l.receita, cotaCents: l.cota ?? 0n }])));
  const findHistorico = jest.fn(async (s: AccountingScope, meses: readonly string[]) =>
    doEscopo(historico, s, meses).map((l) => ({ competencia: l.mes, receitaBrutaCents: l.receita }) as SimplesHistoricoMensal));
  const unidades = (linhas: LinhaFake[]) => jest.fn(async (dono: string, meses: readonly string[]) =>
    [...new Set(linhas.filter((l) => l.dono === dono && meses.includes(l.mes)).map((l) => l.unidade))]);
  const unitIdsComLinhas = unidades(subrazao);
  const unitIdsComHistorico = unidades(historico);
  const findByYear = jest.fn(async (s: AccountingScope, ano: number) =>
    (cadastro.perfis?.find((p) => p.dono === s.ownerUserId && p.anoCalendario === ano) ?? null) as CompanyFiscalProfile | null);
  const list = jest.fn(async (s: AccountingScope) => (cadastro.socios ?? []).filter((p) => p.userId === s.ownerUserId));
  const avaliar = jest.fn(async () => TETO);
  const fotografia = jest.fn(async () => LINHAS);
  const montador = new ElegibilidadeEntradaMontador({ somaPorCompetencia, unitIdsComLinhas }, { findHistorico, unitIdsComHistorico }, { findByYear }, { list }, { avaliar }, { fotografia });
  return { montador, somaPorCompetencia, findHistorico, unitIdsComLinhas, unitIdsComHistorico, findByYear, list, avaliar, fotografia };
}

const linha = (unidade: string, mes: string, receita: bigint, cota?: bigint, dono = 'dono-1'): LinhaFake => ({ dono, unidade, mes, receita, cota });

describe('ElegibilidadeEntradaMontador.coletarReceitaPj', () => {
  it('soma as unidades da PJ em Y-1 e Y, sem a cota do profissional', async () => {
    const { montador } = cenario([linha('u1', '2025-12', 100_00n), linha('u2', '2025-12', 50_00n, 20_00n), linha('u2', '2026-03', 7_00n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u2'], 2026);
    expect(r.ano).toBe(2026);
    expect([...r.receitaMensalPj]).toEqual([['2025-12', 130_00n], ['2026-03', 7_00n]]);
  });

  it('na mesma unidade e mês o subrazão prevalece; o histórico de outra unidade continua na soma', async () => {
    const { montador } = cenario([linha('u1', '2026-01', 10_00n)], [linha('u1', '2026-01', 999_00n), linha('u2', '2026-01', 5_00n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u2'], 2026);
    expect(r.receitaMensalPj.get('2026-01')).toBe(15_00n);
  });

  it('mês sem dado fica fora do mapa; mês com linha que soma zero fica como zero', async () => {
    const { montador } = cenario([linha('u1', '2026-02', 0n)]);
    const r = await montador.coletarReceitaPj(scope, ['u1'], 2026);
    expect([...r.receitaMensalPj]).toEqual([['2026-02', 0n]]);
  });

  it('pede exatamente os 24 meses da janela e repassa a transação', async () => {
    const { montador, somaPorCompetencia, findHistorico } = cenario([linha('u1', '2024-12', 1n), linha('u1', '2025-01', 2n), linha('u1', '2026-12', 3n), linha('u1', '2027-01', 4n)]);
    const tx = {} as NonNullable<Parameters<typeof montador.coletarReceitaPj>[3]>;
    const r = await montador.coletarReceitaPj(scope, ['u1'], 2026, tx);
    expect([...r.receitaMensalPj]).toEqual([['2025-01', 2n], ['2026-12', 3n]]);
    expect(somaPorCompetencia.mock.calls[0][1]).toHaveLength(24);
    expect(somaPorCompetencia).toHaveBeenCalledWith(expect.anything(), expect.anything(), tx);
    expect(findHistorico).toHaveBeenCalledWith(expect.anything(), expect.anything(), tx);
  });

  it('não lê outro dono e não conta duas vezes unidade repetida', async () => {
    const { montador } = cenario([linha('u1', '2026-01', 10_00n), linha('u1', '2026-01', 900_00n, 0n, 'dono-2')]);
    const r = await montador.coletarReceitaPj(scope, ['u1', 'u1'], 2026);
    expect(r.receitaMensalPj.get('2026-01')).toBe(10_00n);
  });
});

const socio = (id: string, entradaEm: string, saidaEm: string | null = null, extra: Partial<Partner> = {}): Partner =>
  ({ id, userId: 'dono-1', nome: id, tipoPessoa: 'PF', residenteBrasil: true, participacaoBp: 5000, entradaEm, saidaEm, outrasParticipacoes: null, ...extra }) as Partner;

describe('ElegibilidadeEntradaMontador.montar', () => {
  it('acha sozinho as unidades da PJ, até a que só tem histórico, e não lê outro dono', async () => {
    const { montador } = cenario(
      [linha('u1', '2026-01', 10_00n), linha('u2', '2026-01', 20_00n), linha('u9', '2026-01', 900_00n, 0n, 'dono-2')],
      [linha('u3', '2026-01', 5_00n), linha('u8', '2026-01', 800_00n, 0n, 'dono-2')],
      { perfis: [{ dono: 'dono-2', anoCalendario: 2026, regime: 'REAL' }], socios: [socio('alheio', '2020-01-01', null, { userId: 'dono-2' })] },
    );
    const e = await montador.montar(scope, 2026, '2026-12');
    expect([...e.receitaMensalPj]).toEqual([['2026-01', 35_00n]]);
    expect(e.regimeAtual).toBeNull();
    expect(e.socios).toEqual([]);
  });

  it('leva perfil, teto e parâmetros legais como estão', async () => {
    const { montador, avaliar, fotografia } = cenario([], [], {
      perfis: [{ dono: 'dono-1', anoCalendario: 2026, regime: 'REAL', inicioAtividadeEm: '2026-04-17', declaraLocacaoImovelProprio: false, lucroRealObrigatorio: true }],
    });
    const e = await montador.montar(scope, 2026, '2026-09');
    expect(e).toMatchObject({ ano: 2026, competenciaCorte: '2026-09', regimeAtual: 'REAL', inicioAtividade: '2026-04', locacaoImovelProprio: false, lucroRealObrigatorioDeclarado: true });
    expect(e.tetoPresumido).toBe(TETO);
    expect(e.linhas).toBe(LINHAS);
    expect(avaliar).toHaveBeenCalledWith(scope, 2026);
    expect(fotografia).toHaveBeenCalledWith(['SIMPLES_LIMITE', 'TAX_ASSESSMENT']);
  });

  it('sem resposta no cadastro sai null, nunca false; as declarações F-MU-8 saem null', async () => {
    const semPerfil = await cenario([]).montador.montar(scope, 2026, '2026-12');
    const vazio = await cenario([], [], { perfis: [{ dono: 'dono-1', anoCalendario: 2026, regime: 'SIMPLES', inicioAtividadeEm: null, declaraLocacaoImovelProprio: null, lucroRealObrigatorio: null }] }).montador.montar(scope, 2026, '2026-12');
    for (const e of [semPerfil, vazio]) {
      expect(e).toMatchObject({ inicioAtividade: null, locacaoImovelProprio: null, lucroRealObrigatorioDeclarado: null, declaracaoVedacoes: null, declaracaoObrigacaoReal: null });
    }
  });

  it('início de atividade: o perfil do ano manda; na falta dele, o do ano anterior', async () => {
    const anterior: PerfilFake = { dono: 'dono-1', anoCalendario: 2025, regime: 'SIMPLES', inicioAtividadeEm: '2025-08-01' };
    const inicio = async (perfis: PerfilFake[]) => (await cenario([], [], { perfis }).montador.montar(scope, 2026, '2026-12')).inicioAtividade;
    expect(await inicio([anterior])).toBe('2025-08');
    expect(await inicio([anterior, { dono: 'dono-1', anoCalendario: 2026, regime: 'SIMPLES', inicioAtividadeEm: '2025-07-31' }])).toBe('2025-07');
  });

  it('sócio vigente = em vigor em algum dia do ano até o corte, com a saída inclusiva', async () => {
    const participacoes = [{ cnpj: '11222333000181', participacaoBp: 2000, empresaNoSimples: true, administrador: false }];
    const { montador } = cenario([], [], {
      socios: [
        socio('saiu-antes', '2020-01-01', '2025-12-31'),
        socio('saiu-no-1o-dia', '2020-01-01', '2026-01-01'),
        socio('entrou-no-corte', '2026-06-30', null, { outrasParticipacoes: participacoes }),
        socio('entrou-depois', '2026-07-01', null, { outrasParticipacoes: [] }),
        socio('entrou-no-ano-seguinte', '2027-01-01'),
      ],
    });
    const vigentes = async (corte: string) => (await montador.montar(scope, 2026, corte)).socios.filter((s) => s.vigente).map((s) => s.id);
    expect(await vigentes('2026-06')).toEqual(['saiu-no-1o-dia', 'entrou-no-corte']);
    expect(await vigentes('2027-03')).toEqual(['saiu-no-1o-dia', 'entrou-no-corte', 'entrou-depois']);
    // `null` (não informado) e `[]` (informado que não há) não se confundem.
    expect((await montador.montar(scope, 2026, '2026-06')).socios.map((s) => s.outrasParticipacoes)).toEqual([null, null, participacoes, [], null]);
  });

  it('repassa a transação às leituras que a recebem', async () => {
    const c = cenario([linha('u1', '2026-01', 1n)]);
    const tx = {} as NonNullable<Parameters<typeof c.montador.montar>[3]>;
    await c.montador.montar(scope, 2026, '2026-12', tx);
    for (const f of [c.unitIdsComLinhas, c.unitIdsComHistorico, c.somaPorCompetencia, c.findHistorico, c.findByYear]) {
      expect(f.mock.calls.every((args: unknown[]) => args[2] === tx)).toBe(true);
    }
    expect(c.list).toHaveBeenCalledWith(scope, tx);
  });

  it('a entrada serve à função pura: a receita só passa do limite com as duas unidades, e o não declarado fica UNVERIFIED', async () => {
    const umaSo = [linha('u1', '2025-05', 300_000_000n)];
    const simples = async (linhas: LinhaFake[]) => {
      const e = await cenario(linhas).montador.montar(scope, 2026, '2026-12');
      return elegibilidadeRegimeAno(e).regimes.find((r) => r.regime === 'SIMPLES')!;
    };
    expect((await simples(umaSo)).state).toBe('UNVERIFIED');
    const duas = await simples([...umaSo, linha('u2', '2025-05', 200_000_000n)]);
    expect(duas.state).toBe('BARRED');
    expect(duas.reasons.map((m) => m.code)).toContain('LIMITE_EPP_ANO_ANTERIOR');
  });
});
