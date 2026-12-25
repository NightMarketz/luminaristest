import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react';
import { CalendarioFiscalPanel } from '../CalendarioFiscalPanel';
import pt from '../../../../../public/locales/pt/accounting.json';
import en from '../../../../../public/locales/en/accounting.json';
import { DESTINO_DA_PENDENCIA, OBRIGACOES_UI, formatarPeriodo } from '../../../lib/paises/br/obrigacoes';
import { TABS } from '../../../AccountingView';
import { taxObligationsService } from '../../../../../lib/services/taxObligations.service';
import { companyFiscalProfileService, type CompanyFiscalProfileView } from '../../../../../lib/services/companyFiscalProfile.service';
import type { TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';

vi.mock('../../../../../lib/services/taxObligations.service', () => ({ taxObligationsService: { list: vi.fn(), run: vi.fn(), mark: vi.fn(), unmark: vi.fn(), reprocess: vi.fn() } }));
vi.mock('../../../../../lib/services/companyFiscalProfile.service', () => ({ companyFiscalProfileService: { get: vi.fn(), copiarDe: vi.fn() } }));
vi.mock('../../../lib/useAccountingT', () => {
  const t = (_key: string, fallback: string, opts?: Record<string, string>) => fallback.replace(/\{\{(\w+)\}\}/g, (_m: string, n: string) => opts?.[n] ?? '');
  const tRef = { current: t };
  return { useAccountingT: () => ({ t, tRef }) };
});

const list = vi.mocked(taxObligationsService.list);
const run = vi.mocked(taxObligationsService.run);
const getPerfil = vi.mocked(companyFiscalProfileService.get);
const copiarDe = vi.mocked(companyFiscalProfileService.copiarDe);
const mark = vi.mocked(taxObligationsService.mark);
const unmark = vi.mocked(taxObligationsService.unmark);
const reprocess = vi.mocked(taxObligationsService.reprocess);
const ANO = new Date().getFullYear();
const perfil = { ano: ANO } as CompanyFiscalProfileView; // atalho: a aba só olha se há perfil
const resumo = { materialized: 3, previews: 0, awaiting: 0, confirmed: 0, completed: 0, files: 0, unchanged: 0, failures: 0 };

const ob = (id: string, over: Partial<TaxObligationViewInput> = {}): TaxObligationViewInput => ({
  id, obligation: 'PIS', period: `${ANO}-01`, dueDate: `${ANO}-02-25`, dueRule: 'DIA_25_ANTECIPA', dueSource: 'Norma X art. 1º',
  state: 'EXPECTED', dueStatus: 'ON_TIME', businessDaysToDue: 20, prerequisites: [], preview: null, sourceType: null, sourceId: null,
  notice: null, marked: false, informedInput: null, ...over,
});
const linha = (id: string) => screen.findByTestId(`obrigacao-${id}`);
const onIrPara = vi.fn();
const tela = (unitId = 'u1') => <CalendarioFiscalPanel unitId={unitId} onIrPara={onIrPara} />;
const atualizar = () => screen.getByRole('button', { name: 'Atualizar agora' });
const filtrar = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  list.mockResolvedValue([]);
  getPerfil.mockResolvedValue(perfil);
  run.mockResolvedValue(resumo);
  copiarDe.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('aba Calendário fiscal', () => {
  it('2.2/2.3: ordena por vencimento, filtra "A fazer" e conta vencidas e em breve sem depender do filtro', async () => {
    list.mockResolvedValue([
      ob('tarde', { dueDate: `${ANO}-09-25` }),
      ob('cedo', { dueStatus: 'OVERDUE', prerequisites: [{ code: 'PENDING_SALES', detail: 'd' }], preview: { taxes: { PIS: { baseCents: null, dueCents: '200', payableCents: '12345' } }, parametersSha256: 'x', notices: [], calculatedAt: `${ANO}-02-01T12:00:00.000Z` } }),
      ob('breve', { dueDate: `${ANO}-03-25`, dueStatus: 'DUE_SOON' }),
      ob('paga', { state: 'COMPLETED', marked: true, dueStatus: null }),
    ]);
    render(tela());
    await linha('cedo');
    expect(screen.getAllByTestId(/^obrigacao-/).map((r) => r.dataset.testid)).toEqual(['obrigacao-cedo', 'obrigacao-breve', 'obrigacao-tarde']);
    expect(screen.getByTestId('obrigacao-cedo').textContent).toMatch(/01\/.*25\/02.*Vencida.*R\$ 123,45.*1$/);
    expect(list).toHaveBeenCalledWith({ unitId: 'u1', year: ANO });
    filtrar('closed');
    expect(screen.getAllByTestId(/^obrigacao-/)).toHaveLength(1);
    expect(screen.getByText('Vencidas: 1')).toBeInTheDocument();
    expect(screen.getByText('Vencem em breve: 1')).toBeInTheDocument();
  });

  it('2.6: arquivo gerado e apuração confirmada não sugerem entrega; "Pago"/"Entregue" só com marcação ou registro próprio', async () => {
    list.mockResolvedValue([
      ob('arquivo', { obligation: 'ECD', state: 'FILE_GENERATED' }),
      ob('confirmada', { state: 'CONFIRMED' }),
      ob('marcada', { obligation: 'ECF', state: 'COMPLETED', marked: true }),
      ob('das', { obligation: 'DAS', state: 'COMPLETED' }),
      ob('paga', { obligation: 'PIS', state: 'COMPLETED', marked: true }),
      ob('reinf', { obligation: 'REINF', state: 'COMPLETED' }),
      ob('semRegistro', { obligation: 'ECF', state: 'COMPLETED' }),
    ]);
    render(tela());
    await linha('arquivo');
    for (const id of ['arquivo', 'confirmada']) expect(screen.getByTestId(`obrigacao-${id}`).textContent).not.toMatch(/Entregue|Enviado/);
    expect(screen.getByTestId('obrigacao-arquivo')).toHaveTextContent('Arquivo gerado, falta entregar');
    expect(screen.getByTestId('obrigacao-confirmada')).toHaveTextContent('Apuração confirmada');
    filtrar('closed');
    expect(screen.getByTestId('obrigacao-marcada')).toHaveTextContent('Entregue');
    expect(screen.getByTestId('obrigacao-paga')).toHaveTextContent('Pago');
    expect(screen.getByTestId('obrigacao-reinf')).toHaveTextContent('Entregue');
    // Registrar o DAS diz que a guia existe, não que foi paga.
    expect(screen.getByTestId('obrigacao-das')).toHaveTextContent('Guia registrada');
    expect(screen.getByTestId('obrigacao-das')).not.toHaveTextContent('Pago');
    expect(screen.getByTestId('obrigacao-semRegistro')).toHaveTextContent('Concluída');
  });

  it('2.3/não funcional: 120 obrigações, primeira página de 50 em até 300 ms, e a última tem 20', async () => {
    let responder: (v: TaxObligationViewInput[]) => void = () => {};
    list.mockReturnValue(new Promise((r) => { responder = r; }));
    render(tela());
    const inicio = performance.now();
    await act(async () => responder(Array.from({ length: 120 }, (_, i) => ob(`o${i}`))));
    expect(screen.getAllByTestId(/^obrigacao-/)).toHaveLength(50);
    expect(performance.now() - inicio).toBeLessThanOrEqual(300);
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByTitle(/next/i));
    expect(screen.getAllByTestId(/^obrigacao-/)).toHaveLength(20);
  });

  it('2.4/2.5: o detalhe mostra norma, pendências com atalho, prévia e aviso que trava; código novo só mostra o detail', async () => {
    list.mockResolvedValue([ob('a', {
      prerequisites: [{ code: 'PENDING_SALES', detail: '2 vendas' }, { code: 'CODIGO_NOVO', detail: 'detalhe novo' }, { code: 'REINF_SEM_CONTATO', detail: 'sem contato' }],
      preview: { taxes: { PIS: { baseCents: '100000', dueCents: '650', payableCents: '650' } }, parametersSha256: 'x', notices: [{ code: 'X', detail: 'retido', blocking: true }], calculatedAt: `${ANO}-02-01T01:30:00.000Z` },
    })]);
    render(tela());
    fireEvent.click(within(await linha('a')).getByRole('button'));
    const modal = screen.getByRole('dialog');
    for (const texto of [/Norma X art\. 1º/, '2 vendas', 'detalhe novo', 'sem contato', 'R$ 1.000,00', /Impede a confirmação automática/, `Calculado em 31/01/${ANO}, 22:30`]) {
      expect(within(modal).getByText(texto)).toBeInTheDocument();
    }
    expect(within(modal).queryByText('CODIGO_NOVO')).not.toBeInTheDocument();
    const atalhos = within(modal).getAllByRole('button', { name: /^Ir para/ });
    expect(atalhos).toHaveLength(1);
    fireEvent.click(atalhos[0]);
    expect(onIrPara).toHaveBeenCalledWith('pendencias', ANO);
  });

  it('2.7: "Atualizar agora" mostra andamento, chama run uma vez, recarrega e resume', async () => {
    let responder: (v: typeof resumo) => void = () => {};
    run.mockReturnValue(new Promise((r) => { responder = r; }));
    render(tela());
    await screen.findByText(/ainda não foi montado/);
    fireEvent.click(atualizar());
    expect(screen.getByRole('button', { name: 'Atualizando…' })).toBeDisabled();
    list.mockResolvedValue([ob('nova')]);
    await act(async () => responder({ ...resumo, failures: 2 }));
    expect(run).toHaveBeenCalledExactlyOnceWith({ unitId: 'u1' });
    expect(await linha('nova')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Novas: 3.*Falhas: 2/);
  });

  it.each([[409, /já está sendo atualizado/], [429, /Muitas atualizações seguidas/]])('2.7: %i tem texto próprio', async (status, texto) => {
    run.mockRejectedValue({ status, error: 'cru do servidor' });
    render(tela());
    await screen.findByText(/ainda não foi montado/);
    fireEvent.click(atualizar());
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
  });

  it('403 na ação: a leitura fica e os botões somem', async () => {
    list.mockResolvedValue([ob('a')]);
    run.mockRejectedValue({ status: 403 });
    render(tela());
    await linha('a');
    fireEvent.click(atualizar());
    expect(await screen.findByRole('alert')).toHaveTextContent('não alterá-lo');
    expect(screen.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument();
    expect(await linha('a')).toBeInTheDocument();
  });

  it('2.8: fora dos anos que o servidor monta, não promete que "Atualizar agora" resolve', async () => {
    render(tela());
    await screen.findByText(/ainda não foi montado/);
    const ano = screen.getByLabelText('Ano');
    fireEvent.change(ano, { target: { value: String(ANO + 1) } });
    expect(await screen.findByText(`O calendário de ${ANO + 1} é montado quando o ano começar.`)).toBeInTheDocument();
    fireEvent.change(ano, { target: { value: String(ANO - 2) } });
    expect(await screen.findByText(`O sistema não acompanhou as obrigações de ${ANO - 2}.`)).toBeInTheDocument();
    fireEvent.change(ano, { target: { value: String(ANO - 1) } });
    expect(await screen.findByText(/ainda não foi montado/)).toBeInTheDocument();
  });

  it('2.8: os três motivos de lista vazia', async () => {
    getPerfil.mockResolvedValue(null);
    render(tela());
    expect(await screen.findByText(/e ainda não há obrigações deste ano/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copiar o perfil/ })).not.toBeInTheDocument();
    cleanup();
    getPerfil.mockResolvedValue(perfil);
    render(tela());
    expect(await screen.findByText(/ainda não foi montado/)).toBeInTheDocument();
    expect(atualizar()).toBeInTheDocument();
    cleanup();
    list.mockResolvedValue([ob('a', { state: 'WAIVED' })]);
    render(tela());
    expect(await screen.findByText('Nenhuma obrigação neste filtro.')).toBeInTheDocument();
  });

  const semPerfilNoAno = () => getPerfil.mockImplementation(async (ano) => (ano === ANO ? null : perfil));
  async function copiar() {
    fireEvent.click(await screen.findByRole('button', { name: `Copiar o perfil de ${ANO - 1}` }));
    for (const item of [/Número de ordem do livro/, /Recibo e trava da ECF/, /Receita total do ano anterior/, /Mês de início/]) {
      expect(screen.getByText(item)).toBeInTheDocument();
    }
    expect(copiarDe).not.toHaveBeenCalled();
    getPerfil.mockResolvedValue(perfil);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
  }

  it('2.9/2.10: a faixa confirma, faz uma cópia e um run, e some (3 chamadas ao abrir)', async () => {
    semPerfilNoAno();
    render(tela());
    expect(await screen.findByText(/os prazos seguem o regime/)).toBeInTheDocument();
    expect(list.mock.calls.length + getPerfil.mock.calls.length).toBe(3);
    await copiar();
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(copiarDe).toHaveBeenCalledExactlyOnceWith(ANO, ANO - 1, { unitId: 'u1' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/os prazos seguem o regime/)).not.toBeInTheDocument();
  });

  it('2.10: 409 na cópia recarrega o perfil e não mostra erro', async () => {
    semPerfilNoAno();
    copiarDe.mockRejectedValue({ status: 409 });
    render(tela());
    await copiar();
    expect(await screen.findByText(/ainda não foi montado/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(run).not.toHaveBeenCalled();
  });

  it.each(['unidade', 'ano'])('resposta atrasada depois de trocar de %s não vai para a tela', async (troca) => {
    let atrasada: (v: TaxObligationViewInput[]) => void = () => {};
    list.mockReturnValueOnce(new Promise((r) => { atrasada = r; })).mockResolvedValue([ob('nova')]);
    const { rerender } = render(tela());
    if (troca === 'unidade') rerender(tela('u2'));
    else fireEvent.change(screen.getByRole('spinbutton'), { target: { value: String(ANO - 1) } });
    await linha('nova');
    await act(async () => atrasada([ob('velha')]));
    expect(screen.queryByTestId('obrigacao-velha')).not.toBeInTheDocument();
    expect(screen.getByTestId('obrigacao-nova')).toBeInTheDocument();
  });
});

describe('ações de uma obrigação (PR-3)', () => {
  const botao = (name: string) => within(screen.getByRole('dialog')).queryByRole('button', { name });
  const clicar = (name: string) => fireEvent.click(botao(name)!);
  async function abrir(over: Partial<TaxObligationViewInput> = {}) {
    list.mockResolvedValue([ob('a', over)]);
    const view = render(tela());
    if (over.state === 'COMPLETED' || over.state === 'WAIVED') { await screen.findByText('Nenhuma obrigação neste filtro.'); filtrar('closed'); }
    fireEvent.click(within(await linha('a')).getByRole('button'));
    return view;
  }
  const escrever = (rotulo: string, value: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
  const enviar = (name: string) => act(async () => { clicar(name); });

  it('3.1: o tributo é marcado como pago, sem recibo, e a lista recarrega', async () => {
    mark.mockResolvedValue(ob('a'));
    await abrir();
    expect(botao('Marcar como entregue')).toBeNull();
    list.mockResolvedValue([ob('a', { state: 'COMPLETED', marked: true, dueStatus: null })]);
    await enviar('Marcar como paga');
    expect(mark).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1', state: 'COMPLETED', kind: 'PAID' });
    expect(list).toHaveBeenCalledTimes(2);
    expect(botao('Desfazer')).not.toBeNull();
    for (const nome of ['Marcar como paga', 'Não é devida', 'Recalcular esta']) expect(botao(nome)).toBeNull();
  });

  it.each([['  ', {}], [' 123 ', { receipt: '123' }]])('3.1: a declaração é marcada como entregue; recibo "%s"', async (recibo, esperado) => {
    mark.mockResolvedValue(ob('a'));
    await abrir({ obligation: 'ECD' });
    expect(botao('Marcar como paga')).toBeNull();
    clicar('Marcar como entregue');
    escrever('Recibo (opcional)', recibo);
    await enviar('Salvar');
    expect(mark.mock.calls[0][1]).toStrictEqual({ unitId: 'u1', state: 'COMPLETED', kind: 'FILED', ...esperado });
  });

  it('3.2: "Não é devida" sem motivo é recusada no campo; com motivo, vai', async () => {
    mark.mockResolvedValue(ob('a'));
    await abrir();
    clicar('Não é devida');
    escrever('Motivo', '   ');
    await enviar('Salvar');
    expect(screen.getByText('Informe o motivo.')).toBeInTheDocument();
    expect(mark).not.toHaveBeenCalled();
    escrever('Motivo', 'sem receita no mês');
    await enviar('Salvar');
    expect(mark).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1', state: 'WAIVED', kind: 'WAIVED', reason: 'sem receita no mês' });
  });

  it('400 de período aberto aparece no modal, que segue aberto com o que foi digitado', async () => {
    mark.mockRejectedValue({ status: 400, code: 'TAX_OBLIGATION_PERIOD_OPEN', error: 'cru do servidor' });
    await abrir({ obligation: 'ECD' });
    clicar('Marcar como entregue');
    escrever('Recibo (opcional)', 'R-1');
    await enviar('Salvar');
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('O período desta obrigação ainda não acabou');
    expect(screen.getByLabelText('Recibo (opcional)')).toHaveValue('R-1');
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('3.3: "Desfazer" só na marcada, e só depois de confirmar', async () => {
    await abrir({ state: 'COMPLETED', dueStatus: null });
    expect(botao('Desfazer')).toBeNull();
    cleanup();
    unmark.mockResolvedValue(ob('a'));
    await abrir({ state: 'WAIVED', marked: true, dueStatus: null });
    clicar('Desfazer');
    expect(unmark).not.toHaveBeenCalled();
    const sim = screen.getByRole('button', { name: 'Sim, desfazer' });
    fireEvent.mouseDown(sim); // o diálogo vai num portal próprio: o clique nele não pode fechar o detalhe
    await act(async () => { fireEvent.click(sim); });
    expect(unmark).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1' });
    expect(screen.getByRole('dialog')).toHaveTextContent('PIS');
  });

  it('3.4: o DAS não tem marcação, e "Registrar o DAS" leva à Apuração no ano', async () => {
    await abrir({ obligation: 'DAS' });
    for (const nome of ['Marcar como paga', 'Marcar como entregue', 'Não é devida']) expect(botao(nome)).toBeNull();
    clicar('Registrar o DAS');
    expect(onIrPara).toHaveBeenCalledWith('apuracao', ANO);
    expect(mark).not.toHaveBeenCalled();
  });

  it('a REINF tem registro próprio e aceita marcação', async () => {
    await abrir({ obligation: 'REINF' });
    expect(botao('Marcar como entregue')).not.toBeNull();
    expect(botao('Não é devida')).not.toBeNull();
    expect(botao('Registrar o DAS')).toBeNull();
  });

  it('3.5: "Recalcular esta" faz uma chamada por clique, mesmo com clique duplo', async () => {
    let responder: (v: TaxObligationViewInput) => void = () => {};
    reprocess.mockReturnValue(new Promise((r) => { responder = r; }));
    await abrir();
    clicar('Recalcular esta');
    clicar('Recalcular esta');
    expect(botao('Recalcular esta')).toBeDisabled();
    await act(async () => responder(ob('a')));
    expect(reprocess).toHaveBeenCalledExactlyOnceWith('a', { unitId: 'u1' });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it.each(['TAX_OBLIGATION_TRANSITION_CONFLICT', 'TAX_OBLIGATION_INVALID_TRANSITION'])('3.6: %s recarrega a lista e diz que a obrigação mudou', async (code) => {
    mark.mockRejectedValue({ status: 409, code, error: 'cru do servidor' });
    await abrir();
    list.mockResolvedValue([ob('a', { state: 'WAIVED', dueStatus: null })]);
    await enviar('Marcar como paga');
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('A obrigação mudou enquanto a tela estava aberta');
    expect(list).toHaveBeenCalledTimes(2);
    expect(botao('Marcar como paga')).toBeNull();
  });

  it('403 na ação: as ações somem e o erro fica no detalhe', async () => {
    mark.mockRejectedValue({ status: 403 });
    await abrir();
    await enviar('Marcar como paga');
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('não alterá-lo');
    for (const nome of ['Marcar como paga', 'Não é devida', 'Recalcular esta']) expect(botao(nome)).toBeNull();
  });

  it.each(['unidade', 'ano'])('resposta de ação que chega depois de trocar de %s não mostra erro na tela nova', async (troca) => {
    let recusar: (e: unknown) => void = () => {};
    mark.mockReturnValue(new Promise((_r, rej) => { recusar = rej; }));
    const { rerender } = await abrir();
    clicar('Marcar como paga');
    list.mockResolvedValue([ob('nova')]);
    if (troca === 'unidade') rerender(tela('u2'));
    else fireEvent.change(screen.getByRole('spinbutton'), { target: { value: String(ANO - 1) } });
    await linha('nova');
    await act(async () => recusar({ status: 409, code: 'TAX_OBLIGATION_TRANSITION_CONFLICT' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('obrigacao-nova')).toBeInTheDocument();
  });
});

// O JSON de pt é o que o teste do servidor (`taxObligationsI18n.test.ts`) prova ser igual aos catálogos dele.
describe('catálogo do Brasil do calendário fiscal', () => {
  it('2.5: todo código de pendência do servidor tem destino declarado, e todo destino é uma aba', () => {
    expect(Object.keys(DESTINO_DA_PENDENCIA).sort()).toEqual(Object.keys(pt.taxObligations.prerequisite).sort());
    const abas = TABS.map((tab) => tab.id);
    for (const destino of Object.values(DESTINO_DA_PENDENCIA)) if (destino) expect(abas).toContain(destino);
  });

  it('2.11: as 14 obrigações, 8 situações, 4 famílias e 3 selos têm texto em pt e en', () => {
    expect(Object.keys(OBRIGACOES_UI).sort()).toEqual(Object.keys(pt.taxObligations.obligation).sort());
    for (const lang of [pt, en]) {
      const { obligation, state, family, dueStatus } = lang.taxObligations;
      expect([obligation, state, family, dueStatus].map((g) => Object.keys(g).length)).toEqual([14, 8, 4, 3]);
    }
  });

  it('período: cinco formatos, e o desconhecido como veio', () => {
    const t = (_k: string, padrao: string, v?: Record<string, string>) => padrao.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => v?.[n] ?? '');
    const casos = ['2026-11', '2026-T03', '2026-A00', '2026-A05', '2026-13', '2026', '2026-X9', 'abc'];
    expect(casos.map((p) => formatarPeriodo(p, t))).toEqual([
      '11/2026', '3º trimestre de 2026', 'Ajuste anual de 2026', '05/2026 (estimativa)', '13º de 2026', '2026', '2026-X9', 'abc',
    ]);
  });
});
