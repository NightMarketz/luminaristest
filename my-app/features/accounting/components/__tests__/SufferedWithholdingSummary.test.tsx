import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent, act } from '@testing-library/react';
import { SufferedWithholdingSummary } from '../AccountsReceivablePanel';
import { withholdingsService } from '../../../../lib/services/withholdings.service';

vi.mock('../../../../lib/services/withholdings.service', () => ({ withholdingsService: { summary: vi.fn() } }));

const resumo = (sofridas: unknown[]) => ({ competencia: '2026-11', feitas: [], avisos: [], sofridas }) as never;
const IRRF = {
  tributo: 'IRRF', totalCents: '225000', linhas: 1,
  documentos: [{ documento: 'COMP-9', cliente: 'Cliente SA', titulo: 'NF-7', receivableId: 'r1', recebimento: '2026-11-10', estorno: null, amountCents: '225000' }],
};

describe('SufferedWithholdingSummary (RETENCOES-FONTE item 27)', () => {
  beforeEach(() => {
    vi.mocked(withholdingsService.summary).mockReset();
  });

  it('mostra o total por imposto e o comprovante, e recarrega ao trocar o mês', async () => {
    vi.mocked(withholdingsService.summary).mockResolvedValueOnce(resumo([IRRF])).mockResolvedValueOnce(resumo([]));
    render(<SufferedWithholdingSummary unitId="u1" />);
    expect(await screen.findByText('IRRF')).toBeInTheDocument();
    expect(screen.getAllByText('R$ 2.250,00')).toHaveLength(2);
    for (const x of ['COMP-9', 'NF-7', 'Cliente SA', '10/11/2026']) expect(screen.getByText(x)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2026-10' } });
    expect(await screen.findByText('Nenhum imposto retido neste mês.')).toBeInTheDocument();
    expect(withholdingsService.summary).toHaveBeenLastCalledWith('u1', '2026-10');
  });

  it('estorno aparece negativo, com a data do estorno e a do recebimento', async () => {
    const [doc] = IRRF.documentos;
    vi.mocked(withholdingsService.summary).mockResolvedValue(
      resumo([{ ...IRRF, totalCents: '-225000', documentos: [{ ...doc, estorno: '2026-12-05', amountCents: '-225000' }] }]),
    );
    render(<SufferedWithholdingSummary unitId="u1" />);
    expect(await screen.findAllByText('-R$ 2.250,00')).toHaveLength(2);
    expect(screen.getByText('10/11/2026')).toBeInTheDocument();
    expect(screen.getByText('Estornado em 05/12/2026')).toBeInTheDocument();
  });

  it('descarta a resposta do mês anterior que chega depois', async () => {
    let velha: (v: never) => void = () => undefined;
    vi.mocked(withholdingsService.summary)
      .mockReturnValueOnce(new Promise((r) => { velha = r; }))
      .mockResolvedValueOnce(resumo([]));
    render(<SufferedWithholdingSummary unitId="u1" />);
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2026-10' } });
    await screen.findByText('Nenhum imposto retido neste mês.');
    // Entrega a resposta velha e espera a tela processar antes de conferir (o `waitFor` passava antes de ela chegar).
    await act(async () => velha(resumo([IRRF])));
    expect(screen.queryByText('IRRF')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum imposto retido neste mês.')).toBeInTheDocument();
  });

  it('erro aparece e não vira "nenhum imposto"', async () => {
    vi.mocked(withholdingsService.summary).mockRejectedValue({ error: 'Falhou', status: 500 });
    render(<SufferedWithholdingSummary unitId="u1" />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum imposto retido neste mês.')).not.toBeInTheDocument();
  });
});
