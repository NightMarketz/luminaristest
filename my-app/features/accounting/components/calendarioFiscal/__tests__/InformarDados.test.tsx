import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { CalendarioFiscalPanel } from '../CalendarioFiscalPanel';
import { taxObligationsService } from '../../../../../lib/services/taxObligations.service';
import { companyFiscalProfileService, type CompanyFiscalProfileView } from '../../../../../lib/services/companyFiscalProfile.service';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';

vi.mock('../../../../../lib/services/taxObligations.service', () => ({
  taxObligationsService: { list: vi.fn(), run: vi.fn(), mark: vi.fn(), unmark: vi.fn(), reprocess: vi.fn(), setInput: vi.fn() },
}));
vi.mock('../../../../../lib/services/companyFiscalProfile.service', () => ({ companyFiscalProfileService: { get: vi.fn(), copiarDe: vi.fn() } }));
vi.mock('../../../lib/useAccountingT', () => {
  const t = (_key: string, fallback: string, opts?: Record<string, string>) => fallback.replace(/\{\{(\w+)\}\}/g, (_m: string, n: string) => opts?.[n] ?? '');
  const tRef = { current: t };
  return { useAccountingT: () => ({ t, tRef }) };
});

const list = vi.mocked(taxObligationsService.list);
const setInput = vi.mocked(taxObligationsService.setInput);
const reprocess = vi.mocked(taxObligationsService.reprocess);
const ANO = new Date().getFullYear();

const irpj = (over: Partial<TaxObligationViewInput> = {}): TaxObligationViewInput => ({
  id: 'a', obligation: 'DARF_IRPJ', period: `${ANO}-T01`, dueDate: `${ANO}-04-30`, dueRule: 'R', dueSource: 'Norma X art. 1º',
  state: 'AWAITING_HUMAN', dueStatus: 'ON_TIME', businessDaysToDue: 20, prerequisites: [], preview: null, sourceType: null, sourceId: null,
  notice: null, marked: false, informedInput: null, ...over,
});
const DUAS = {
  deducoes: [
    { tributo: 'IRPJ', tipo: 'IRRF', valorCents: '10000', documento: 'NF 1' },
    { tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: '5000', retentor: 'PJ_PRIVADA' },
  ],
};

async function abrirDetalhe(o: TaxObligationViewInput) {
  list.mockResolvedValue([o]);
  render(<CalendarioFiscalPanel unitId="u1" units={[]} onIrPara={vi.fn()} />);
  fireEvent.click(within(await screen.findByTestId('obrigacao-a')).getByRole('button'));
}
const abrirForm = () => fireEvent.click(screen.getByRole('button', { name: 'Informar dados' }));
const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar e recalcular' }));
const TITULO = `Informar dados do IRPJ e da CSLL · 1º trimestre de ${ANO}`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(companyFiscalProfileService.get).mockResolvedValue({ ano: ANO } as CompanyFiscalProfileView); // atalho: a aba só olha se há perfil
  setInput.mockResolvedValue(irpj());
  reprocess.mockResolvedValue(irpj());
});
afterEach(cleanup);

describe('Calendário fiscal — "Informar dados" do IRPJ e da CSLL (AGENDA-FISCAL 5.2 e 5.3)', () => {
  it('abre com o já informado; mudar uma dedução leva as outras junto, grava e recalcula', async () => {
    await abrirDetalhe(irpj({ informedInput: DUAS }));
    abrirForm();
    fireEvent.change(within(screen.getByTestId('deducao-0')).getByLabelText('Valor (R$)'), { target: { value: '250,00' } });
    salvar();
    await vi.waitFor(() => expect(screen.queryByText(TITULO)).toBeNull());
    expect(setInput).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1', input: { deducoes: [{ ...DUAS.deducoes[0], valorCents: '25000' }, DUAS.deducoes[1]] } });
    expect(reprocess).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1' });
    expect(setInput.mock.invocationCallOrder[0]).toBeLessThan(reprocess.mock.invocationCallOrder[0]);
  });

  it('valor inválido é recusado no campo, sem chamar o servidor', async () => {
    await abrirDetalhe(irpj({ informedInput: DUAS }));
    abrirForm();
    const valor = within(screen.getByTestId('deducao-0')).getByLabelText('Valor (R$)');
    fireEvent.change(valor, { target: { value: 'abc' } });
    salvar();
    expect(valor).toHaveAttribute('aria-invalid', 'true');
    expect(setInput).not.toHaveBeenCalled();
  });

  it('o servidor recusou a entrada: o formulário segue aberto com o que foi digitado, e nada é recalculado', async () => {
    setInput.mockRejectedValue({ status: 400, error: 'Dedução recusada.' });
    await abrirDetalhe(irpj({ informedInput: DUAS }));
    abrirForm();
    fireEvent.change(within(screen.getByTestId('deducao-0')).getByLabelText('Valor (R$)'), { target: { value: '250,00' } });
    salvar();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(screen.getByTestId('deducao-0')).getByLabelText('Valor (R$)')).toHaveValue('250,00');
    expect(reprocess).not.toHaveBeenCalled();
  });

  it('gravou e o recálculo falhou: a tela diz as duas coisas', async () => {
    reprocess.mockRejectedValue({ status: 500 });
    await abrirDetalhe(irpj({ informedInput: DUAS }));
    abrirForm();
    salvar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Os dados foram salvos, mas o recálculo falhou');
    expect(screen.queryByText(TITULO)).toBeNull();
  });

  it('5.4: com prévia, "Conferir e confirmar" leva o período e o já informado para a Apuração; sem prévia, não aparece', async () => {
    const irPara = vi.fn();
    const linha = (tributo: string) => ({ baseCents: '1000', dueCents: '150', payableCents: '150', tributo });
    const preview = { taxes: { IRPJ: linha('IRPJ'), CSLL: linha('CSLL') }, parametersSha256: null, notices: [], calculatedAt: `${ANO}-04-01T12:00:00.000Z` };
    list.mockResolvedValue([irpj({ preview: preview as unknown as TaxObligationViewInput['preview'], informedInput: DUAS })]);
    render(<CalendarioFiscalPanel unitId="u1" units={[]} onIrPara={irPara} />);
    fireEvent.click(within(await screen.findByTestId('obrigacao-a')).getByRole('button'));
    fireEvent.click(screen.getByRole('button', { name: 'Conferir e confirmar' }));
    expect(irPara).toHaveBeenCalledWith('apuracao', ANO, { periodo: 'T01', entrada: DUAS });
    expect(setInput).not.toHaveBeenCalled();
    cleanup();
    await abrirDetalhe(irpj());
    expect(screen.queryByRole('button', { name: 'Conferir e confirmar' })).toBeNull();
  });

  it.each([
    ['imposto sem entrada', irpj({ obligation: 'CBS', period: `${ANO}-01` })],
    ['já confirmada', irpj({ state: 'CONFIRMED', sourceId: 'ta-1' })],
    ['com apuração própria, mesmo esperando a pessoa', irpj({ sourceId: 'ta-1' })],
    ['marcada como paga', irpj({ state: 'COMPLETED', marked: true, dueStatus: null })],
  ])('%s não oferece o formulário', async (_caso, o) => {
    list.mockResolvedValue([o]);
    render(<CalendarioFiscalPanel unitId="u1" units={[]} onIrPara={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText('Mostrar'), { target: { value: 'all' } });
    fireEvent.click(within(await screen.findByTestId('obrigacao-a')).getByRole('button'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Informar dados' })).toBeNull();
  });
});
