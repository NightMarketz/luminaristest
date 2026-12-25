import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { TaxAssessmentPanel } from '../TaxAssessmentPanel';
import type { TaxAssessment } from '../../../../lib/services/taxAssessments.service';
import { formatCentsStr, montarGrade } from '../../lib/taxAssessmentGrid';

(globalThis as unknown as { React: typeof React }).React = React;

const list = vi.fn();
const get = vi.fn();
const reconcileProvisao = vi.fn();
const preview = vi.fn();
const confirm = vi.fn();
// FE-INCR-SIMPLES item 1: a aba lê o regime do perfil do ano antes da grade; aqui o ano é Presumido (grade X7/X8).
const getPerfil = vi.fn();
vi.mock('../../../../lib/services/companyFiscalProfile.service', () => ({
  companyFiscalProfileService: { get: (...a: unknown[]) => getPerfil(...a) },
}));
vi.mock('../../../../lib/services/taxAssessments.service', () => ({
  taxAssessmentsService: {
    list: (...a: unknown[]) => list(...a),
    get: (...a: unknown[]) => get(...a),
    reconcileProvisao: (...a: unknown[]) => reconcileProvisao(...a),
    preview: (...a: unknown[]) => preview(...a),
    confirm: (...a: unknown[]) => confirm(...a),
  },
}));

const ta = (id: string, extra: Partial<TaxAssessment> = {}): TaxAssessment => ({
  id, tributo: 'IRPJ', periodo: 'T01', modo: 'PRESUMIDO', codigoReceita: '208901', baseCents: '100000', devidoCents: '15000',
  deducoesCents: '0', aPagarCents: '15000', saldoNegativoCents: '0', diferencaPostergadaCents: '0', status: 'CONFIRMED',
  supersedesId: null, provisaoPendente: false, tabelaVersao: 'v1', parametrosSha256: 'abc123', avisoParametroLegal: null, entradaInformada: null,
  memoria: [{ codigo: 'BASE', descricao: 'Base presumida', valorCents: '100000', fonte: 'Lei 9.249 art. 15' }],
  confirmedAt: '2026-04-10T12:00:00.000Z', ...extra,
});

const AVISO = 'Parâmetro legal mudou depois do pagamento — reconfirme.';
const irpjVelha = ta('irpj-v1', { status: 'SUPERSEDED', avisoParametroLegal: AVISO, aPagarCents: '14000', confirmedAt: '2026-04-01T00:00:00.000Z' });
const irpjViva = ta('irpj-v2', { supersedesId: 'irpj-v1' });
const csll = ta('csll-1', { tributo: 'CSLL', codigoReceita: '237201', aPagarCents: '9000', provisaoPendente: true });
const pis = ta('pis-1', { tributo: 'PIS', periodo: 'M01', modo: 'CUMULATIVO', codigoReceita: '810901', aPagarCents: '650' });
const linhas = [irpjViva, irpjVelha, csll, pis];

describe('helpers da grade (itens 2, 3)', () => {
  it('ordena períodos (trimestre antes de mês do PIS) e escolhe a viva', () => {
    const g = montarGrade(linhas);
    expect(g.map((c) => c.periodo)).toEqual(['T01', 'M01']);
    expect(g[0].tributos.IRPJ?.atual.id).toBe('irpj-v2');
    expect(g[0].tributos.IRPJ?.versoes.map((v) => v.id)).toEqual(['irpj-v1', 'irpj-v2']);
  });

  it('F-5 a: aviso só na SUPERSEDED marca a célula; pendente marca a célula', () => {
    const g = montarGrade(linhas);
    expect(g[0].tributos.IRPJ?.aviso).toBe(true);
    expect(g[0].tributos.CSLL?.aviso).toBe(false);
    expect(g[0].tributos.CSLL?.pendente).toBe(true);
    expect(g[0]).toMatchObject({ aviso: true, pendente: true });
  });

  it('M-6: A00 (ajuste anual) vem depois de A01..A12, e os meses do PIS depois', () => {
    const ps = ['M02', 'A00', 'A12', 'A01', 'T04', 'A02', 'M01'];
    const g = montarGrade(ps.map((p, i) => ta(`x${i}`, { periodo: p })));
    expect(g.map((c) => c.periodo)).toEqual(['T04', 'A01', 'A02', 'A12', 'A00', 'M01', 'M02']);
  });

  it('sem viva, a célula mostra a substituída mais recente', () => {
    expect(montarGrade([irpjVelha])[0].tributos.IRPJ?.atual.id).toBe('irpj-v1');
  });

  it('formata centavos string sem passar por number', () => {
    expect(formatCentsStr('15000')).toBe('R$ 150,00');
    expect(formatCentsStr('5')).toBe('R$ 0,05');
    expect(formatCentsStr('-123456789')).toBe('-R$ 1.234.567,89');
    expect(formatCentsStr('9007199254740993')).toBe('R$ 90.071.992.547.409,93');
  });
});

describe('TaxAssessmentPanel', () => {
  beforeEach(() => {
    getPerfil.mockImplementation(async (ano: number) => ({ ano, regime: 'PRESUMIDO' }));
    list.mockResolvedValue(linhas);
    get.mockImplementation(async (id: string) => linhas.find((l) => l.id === id));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('item 2: carrega o ano corrente da unidade e mostra a pagar, status e selos por célula', async () => {
    render(<TaxAssessmentPanel unitId="u1" />);
    const cel = await screen.findByTestId('celula-T01-IRPJ');
    expect(list).toHaveBeenCalledWith({ unitId: 'u1', anoCalendario: new Date().getFullYear() });
    expect(cel).toHaveTextContent('R$ 150,00');
    expect(cel).toHaveTextContent('Confirmada');
    expect(cel).toHaveTextContent('Parâmetro legal');
    expect(screen.getByTestId('celula-T01-CSLL')).toHaveTextContent('Provisão pendente');
    expect(screen.getByTestId('celula-M01-PIS')).toHaveTextContent('R$ 6,50');
    expect(screen.getByTestId('celula-M01-IRPJ')).toHaveTextContent('—');
  });

  it('AGENDA-FISCAL 3.7: `anoInicial` é o ano em que a aba abre', async () => {
    render(<TaxAssessmentPanel unitId="u1" anoInicial={2024} />);
    await screen.findByTestId('celula-T01-IRPJ');
    expect(getPerfil).toHaveBeenCalledWith(2024, 'u1');
    expect(list).toHaveBeenCalledWith({ unitId: 'u1', anoCalendario: 2024 });
    expect(screen.getByRole('spinbutton')).toHaveValue(2024);
  });

  it('item 2: trocar o ano recarrega', async () => {
    render(<TaxAssessmentPanel unitId="u1" />);
    await screen.findByTestId('celula-T01-IRPJ');
    list.mockResolvedValue([pis]);
    fireEvent.change(screen.getByLabelText('Ano-calendário'), { target: { value: '2025' } });
    await waitFor(() => expect(screen.queryByTestId('celula-T01-IRPJ')).toBeNull());
    expect(await screen.findByTestId('celula-M01-PIS')).toBeInTheDocument();
    expect(list).toHaveBeenLastCalledWith({ unitId: 'u1', anoCalendario: 2025 });
  });

  it('vazio: mensagem sem grade', async () => {
    list.mockResolvedValue([]);
    render(<TaxAssessmentPanel unitId="u1" />);
    expect(await screen.findByText('Nenhuma apuração gravada neste ano.')).toBeInTheDocument();
  });

  it('itens 3–4: detalhe com memória, snapshot, histórico e a faixa do aviso da SUPERSEDED', async () => {
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    await waitFor(() => expect(get).toHaveBeenCalledWith('irpj-v2', { unitId: 'u1' }));
    expect(await screen.findByText('Lei 9.249 art. 15')).toBeInTheDocument();
    expect(screen.getByText('abc123')).toBeInTheDocument();
    expect(screen.getByText('v1')).toBeInTheDocument();
    // a viva não tem aviso: sem faixa
    expect(screen.queryByRole('alert')).toBeNull();
    // histórico lista as 2 versões; a substituída mostra o texto do BE
    expect(within(screen.getByTestId('versao-irpj-v1')).getByText(AVISO)).toBeInTheDocument();
    expect(screen.getByTestId('versao-irpj-v2')).toHaveTextContent('substitui irpj-v1');
    // abrir a substituída mostra a faixa de destaque
    fireEvent.click(within(screen.getByTestId('versao-irpj-v1')).getByText(/Substituída/));
    expect(await screen.findByRole('alert')).toHaveTextContent(AVISO);
  });

  it('snapshot ausente (anterior ao LEGAL-PARAMS PR-4) aparece como tal', async () => {
    list.mockResolvedValue([ta('x', { parametrosSha256: null })]);
    get.mockResolvedValue(ta('x', { parametrosSha256: null }));
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    expect(await screen.findByText('— (anterior ao snapshot)')).toBeInTheDocument();
  });

  it('item 7: reconciliar a provisão pendente chama o BE e recarrega a grade', async () => {
    const reconciliada = { ...csll, provisaoPendente: false };
    reconcileProvisao.mockResolvedValue(reconciliada);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-CSLL')).getByRole('button'));
    fireEvent.click(await screen.findByRole('button', { name: 'Reconciliar provisão' }));
    list.mockResolvedValue([irpjViva, irpjVelha, reconciliada, pis]);
    await waitFor(() => expect(screen.getByTestId('celula-T01-CSLL')).not.toHaveTextContent('Provisão pendente'));
    expect(screen.queryByRole('button', { name: 'Reconciliar provisão' })).toBeNull();
    expect(reconcileProvisao).toHaveBeenCalledWith('csll-1', { unitId: 'u1' });
  });

  it('item 7: erro do BE no reconcile aparece no modal', async () => {
    reconcileProvisao.mockRejectedValue({ status: 403, error: 'Sem permissão' });
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-CSLL')).getByRole('button'));
    fireEvent.click(await screen.findByRole('button', { name: 'Reconciliar provisão' }));
    expect(await screen.findByText('Sem permissão')).toBeInTheDocument();
  });

  it('linha sem provisão pendente não tem o botão', async () => {
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    await screen.findByTestId('versao-irpj-v2');
    expect(screen.queryByRole('button', { name: 'Reconciliar provisão' })).toBeNull();
  });
});

describe('TaxAssessmentPanel — correções do review do #631', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
  };

  it('I-1: respostas da lista fora de ordem — a grade é a do último ano pedido', async () => {
    const pend = new Map<number, ReturnType<typeof deferred<TaxAssessment[]>>>();
    list.mockImplementation(({ anoCalendario }: { anoCalendario: number }) => {
      const d = deferred<TaxAssessment[]>();
      pend.set(anoCalendario, d);
      return d.promise;
    });
    render(<TaxAssessmentPanel unitId="u1" />);
    const input = screen.getByLabelText('Ano-calendário');
    fireEvent.change(input, { target: { value: '2025' } });
    fireEvent.change(input, { target: { value: '2024' } });
    await waitFor(() => expect(pend.has(2024)).toBe(true));
    const anoAtual = new Date().getFullYear();
    pend.get(2024)!.resolve([ta('y2024', { periodo: 'T02' })]);
    await screen.findByTestId('celula-T02-IRPJ');
    // FE-INCR-SIMPLES item 1: a lista só sai depois do perfil do ano — os anos abandonados podem nem chegar a pedir.
    pend.get(2025)?.resolve([ta('y2025', { periodo: 'T03' })]);
    pend.get(anoAtual)?.resolve([ta('yAtual', { periodo: 'T04' })]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('celula-T02-IRPJ')).toBeInTheDocument();
    expect(screen.queryByTestId('celula-T03-IRPJ')).toBeNull();
    expect(screen.queryByTestId('celula-T04-IRPJ')).toBeNull();
    expect(input).toHaveValue(2024);
  });

  it('M-3: duas versões clicadas seguidas — fica o detalhe da última', async () => {
    list.mockResolvedValue(linhas);
    const pend = new Map<string, ReturnType<typeof deferred<TaxAssessment>>>();
    get.mockImplementation((id: string) => {
      const d = deferred<TaxAssessment>();
      pend.set(id, d);
      return d.promise;
    });
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    fireEvent.click(within(await screen.findByTestId('versao-irpj-v1')).getByText(/Substituída/));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    // a 2ª chamada (v1) resolve antes da 1ª (v2, aberta pela célula)
    pend.get('irpj-v1')!.resolve(irpjVelha);
    expect(await screen.findByRole('alert')).toHaveTextContent(AVISO);
    pend.get('irpj-v2')!.resolve(irpjViva);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole('alert')).toHaveTextContent(AVISO);
  });

  it('I-2: limpar e digitar 2024 tecla a tecla carrega 2024 uma vez', async () => {
    list.mockResolvedValue([]);
    render(<TaxAssessmentPanel unitId="u1" />);
    await screen.findByText('Nenhuma apuração gravada neste ano.');
    const input = screen.getByLabelText('Ano-calendário');
    for (const v of ['', '2', '20', '202', '2024']) {
      fireEvent.change(input, { target: { value: v } });
      if (v) expect(input).toHaveValue(Number(v));
    }
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ unitId: 'u1', anoCalendario: 2024 }));
    expect(list.mock.calls.filter(([q]) => (q as { anoCalendario: number }).anoCalendario === 2024)).toHaveLength(1);
    expect(list).toHaveBeenCalledTimes(new Date().getFullYear() === 2024 ? 1 : 2);
  });

  it('M-4: data da confirmação no fuso de Brasília (01:30 UTC de 01/03 = 28/02)', async () => {
    const tarde = ta('late', { confirmedAt: '2026-03-01T01:30:00.000Z' });
    list.mockResolvedValue([tarde]);
    get.mockResolvedValue(tarde);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    expect(await screen.findByTestId('versao-late')).toHaveTextContent('28/02/2026');
    expect(screen.getByText('28/02/2026, 22:30')).toBeInTheDocument();
  });

  it('M-5: rótulos do snapshot vêm do i18n (fallback pt)', async () => {
    list.mockResolvedValue([irpjViva]);
    get.mockResolvedValue(irpjViva);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-IRPJ')).getByRole('button'));
    expect(await screen.findByText('Versão da tabela')).toBeInTheDocument();
    expect(screen.getByText('Hash dos parâmetros (SHA-256)')).toBeInTheDocument();
    expect(screen.queryByText('parametrosSha256')).toBeNull();
  });
});

describe('TaxAssessmentPanel — troca de unidade', () => {
  beforeEach(() => {
    getPerfil.mockImplementation(async (ano: number) => ({ ano, regime: 'PRESUMIDO' }));
    list.mockResolvedValue(linhas);
    get.mockImplementation(async (id: string) => linhas.find((l) => l.id === id));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('o reconcile da unidade 1 que termina depois da troca recarrega a unidade 2, não a 1', async () => {
    let concluir!: (v: TaxAssessment) => void;
    reconcileProvisao.mockReturnValue(new Promise<TaxAssessment>((res) => { concluir = res; }));
    const { rerender } = render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('celula-T01-CSLL')).getByRole('button'));
    fireEvent.click(await screen.findByRole('button', { name: /reconciliar/i }));
    expect(reconcileProvisao).toHaveBeenCalledTimes(1);
    rerender(<TaxAssessmentPanel unitId="u2" />);
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 'u2' })));
    const antes = list.mock.calls.length;
    concluir(csll);
    await waitFor(() => expect(list.mock.calls.length).toBe(antes + 1));
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 'u2' }));
  });

  it('trocar para uma unidade do Simples não chama a lista X7 com o regime da unidade anterior', async () => {
    getPerfil.mockImplementation(async (ano: number, unitId: string) =>
      unitId === 'u1' ? { ano, regime: 'PRESUMIDO' } : new Promise(() => {}));
    const { rerender } = render(<TaxAssessmentPanel unitId="u1" />);
    await screen.findByTestId('celula-T01-CSLL');
    rerender(<TaxAssessmentPanel unitId="u2" />);
    expect(list).not.toHaveBeenCalledWith(expect.objectContaining({ unitId: 'u2' }));
  });
});

/** Itens 5 e 6: apurar pela aba. Vai no fim de TaxAssessmentPanel.test.tsx (o mock do serviço ganha preview e confirm). */
describe('TaxAssessmentPanel — apurar IRPJ e CSLL (itens 5 e 6)', () => {
  const previa = { irpj: { ...irpjViva, aPagarCents: '100' }, csll: { ...csll, aPagarCents: '200' }, provisaoContasConfiguradas: true, avisos: [], retencoesSugeridas: [] };
  beforeEach(() => {
    getPerfil.mockResolvedValue({ regime: 'PRESUMIDO', formaApuracaoIrpjCsll: null });
    preview.mockResolvedValue(previa);
    confirm.mockResolvedValue({ irpj: irpjViva, csll, reconfirmar: [] });
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('ano vazio: começa no primeiro trimestre; confirmar recarrega a grade', async () => {
    list.mockResolvedValue([]);
    render(<TaxAssessmentPanel unitId="u1" />);
    expect(await screen.findByLabelText('Período a apurar')).toHaveValue('T01');
    fireEvent.click(screen.getByRole('button', { name: 'Apurar IRPJ e CSLL' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Calcular prévia' }));
    list.mockResolvedValue([irpjViva, csll]);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar apuração' }));
    expect(await screen.findByTestId('celula-T01-IRPJ')).toHaveTextContent('Confirmada');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Período a apurar')).toHaveValue('T02');
  });

  it('forma anual: doze meses e o ajuste', async () => {
    getPerfil.mockResolvedValue({ regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' });
    list.mockResolvedValue([]);
    render(<TaxAssessmentPanel unitId="u1" />);
    expect(within(await screen.findByLabelText('Período a apurar')).getAllByRole('option')).toHaveLength(13);
  });

  it('substituir o T01 avisa que o T02 cai junto', async () => {
    list.mockResolvedValue([irpjViva, csll, ta('i2', { periodo: 'T02' }), ta('c2', { periodo: 'T02', tributo: 'CSLL' })]);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.change(await screen.findByLabelText('Período a apurar'), { target: { value: 'T01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apurar IRPJ e CSLL' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Calcular prévia' }));
    expect(await screen.findByTestId('aviso-substituicao')).toHaveTextContent('T02');
    fireEvent.click(screen.getByRole('button', { name: 'Substituir apuração' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ supersedesIds: ['csll-1', 'irpj-v2'] })));
  });

  it('período derrubado pela substituição fica no aviso, com atalho, até ser refeito', async () => {
    list.mockResolvedValue([irpjViva, csll, ta('i2', { periodo: 'T02', status: 'SUPERSEDED' }), ta('c2', { periodo: 'T02', tributo: 'CSLL', status: 'SUPERSEDED' })]);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.click(within(await screen.findByTestId('a-refazer')).getByRole('button', { name: 'Refazer T02' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('aviso-substituicao')).toBeNull();
  });

  const DEDUCAO = { deducoes: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '12345' }] };
  it('refazer parte do que foi informado na última apuração, e avisa', async () => {
    list.mockResolvedValue([ta('i1', { entradaInformada: DEDUCAO }), ta('c1', { tributo: 'CSLL', entradaInformada: DEDUCAO })]);
    render(<TaxAssessmentPanel unitId="u1" />);
    fireEvent.change(await screen.findByLabelText('Período a apurar'), { target: { value: 'T01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apurar IRPJ e CSLL' }));
    expect(await screen.findByText(/Preenchido com o que foi informado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Calcular prévia' }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith(expect.objectContaining({ periodo: 'T01', ...DEDUCAO })));
  });

  it('5.4: aberta pelo calendário, já apura o período com o que foi informado lá', async () => {
    list.mockResolvedValue([]);
    render(<TaxAssessmentPanel unitId="u1" anoInicial={2027} apurarInicial={{ periodo: 'T02', entrada: DEDUCAO as never }} />);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Apurar IRPJ e CSLL');
    fireEvent.click(screen.getByRole('button', { name: 'Calcular prévia' }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith({ unitId: 'u1', anoCalendario: 2027, periodo: 'T02', ...DEDUCAO }));
  });

  it('confirmação recusada: a lista recarrega e o formulário segue aberto', async () => {
    list.mockResolvedValue([]);
    confirm.mockRejectedValue({ status: 409, code: 'TAX_ASSESSMENT_CAS' });
    render(<TaxAssessmentPanel unitId="u1" apurarInicial={{ periodo: 'T01', entrada: DEDUCAO as never }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Calcular prévia' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar apuração' }));
    expect(await screen.findByText(/O valor a pagar mudou desde a prévia/)).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('deducao-0')).toBeInTheDocument();
  });

  it('trocar de unidade fecha a apuração aberta', async () => {
    list.mockResolvedValue([]);
    const { rerender } = render(<TaxAssessmentPanel unitId="u1" apurarInicial={{ periodo: 'T01', entrada: null }} />);
    await screen.findByRole('dialog');
    rerender(<TaxAssessmentPanel unitId="u2" apurarInicial={{ periodo: 'T01', entrada: null }} />);
    await screen.findByLabelText('Período a apurar');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
