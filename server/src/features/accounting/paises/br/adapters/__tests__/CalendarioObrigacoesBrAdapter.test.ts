/** BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 4 e 6) — o calendário brasileiro atrás da porta, com a semente legal de produção. */
import { FERIADOS_SEMENTE, legalParamsSeedRows, LEGAL_PARAMS_SEED_FILES, SIMPLES_SEED_FILES } from '@test/helpers/legalParams';
import { dueStatusOf } from '../../../../models/complianceCycle';
import { CalendarioObrigacoesBrAdapter } from '../CalendarioObrigacoesBrAdapter';

const MUNICIPIO = '9999999';
const LINHAS = [
  ...legalParamsSeedRows([...LEGAL_PARAMS_SEED_FILES, ...SIMPLES_SEED_FILES]),
  ...FERIADOS_SEMENTE,
  { ...FERIADOS_SEMENTE[0], id: 'local-teste', tabela: 'FERIADO_LOCAL', chave: '03-02', discriminador: MUNICIPIO, valorTexto: null, vigenteDesde: '2020-01-01', vigenteAte: null },
];
const perfil = (anoCalendario: number, regime: string) => ({
  anoCalendario, regime, inativa: false, formaApuracaoIrpjCsll: null, inicioAtividadeEm: null, encerramentoAtividadeEm: null, baixaCnpjEm: null, simplesExclusaoEfeitosEm: null,
  aporteInvestidorAnjo: false, livroCaixaSemEscrituracao: false, distribuicaoAcimaBase: false,
});
function montar(perfis: Array<ReturnType<typeof perfil>>, municipios: Array<string | null> = ['3550308']) {
  const findByYear = jest.fn(async (_scope: { ownerUserId: string }, ano: number) => perfis.find((p) => p.anoCalendario === ano) ?? null);
  const fotografia = jest.fn(async (tabelas: readonly string[]) => LINHAS.filter((l) => tabelas.includes(l.tabela)));
  const adapter = new CalendarioObrigacoesBrAdapter({ findByYear } as never, { findManyByOwner: async () => municipios.map((codMun) => ({ codMun })) } as never, { fotografia } as never);
  return { adapter, findByYear };
}

it('sem perfil no ano ⇒ null, e não uma lista vazia', async () => {
  await expect(montar([]).adapter.expectedOccurrences('pj', 2026)).resolves.toBeNull();
});

it('sem o perfil do ano, mas com o do anterior ⇒ os prazos do regime anterior, cada um pedindo o cadastro (L-20261223-134958-f74a)', async () => {
  const projetadas = await montar([perfil(2026, 'PRESUMIDO')]).adapter.expectedOccurrences('pj', 2027);
  const confirmadas = await montar([perfil(2026, 'PRESUMIDO'), perfil(2027, 'PRESUMIDO')]).adapter.expectedOccurrences('pj', 2027);
  const semPergunta = (ano: typeof projetadas) => ano?.occurrences.map(({ pendingQuestion: _pergunta, ...o }) => o);
  expect(projetadas?.occurrences.length).toBeGreaterThan(0);
  expect(semPergunta(projetadas)).toEqual(semPergunta(confirmadas));
  for (const o of projetadas?.occurrences ?? []) expect(o.pendingQuestion).toMatch(/^Prazo pelo regime de 2026\. Cadastre o perfil fiscal da empresa de 2027 para confirmá-lo\./);
});

it.each([
  ['parada e sem a baixa: o ano inteiro', null, 12],
  ['com a baixa em 10/02/2027: só até ela', '2027-02-10', 2],
])('MEI sem o perfil do ano, %s', async (_caso, baixaCnpjEm, meses) => {
  const os = await montar([{ ...perfil(2026, 'MEI'), encerramentoAtividadeEm: '2026-10-15', baixaCnpjEm } as never]).adapter.expectedOccurrences('pj', 2027);
  expect(os?.occurrences.filter((o) => o.obligation === 'DAS')).toHaveLength(meses);
});

it.each([
  ['com o CNPJ baixado', { encerramentoAtividadeEm: '2026-10-15', baixaCnpjEm: '2026-11-20' }],
  ['fora do Simples', { simplesExclusaoEfeitosEm: '2026-11-01' }],
])('empresa %s no ano anterior ⇒ o regime não continua: null', async (_caso, over) => {
  await expect(montar([{ ...perfil(2026, 'SIMPLES'), ...over } as never]).adapter.expectedOccurrences('pj', 2027)).resolves.toBeNull();
});

it('Presumido 2026: o calendário da lei, lido pela PJ', async () => {
  const { adapter, findByYear } = montar([perfil(2026, 'PRESUMIDO')]);
  const os = await adapter.expectedOccurrences('pj', 2026);
  expect(os?.failures).toEqual([]);
  expect(os?.occurrences).toEqual(expect.arrayContaining([expect.objectContaining({ obligation: 'PIS', period: '2026-11', dueDate: '2026-12-24' })]));
  expect(findByYear).toHaveBeenCalledWith({ ownerUserId: 'pj' }, 2026);
});

it('Simples 2027 vindo do Presumido lê o perfil do ano anterior (Res. CGSN 140 art. 144-D)', async () => {
  const anterior = montar([perfil(2026, 'PRESUMIDO'), perfil(2027, 'SIMPLES')]);
  await anterior.adapter.expectedOccurrences('pj', 2027);
  expect(anterior.findByYear).toHaveBeenCalledWith({ ownerUserId: 'pj' }, 2026);
});

it.each([
  ['2026-02', '2026-02-01', '2026-02-28'],
  ['2026-T03', '2026-07-01', '2026-09-30'],
  ['2026-A05', '2026-05-01', '2026-05-31'],
  ['2026-A12', '2026-12-01', '2026-12-31'],
  ['2026-A00', '2026-01-01', '2026-12-31'],
  ['2026', '2026-01-01', '2026-12-31'],
  ['2026-03-20', '2026-01-01', '2026-03-20'], // situação especial: marcável no dia seguinte ao evento
  ['2026-13', '2026-01-01', '2026-12-01'], // o 13º: marcável desde 02/12, antes do vencimento em 20/12
])('período %s: de %s a %s', (period, start, end) => {
  expect(montar([]).adapter.periodBounds(period)).toEqual({ start, end });
});

it.each([
  ['2026-11', 5, '2026-12-07'],
  ['2026-T04', 5, '2027-01-08'], // 01/01 é feriado
  ['2026-A00', 1, '2027-01-04'],
  ['2027-02', 2, '2027-03-03'], // 02/03 é feriado do município
  ['2026-11', 25, '2027-01-06'], // dezembro tem 22 dias úteis: segue por janeiro
])('dia de corte de %s, %dº dia útil depois do fim do período: %s', async (period, n, dia) => {
  expect((await montar([], [MUNICIPIO]).adapter.cutoffDays('pj', n))(period)).toBe(dia);
});

describe('dias úteis até o vencimento', () => {
  it('conta depois de hoje até o vencimento, sem fim de semana nem feriado; hoje ou vencido = 0', async () => {
    const ate = await montar([]).adapter.businessDayCounter('pj', '2026-12-23'); // quarta; 25/12 é feriado, 26 e 27 fim de semana
    expect([ate('2026-12-28'), ate('2026-12-24'), ate('2026-12-27'), ate('2026-12-23'), ate('2026-12-01')]).toEqual([2, 1, 1, 0, 0]);
  });

  it('data fixa em dia não útil não muda (31/03/2029, sábado, depois da Sexta-feira Santa); o aviso conta até o último dia útil antes dela', async () => {
    const { adapter } = montar([perfil(2028, 'SIMPLES')]);
    const anual = (await adapter.expectedOccurrences('pj', 2028))?.occurrences.find((o) => o.obligation === 'PGDAS_D_ANUAL');
    expect(anual).toMatchObject({ period: '2028', dueDate: '2029-03-31' });
    const ver = async (hoje: string) => {
      const dias = (await adapter.businessDayCounter('pj', hoje))(anual!.dueDate);
      return [dias, dueStatusOf('AWAITING_HUMAN', anual!.dueDate, hoje, dias)];
    };
    expect(await ver('2029-03-21')).toEqual([6, 'ON_TIME']); // 22, 23, 26, 27, 28 e 29
    expect(await ver('2029-03-22')).toEqual([5, 'DUE_SOON']);
    expect([await ver('2029-03-29'), await ver('2029-03-31'), await ver('2029-04-01')]).toEqual([[0, 'DUE_SOON'], [0, 'DUE_SOON'], [0, 'OVERDUE']]);
  });

  it('feriado municipal só vale com todas as unidades no mesmo município', async () => {
    const ate = async (municipios: Array<string | null>) => (await montar([], municipios).adapter.businessDayCounter('pj', '2027-03-01'))('2027-03-03');
    expect(await ate([MUNICIPIO, MUNICIPIO])).toBe(1); // o dia 2 é feriado lá
    expect(await ate([MUNICIPIO, '3304557'])).toBe(2);
    expect(await ate([])).toBe(2);
  });
});
