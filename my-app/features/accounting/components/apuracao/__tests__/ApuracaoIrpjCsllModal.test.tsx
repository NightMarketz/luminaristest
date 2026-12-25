import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { TaxAssessment, TaxAssessmentPreview, TaxAssessmentPreviewLinha } from '../../../../../lib/services/taxAssessments.service';
import { ApuracaoIrpjCsllModal } from '../ApuracaoIrpjCsllModal';

(globalThis as unknown as { React: typeof React }).React = React;

const preview = vi.fn();
const confirm = vi.fn();
vi.mock('../../../../../lib/services/taxAssessments.service', () => ({
  taxAssessmentsService: { preview: (...a: unknown[]) => preview(...a), confirm: (...a: unknown[]) => confirm(...a) },
}));

const linha = (tributo: 'IRPJ' | 'CSLL', aPagarCents: string): TaxAssessmentPreviewLinha => ({
  tributo, periodo: 'T02', modo: 'PRESUMIDO', codigoReceita: '208901', baseCents: '1000000', devidoCents: '170000', deducoesCents: '20000', aPagarCents,
  saldoNegativoCents: '0', diferencaPostergadaCents: '0', tabelaVersao: 'v1', memoria: [{ codigo: 'BASE', descricao: 'Base presumida', valorCents: '1000000', fonte: 'Lei 9.249 art. 15' }],
});
const view = (extra: Partial<TaxAssessmentPreview> = {}): TaxAssessmentPreview => ({
  irpj: linha('IRPJ', '150000'), csll: linha('CSLL', '90000'), provisaoContasConfiguradas: true, avisos: [], retencoesSugeridas: [], ...extra,
});
const viva = (id: string, tributo: 'IRPJ' | 'CSLL') => ({ ...linha(tributo, '1'), id, status: 'CONFIRMED' }) as TaxAssessment;

const onConfirmada = vi.fn();
const onFalhaAoConfirmar = vi.fn();
const onClose = vi.fn();
const base = { unitId: 'u1', ano: 2027, periodo: 'T02' as const, vivas: [], seguintes: [], onClose, onConfirmada, onFalhaAoConfirmar };
const calcular = () => fireEvent.click(screen.getByRole('button', { name: 'Calcular prévia' }));
const botaoConfirmar = () => screen.queryByRole('button', { name: /^(Confirmar|Substituir) apuração$/ });

describe('Apurar IRPJ e CSLL (itens 5 e 6)', () => {
  beforeEach(() => {
    preview.mockResolvedValue(view());
    confirm.mockResolvedValue({});
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('F-4: sem prévia não há como confirmar; com ela, confirma pelo valor que apareceu', async () => {
    render(<ApuracaoIrpjCsllModal {...base} />);
    expect(botaoConfirmar()).toBeNull();
    calcular();
    expect(await screen.findByTestId('previa-IRPJ-aPagar')).toHaveTextContent('R$ 1.500,00');
    expect(preview).toHaveBeenCalledWith({ unitId: 'u1', anoCalendario: 2027, periodo: 'T02', deducoes: [] });
    fireEvent.click(botaoConfirmar()!);
    await waitFor(() => expect(onConfirmada).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith({ unitId: 'u1', anoCalendario: 2027, periodo: 'T02', deducoes: [], expectedAPagarCents: { IRPJ: '150000', CSLL: '90000' } });
  });

  it('mudar o que foi informado depois da prévia tira o botão de confirmar', async () => {
    render(<ApuracaoIrpjCsllModal {...base} />);
    calcular();
    await screen.findByTestId('previa-irpj-csll');
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar dedução' }));
    expect(screen.queryByTestId('previa-irpj-csll')).toBeNull();
    expect(botaoConfirmar()).toBeNull();
  });

  it('campo inválido não chama o servidor e aponta o campo', () => {
    render(<ApuracaoIrpjCsllModal {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar dedução' }));
    fireEvent.change(screen.getByLabelText('Valor (R$)'), { target: { value: 'abc' } });
    calcular();
    expect(preview).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o valor da dedução');
    expect(screen.getByLabelText('Valor (R$)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('mês: abre com o que já foi informado no calendário e manda o modo', async () => {
    render(<ApuracaoIrpjCsllModal {...base} periodo="A03" entradaInicial={{ modoMensal: 'BALANCETE', deducoes: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '5000' }] }} />);
    expect(screen.getByRole('radio', { name: /Balancete/ })).toBeChecked();
    expect(within(screen.getByTestId('deducao-0')).getByLabelText('Valor (R$)')).toHaveValue('50,00');
    calcular();
    await screen.findByTestId('previa-irpj-csll');
    expect(preview).toHaveBeenCalledWith(expect.objectContaining({ periodo: 'A03', modoMensal: 'BALANCETE', deducoes: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '5000' }] }));
  });

  it('retenção sugerida entra como dedução e pede prévia nova', async () => {
    preview.mockResolvedValue(view({ retencoesSugeridas: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '4500', jaDeduzidoCents: '0', ids: ['r1'] }] }));
    render(<ApuracaoIrpjCsllModal {...base} />);
    calcular();
    fireEvent.click(await screen.findByRole('button', { name: 'Incluir como dedução' }));
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('45,00');
    expect(botaoConfirmar()).toBeNull();
  });

  it('item 6: substituir avisa da cascata e nomeia as duas confirmadas', async () => {
    render(<ApuracaoIrpjCsllModal {...base} vivas={[viva('i1', 'IRPJ'), viva('c1', 'CSLL')]} seguintes={['T03', 'T04']} />);
    calcular();
    expect(await screen.findByTestId('aviso-substituicao')).toHaveTextContent('T03, T04');
    fireEvent.click(screen.getByRole('button', { name: 'Substituir apuração' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ supersedesIds: ['c1', 'i1'] })));
  });

  it('se outra pessoa confirmou enquanto a prévia estava aberta, ela deixa de valer', async () => {
    const { rerender } = render(<ApuracaoIrpjCsllModal {...base} />);
    calcular();
    await screen.findByTestId('previa-irpj-csll');
    rerender(<ApuracaoIrpjCsllModal {...base} vivas={[viva('i1', 'IRPJ'), viva('c1', 'CSLL')]} />);
    expect(botaoConfirmar()).toBeNull();
  });

  it('409 da confirmação: explica em português, joga a prévia fora e pede a lista nova', async () => {
    confirm.mockRejectedValue({ error: 'IRPJ: a pagar recalculado (1 centavos) difere', code: 'TAX_ASSESSMENT_CAS', status: 409 });
    render(<ApuracaoIrpjCsllModal {...base} />);
    calcular();
    await screen.findByTestId('previa-irpj-csll');
    fireEvent.click(botaoConfirmar()!);
    expect(await screen.findByRole('alert')).toHaveTextContent('O valor a pagar mudou desde a prévia');
    expect(botaoConfirmar()).toBeNull();
    expect(onFalhaAoConfirmar).toHaveBeenCalledTimes(1);
    expect(onConfirmada).not.toHaveBeenCalled();
  });

  it('clique duplo em confirmar envia uma vez', async () => {
    let solta: (v: unknown) => void = () => undefined;
    confirm.mockReturnValue(new Promise((r) => { solta = r; }));
    render(<ApuracaoIrpjCsllModal {...base} />);
    calcular();
    await screen.findByTestId('previa-irpj-csll');
    fireEvent.click(botaoConfirmar()!);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmando…' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    solta({});
    await waitFor(() => expect(onConfirmada).toHaveBeenCalledTimes(1));
  });
});
