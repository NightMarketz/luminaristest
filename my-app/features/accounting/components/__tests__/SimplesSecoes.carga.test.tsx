import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { SimplesAliquotasSection } from '../SimplesAliquotasSection';
import { SimplesDasnSimeiModal } from '../SimplesDasnSimeiModal';
import { SimplesDefisModal } from '../SimplesDefisModal';
import { SimplesHistoricoModal } from '../SimplesHistoricoModal';
import { SimplesParceriasPanel } from '../SimplesParceriasPanel';
import { SimplesSegregacaoSection } from '../SimplesSegregacaoSection';
import { aliquotasSimples } from './simplesFixtures';

(globalThis as unknown as { React: typeof React }).React = React;

/** Carga, erro, troca de unidade e reabertura das seções do Simples. */
const svc = vi.hoisted(() => ({
  obterAliquotas: vi.fn(),
  obterDasnSimei: vi.fn(),
  obterDefis: vi.fn(),
  obterHistorico: vi.fn(),
  obterSegregacao: vi.fn(),
  obterIssRetido: vi.fn(async () => { throw new Error('sem sugestão'); }),
  listParcerias: vi.fn(),
  criarParceria: vi.fn(),
  atualizarParceria: vi.fn(),
}));
vi.mock('../../../../lib/services/simples.service', async (orig) => ({
  ...(await orig<typeof import('../../../../lib/services/simples.service')>()),
  simplesService: svc,
}));
vi.mock('../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: { getTables: async () => ({ data: [] }) } }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key);
  const value = { t, i18n: { language: 'pt' } };
  return { useTranslation: () => value };
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const CARREGANDO = 'Carregando…';
const falha = (message: string) => ({ message, status: 500 });

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

describe('SimplesAliquotasSection', () => {
  it('carrega, mostra o erro e, na troca de unidade, some com o erro/dado anterior até a nova resposta', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    const c = deferred<unknown>();
    svc.obterAliquotas.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise).mockReturnValueOnce(c.promise);
    const { rerender } = render(<SimplesAliquotasSection unitId="u1" competencia="2026-03" />);
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => a.reject(falha('falhou u1')));
    expect(screen.getByRole('alert')).toHaveTextContent('falhou u1');

    rerender(<SimplesAliquotasSection unitId="u2" competencia="2026-03" />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => b.resolve(aliquotasSimples('2026-03')));
    expect(screen.getByTestId('aliquotas-regra')).toBeInTheDocument();

    rerender(<SimplesAliquotasSection unitId="u3" competencia="2026-03" />);
    expect(screen.queryByTestId('aliquotas-regra')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => c.reject(falha('falhou u3')));
    expect(screen.queryByTestId('aliquotas-regra')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('falhou u3');
  });
});

const dasn = (receita: number, contratou: boolean | null) => ({
  ano: 2026, prazo: '2027-05-31', receitaBrutaTotalCents: receita, receitaIcmsCents: 0, mesesSemSubrazao: [],
  digitado: contratou === null ? null : { contratouEmpregado: contratou },
});

describe('SimplesDasnSimeiModal', () => {
  it('fechado não busca; reabrir busca de novo e não mostra o dado anterior; erro de carga aparece', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    svc.obterDasnSimei.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const el = (isOpen: boolean) => <SimplesDasnSimeiModal unitId="u1" ano={2026} isOpen={isOpen} onClose={() => {}} />;
    const { rerender } = render(el(false));
    expect(svc.obterDasnSimei).not.toHaveBeenCalled();
    rerender(el(true));
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => a.resolve(dasn(100, true)));
    expect(screen.getByTestId('dasn-receita')).toBeInTheDocument();

    rerender(el(false));
    rerender(el(true));
    expect(screen.queryByTestId('dasn-receita')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => b.reject(falha('dasn caiu')));
    expect(screen.getByRole('alert')).toHaveTextContent('dasn caiu');
    expect(svc.obterDasnSimei).toHaveBeenCalledTimes(2);
  });

  it('troca de unidade: a resposta atrasada da anterior é descartada', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    svc.obterDasnSimei.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const { rerender } = render(<SimplesDasnSimeiModal unitId="u1" ano={2026} isOpen onClose={() => {}} />);
    rerender(<SimplesDasnSimeiModal unitId="u2" ano={2026} isOpen onClose={() => {}} />);
    await act(async () => b.reject(falha('erro da u2')));
    await act(async () => a.resolve(dasn(100, true)));
    expect(screen.getByRole('alert')).toHaveTextContent('erro da u2');
    expect(screen.queryByTestId('dasn-receita')).toBeNull();
  });
});

describe('SimplesDefisModal', () => {
  it('fechado não busca; o 400 aparece; reabrir limpa o erro e busca de novo', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    svc.obterDefis.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const el = (isOpen: boolean) => <SimplesDefisModal unitId="u1" ano={2026} isOpen={isOpen} onClose={() => {}} />;
    const { rerender } = render(el(false));
    expect(svc.obterDefis).not.toHaveBeenCalled();
    rerender(el(true));
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => a.reject(falha('sem mês apurado')));
    expect(screen.getByTestId('defis-indisponivel')).toHaveTextContent('sem mês apurado');

    rerender(el(false));
    rerender(el(true));
    expect(screen.queryByTestId('defis-indisponivel')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    expect(svc.obterDefis).toHaveBeenCalledTimes(2);
  });
});

const historico = (receitaBrutaCents: number) => ({ receitaBrutaCents, folhaCents: null });
const receitaInput = () => screen.getByLabelText('Receita bruta do mês') as HTMLInputElement;

describe('SimplesHistoricoModal', () => {
  it('abre na competência pedida; erro aparece; reabrir limpa o erro e rebusca; troca de unidade rebusca', async () => {
    svc.obterHistorico.mockRejectedValueOnce(falha('histórico caiu')).mockResolvedValue(historico(12345));
    const el = (unitId: string, competencia: string | null) => (
      <SimplesHistoricoModal unitId={unitId} competencia={competencia} onClose={() => {}} onSalvo={() => {}} />
    );
    const { rerender } = render(el('u1', null));
    expect(svc.obterHistorico).not.toHaveBeenCalled();
    rerender(el('u1', '2025-03'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('histórico caiu'));
    expect(svc.obterHistorico).toHaveBeenLastCalledWith('2025-03', { unitId: 'u1' });

    rerender(el('u1', null));
    rerender(el('u1', '2025-03'));
    await waitFor(() => expect(receitaInput().value).toBe('123,45'));
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(el('u2', '2025-03'));
    await waitFor(() => expect(svc.obterHistorico).toHaveBeenLastCalledWith('2025-03', { unitId: 'u2' }));
  });

  it('o usuário troca a competência dentro do modal: busca o mês digitado', async () => {
    svc.obterHistorico.mockResolvedValue(historico(100));
    render(<SimplesHistoricoModal unitId="u1" competencia="2025-03" onClose={() => {}} onSalvo={() => {}} />);
    await waitFor(() => expect(receitaInput().value).toBe('1,00'));
    fireEvent.change(screen.getByLabelText('Competência'), { target: { value: '2025-04' } });
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await waitFor(() => expect(receitaInput()).toBeInTheDocument());
    expect(svc.obterHistorico).toHaveBeenLastCalledWith('2025-04', { unitId: 'u1' });
  });
});

const parceria = (id: string, sindicato: string) => ({
  id, unitId: 'u1', profissionalContactId: `p-${id}`, cotaSalaoBp: 4000, naturezaCota: 'GESTAO' as const,
  homologadoEm: '2026-01-10', sindicato, vigenteDesde: '2026-01-01', vigenteAte: null,
});

describe('SimplesParceriasPanel', () => {
  it('carrega, mostra o erro e rebusca na troca de unidade limpando o erro', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    svc.listParcerias.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const { rerender } = render(<SimplesParceriasPanel unitId="u1" />);
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => a.reject(falha('parcerias caíram')));
    expect(screen.getByRole('alert')).toHaveTextContent('parcerias caíram');
    rerender(<SimplesParceriasPanel unitId="u2" />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => b.resolve([parceria('1', 'Sindicato B')]));
    expect(screen.queryByText(CARREGANDO)).toBeNull();
    expect(screen.getByText(/Sindicato B/)).toBeInTheDocument();
  });
});

describe('SimplesSegregacaoSection', () => {
  it('só busca ao abrir; mostra o erro; troca de unidade limpa o erro e rebusca', async () => {
    const a = deferred<unknown>();
    const b = deferred<unknown>();
    svc.obterSegregacao.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const el = (unitId: string) => <SimplesSegregacaoSection unitId={unitId} competencia="2026-03" onSalvo={() => {}} />;
    const { rerender } = render(el('u1'));
    expect(svc.obterSegregacao).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver / editar segregação' }));
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => a.reject(falha('segregação caiu')));
    expect(screen.getByRole('alert')).toHaveTextContent('segregação caiu');
    rerender(el('u2'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(CARREGANDO)).toBeInTheDocument();
    await act(async () => b.resolve({ parcelas: [] }));
    expect(screen.getByText('Sem segregação manual neste mês.')).toBeInTheDocument();
  });
});

describe('SimplesParceriasPanel — recarga depois de salvar', () => {
  it('salvar na unidade 1 que termina depois da troca recarrega a unidade 2, não a 1', async () => {
    svc.listParcerias.mockImplementation(async ({ unitId }: { unitId: string }) => [parceria(unitId, `Sindicato ${unitId}`)]);
    const save = deferred<unknown>();
    svc.atualizarParceria.mockReturnValue(save.promise);
    const { rerender } = render(<SimplesParceriasPanel unitId="u1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    expect(svc.atualizarParceria).toHaveBeenCalledTimes(1);
    rerender(<SimplesParceriasPanel unitId="u2" />);
    await screen.findByText(/Sindicato u2/);
    await act(async () => save.resolve({}));
    expect(svc.listParcerias).toHaveBeenLastCalledWith({ unitId: 'u2' });
    expect(screen.getByText(/Sindicato u2/)).toBeInTheDocument();
    expect(screen.queryByText(/Sindicato u1/)).toBeNull();
  });
});
