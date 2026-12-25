import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { CalendarioFiscalPanel } from '../CalendarioFiscalPanel';
import pt from '../../../../../public/locales/pt/accounting.json';
import en from '../../../../../public/locales/en/accounting.json';
import { FAMILIA_DA_OBRIGACAO } from '../../../lib/paises/br/obrigacoes';
import { perfilAno } from '../../__tests__/simplesFixtures';
import { taxObligationsService } from '../../../../../lib/services/taxObligations.service';
import { companyFiscalProfileService, type CompanyFiscalProfileView } from '../../../../../lib/services/companyFiscalProfile.service';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';

vi.mock('../../../../../lib/services/taxObligations.service', () => ({ taxObligationsService: { list: vi.fn(), run: vi.fn() } }));
vi.mock('../../../../../lib/services/companyFiscalProfile.service', () => ({ companyFiscalProfileService: { get: vi.fn(), put: vi.fn(), copiarDe: vi.fn() } }));
vi.mock('../../../lib/useAccountingT', () => {
  const t = (_key: string, fallback: string, opts?: Record<string, string>) => fallback.replace(/\{\{(\w+)\}\}/g, (_m: string, n: string) => opts?.[n] ?? '');
  const tRef = { current: t };
  return { useAccountingT: () => ({ t, tRef }) };
});
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, f: string) => f }) }));

const list = vi.mocked(taxObligationsService.list);
const run = vi.mocked(taxObligationsService.run);
const get = vi.mocked(companyFiscalProfileService.get);
const put = vi.mocked(companyFiscalProfileService.put);
const ANO = new Date().getFullYear();
const resumo = { materialized: 0, previews: 0, awaiting: 0, confirmed: 0, completed: 0, files: 0, unchanged: 1, failures: 0 };
const units = [{ id: 'u1', label: 'Matriz' }, { id: 'u2', label: 'Filial' }];

/** Todo campo preenchido com valor fora do padrão: o que o corpo perder aparece na comparação inteira. */
const CHEIO: Partial<CompanyFiscalProfileView> = {
  grandePorte: true,
  inativa: true,
  condicoes: { aporteInvestidorAnjo: true, livroCaixaSemEscrituracao: false, distribuicaoAcimaBase: true },
  declarante: { nome: 'Empresa X' } as CompanyFiscalProfileView['declarante'], // atalho: a tela só repassa
  ecd: { indNire: '1', nire: '123', numOrd: '7', natLivr: 'Diário' },
  ecf: { indAliqCsll: '3', indRecReceita: '2' },
  contadorContactId: 'c1',
  representanteLegalSignerId: 's1',
  formaApuracaoIrpjCsll: 'TRIMESTRAL',
  lucroRealObrigatorio: false,
  inicioAtividadeEm: '2020-03-01',
  lc224AcrescimoSuspenso: true,
  lc224LiminarReferencia: 'proc 1',
  prestadoraExclusivaServicos: true,
  declaraNaoProfissaoRegulamentada: true,
  meiContribuinteIcms: true,
  meiContribuinteIss: false,
  meiTransportadorCargas: true,
  meiOcupacoes: ['barbeiro'],
  simplesRegimeApuracao: 'CAIXA',
  simplesExclusaoEfeitosEm: '2026-12-31',
  simplesCaixaPrazoCartaoDebitoDias: 2,
  simplesCaixaPrazoCartaoCreditoDias: 30,
  jcpBaseContas: { capitalSocial: ['a1'] } as unknown as CompanyFiscalProfileView['jcpBaseContas'],
  receitaTotalAnoAnteriorCents: '123456',
  reinfClassTrib: '99',
  sociedadeEmpresaria: true,
  alvaraSanitarioValidoAte: '2027-01-01',
  alvaraSourceDocumentId: 'd1',
  declaraLocacaoImovelProprio: true,
  declaraCessaoMaoDeObraMedica: false,
  ibsCbsOpcaoS1: 'DAS' as CompanyFiscalProfileView['ibsCbsOpcaoS1'],
  ibsCbsOpcaoS2: 'DAS' as CompanyFiscalProfileView['ibsCbsOpcaoS2'],
  complianceAutoConfirmFamilies: ['PIS_COFINS'],
  complianceAutoConfirmSince: { PIS_COFINS: '2026-03-09' },
  complianceCutoffBusinessDay: 7,
  assessmentUnitId: 'u2',
  complianceTrackingSince: `${ANO}-02`,
};
const perfil = (extra: Partial<CompanyFiscalProfileView> = {}) => perfilAno(ANO, { ...CHEIO, ...extra });
/** O corpo que devolve o perfil acima sem mudar nada. */
const corpo = (p: CompanyFiscalProfileView) => {
  const resto: Record<string, unknown> = { ...p };
  for (const soDaLeitura of ['ano', 'ecfRecibo', 'regimeTravadoEm', 'formaApuracaoTravadaEm', 'updatedAt', 'complianceAutoConfirmSince']) delete resto[soDaLeitura];
  return { ...resto, unitId: 'u1', receitaTotalAnoAnteriorCents: 123456 };
};

const ob = (obligation: string): TaxObligationViewInput => ({
  id: obligation, obligation, period: `${ANO}-01`, dueDate: `${ANO}-02-25`, dueRule: 'DIA_25_ANTECIPA', dueSource: 'Norma X art. 1º',
  state: 'EXPECTED', dueStatus: 'ON_TIME', businessDaysToDue: 20, prerequisites: [], preview: null, sourceType: null, sourceId: null,
  notice: null, marked: false, informedInput: null,
});
const tela = (unitId = 'u1') => <CalendarioFiscalPanel unitId={unitId} units={units} onIrPara={vi.fn()} />;
const secao = () => screen.findByRole('button', { name: 'Configurações do ano' });
async function abrir(unitId = 'u1') {
  const r = render(tela(unitId));
  fireEvent.click(await secao());
  return r;
}
const campo = <T extends HTMLElement = HTMLInputElement>(rotulo: string | RegExp) => screen.getByLabelText(rotulo) as T;
const mudar = (rotulo: string, value: string) => fireEvent.change(campo(rotulo), { target: { value } });
const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }));

beforeEach(() => {
  vi.resetAllMocks();
  list.mockResolvedValue([ob('DARF_IRPJ'), ob('CBS'), ob('ECD')]);
  get.mockResolvedValue(perfil());
  put.mockResolvedValue(perfil());
  run.mockResolvedValue(resumo);
});
afterEach(cleanup);

describe('Configurações do ano', () => {
  it('4.1/4.2: fechada até abrir; os campos vêm do perfil do ano escolhido', async () => {
    await abrir();
    expect(campo('Dia de corte').value).toBe('7');
    expect(campo('Unidade que faz a apuração').value).toBe('u2');
    expect(campo('Mês em que o acompanhamento começa').value).toBe(`${ANO}-02`);
    expect(campo('Encerramento da atividade').value).toBe('');
    expect(campo('Baixa do CNPJ').value).toBe('');
    expect(screen.getByText(/dia útil, contado depois do fim do período/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: String(ANO - 1) } });
    await waitFor(() => expect(get).toHaveBeenCalledWith(ANO - 1, 'u1', { silent: true }));
  });

  it('4.3: ligada mostra desde quando; ao ligar, avisa que vale dos próximos períodos; o efeito é dito', async () => {
    await abrir();
    expect(screen.getByText(/^A partir do dia de corte, e só quando não há pendência, o sistema confirma/)).toBeInTheDocument();
    expect(screen.queryByText(/No Simples o sistema só lança/)).not.toBeInTheDocument();
    expect(screen.getByText('Vale desde 09/03/2026.')).toBeInTheDocument();
    expect(screen.queryByText('Vale só dos próximos períodos em diante')).not.toBeInTheDocument();
    fireEvent.click(campo('IRPJ e CSLL'));
    expect(screen.getByText('Vale só dos próximos períodos em diante')).toBeInTheDocument();
  });

  it('4.3: no Simples a tela não promete confirmar, porque o sistema só estima', async () => {
    get.mockResolvedValue(perfil({ regime: 'SIMPLES', complianceAutoConfirmFamilies: ['SIMPLES'], complianceAutoConfirmSince: { SIMPLES: '2026-03-09' } }));
    await abrir();
    expect(screen.getByText(/só lança uma provisão estimada.*continua com você/)).toBeInTheDocument();
  });

  it('4.4: oferece as famílias do calendário do ano mais as ligadas, sem deduzir pelo regime', async () => {
    await abrir();
    expect(screen.getAllByRole('checkbox').map((c) => c.closest('label')?.textContent)).toEqual(['IRPJ e CSLL', 'IBS e CBS', 'PIS e Cofins']);
    for (const lang of [pt, en]) for (const f of Object.values(FAMILIA_DA_OBRIGACAO)) expect(lang.taxObligations.family).toHaveProperty(f);
    expect(Object.keys(pt.taxObligations.config).sort()).toEqual(Object.keys(en.taxObligations.config).sort());
  });

  it.each(['PRESUMIDO', 'REAL'] as const)('4.5: %s não tem o campo da baixa', async (regime) => {
    get.mockResolvedValue(perfil({ regime }));
    await abrir();
    expect(screen.queryByLabelText('Baixa do CNPJ')).not.toBeInTheDocument();
  });

  it.each([['sem encerramento', ''], ['com encerramento depois dela', `${ANO}-06-30`]])('4.5: baixa %s é recusada no campo, sem chamada', async (_c, encerramento) => {
    get.mockResolvedValue(perfil({ regime: 'MEI' }));
    await abrir();
    mudar('Encerramento da atividade', encerramento);
    mudar('Baixa do CNPJ', `${ANO}-05-31`);
    salvar();
    expect(screen.getByRole('alert').textContent).toMatch(/informe o encerramento da atividade, igual à baixa ou anterior/);
    expect(put).not.toHaveBeenCalled();
    expect(screen.queryByText(/saem do calendário/)).not.toBeInTheDocument();
  });

  it('4.6: informar o encerramento pede confirmação; só grava depois dela', async () => {
    await abrir();
    mudar('Encerramento da atividade', `${ANO}-05-31`);
    mudar('Baixa do CNPJ', `${ANO}-05-31`);
    salvar();
    expect(screen.getByText('As obrigações de depois dele saem do calendário.')).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); });
    expect(put).toHaveBeenCalledExactlyOnceWith(ANO, expect.objectContaining({ encerramentoAtividadeEm: `${ANO}-05-31`, baixaCnpjEm: `${ANO}-05-31` }));
  });

  it('4.7: mudar só o dia de corte devolve todo o resto do perfil como foi lido, e atualiza o calendário', async () => {
    await abrir();
    mudar('Dia de corte', '10');
    await act(async () => salvar());
    expect(put.mock.calls).toEqual([[ANO, { ...corpo(perfil()), complianceCutoffBusinessDay: 10 }]]);
    expect(put.mock.calls[0][1]).toStrictEqual({ ...corpo(perfil()), complianceCutoffBusinessDay: 10 });
    expect(run).toHaveBeenCalledExactlyOnceWith({ unitId: 'u1' });
    expect(screen.getByRole('status').textContent).toMatch(/^Configurações salvas\./);
    expect(screen.queryByText(/saem do calendário/)).not.toBeInTheDocument();
  });

  it('4.8: sem perfil no ano, fica fechada e aponta para a cópia', async () => {
    get.mockImplementation(async (ano) => (ano === ANO ? null : perfilAno(ano)));
    render(tela());
    expect(await secao()).toBeDisabled();
    expect(screen.getByText(new RegExp(`Copie o perfil de ${ANO - 1}`))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Copiar o perfil de ${ANO - 1}` })).toBeInTheDocument();
    expect(screen.queryByLabelText('Dia de corte')).not.toBeInTheDocument();
  });

  it.each([[409, /já está sendo atualizado/], [500, /falhou/]])('gravou e o "Atualizar agora" deu %i: diz que salvou e que não atualizou', async (status, motivo) => {
    run.mockRejectedValue({ status, error: 'falhou' });
    await abrir();
    await act(async () => salvar());
    const texto = screen.getByRole('alert').textContent;
    expect(texto).toMatch(/^As configurações foram salvas, mas o calendário não foi atualizado\./);
    expect(texto).toMatch(motivo);
    expect(texto).not.toMatch(/Não foi possível salvar/);
  });

  it('400 aparece na seção e o digitado fica; 403 deixa só a leitura', async () => {
    put.mockRejectedValueOnce({ status: 400, error: 'Unidade apagada.' }).mockRejectedValue({ status: 403, error: 'Sem permissão.' });
    await abrir();
    mudar('Dia de corte', '12');
    await act(async () => salvar());
    expect(screen.getByRole('alert')).toHaveTextContent('Unidade apagada.');
    expect(campo('Dia de corte').value).toBe('12');
    expect(run).not.toHaveBeenCalled();
    await act(async () => salvar());
    expect(campo('Dia de corte')).toBeDisabled();
    expect(campo('Dia de corte').value).toBe('12');
    expect(screen.queryByRole('button', { name: 'Salvar configurações' })).not.toBeInTheDocument();
  });

  it('clique duplo grava uma vez', async () => {
    put.mockReturnValue(new Promise(() => {}));
    await abrir();
    const form = screen.getByRole('button', { name: 'Salvar configurações' }).closest('form') as HTMLFormElement;
    await act(async () => { fireEvent.submit(form); fireEvent.submit(form); });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it.each(['unidade', 'ano'])('resposta da gravação depois de trocar de %s não muda a tela nova', async (troca) => {
    let recusar: (e: unknown) => void = () => {};
    put.mockReturnValue(new Promise((_ok, erro) => { recusar = erro; }));
    const { rerender } = await abrir();
    await act(async () => salvar());
    if (troca === 'unidade') rerender(tela('u2'));
    else fireEvent.change(screen.getByRole('spinbutton'), { target: { value: String(ANO - 1) } });
    fireEvent.click(await secao());
    await act(async () => recusar({ status: 400, error: 'Recusa do recorte antigo.' }));
    expect(screen.queryByText('Recusa do recorte antigo.')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
