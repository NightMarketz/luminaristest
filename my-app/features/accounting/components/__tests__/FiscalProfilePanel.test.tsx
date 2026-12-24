import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { FiscalProfilePanel } from '../FiscalProfilePanel';
import { fiscalProfileService, type FiscalProfileView } from '../../../../lib/services/fiscalProfile.service';
import { accountingService, type Account } from '../../../../lib/services/accounting.service';

/**
 * FiscalProfilePanel (FE-INCR-DFE PR-0 itens 3, 5, 6): SIMPLES trava ICMS/PIS-COFINS; trocar para PRESUMIDO esconde o
 * pTotTribSN e mostra os três; o PUT sem mexer devolve cada campo (série 7, BLOQUEAR); perfil ausente → formulário
 * em branco + aviso; `faltantes` traduzidos com fallback ao nome cru; o 409 do contador ativo aparece íntegro.
 */
vi.mock('../../../../lib/services/fiscalProfile.service', () => ({
  fiscalProfileService: { getUnitProfile: vi.fn(), putUnitProfile: vi.fn() },
}));
vi.mock('../../../../lib/services/accounting.service', () => ({
  accountingService: { getAccounts: vi.fn() },
}));
// Política versionada (FE-INCR-ACCOUNTING-POLICY-VERSION): sem contador ativo e sem proposta — o caminho de sempre (PUT).
vi.mock('../../../../lib/services/accountantAssignments.service', () => ({
  accountantAssignmentsService: { listByScope: vi.fn(async () => []) },
}));
vi.mock('../../../../lib/services/policyVersions.service', () => ({
  policyVersionsService: { list: vi.fn(async () => []), propose: vi.fn() },
}));

const accounts: Account[] = [
  { id: 'a-icms', code: '1.1.7.01', name: 'ICMS a recuperar', nature: 'Asset', acceptsEntries: true },
  { id: 'a-sint', code: '1.1', name: 'Circulante (sintética)', nature: 'Asset', acceptsEntries: false },
  { id: 'a-desp', code: '4.1.1.01', name: 'Despesa', nature: 'Expense', acceptsEntries: true },
];

const view = (over: Partial<FiscalProfileView> = {}): FiscalProfileView => ({
  unitId: 'u1', regimeTributario: 'SIMPLES', icmsContribuinte: false, pisCofinsRegime: 'SIMPLES',
  pisCofinsCreditExcludesIcms: true, pisCofinsCreditIncludesIpi: false, pisCofinsCreditFromSimplesSupplier: false, pisCofinsCreditMonofasicoInsumo: true,
  icmsRecuperavelAccountId: null, pisCofinsRecuperavelAccountId: null, insumoExpenseAccountId: null, pisCofinsRetencaoConciliarAccountId: null, retencaoConciliarAccountId: null,
  pisCofinsRetidoCompensarAccountId: null, retencaoIrrfCompensarAccountId: null, retencaoCsllCompensarAccountId: null,
  issDeducaoAccountId: null, issRetidoTomadorAccountId: null,
  irpjDespesaAccountId: null, csllDespesaAccountId: null, irpjRecolherAccountId: null, csllRecolherAccountId: null,
  partnerAccountRef: null, codMun: '3550308', inscricaoMunicipal: null, cnae: null,
  dpsSerie: 7, nfeSerie: 1, nfceSerie: 1, regEspTrib: 0, regApTribSN: 1, issAliquotaBp: 200, issRetidoTomadorPj: false,
  pacoteFatoGerador: 'CONSUMO', pacoteCTribNac: null, pacoteCNBS: null,
  ibsCbsInformar: false, ibsCbsCst: null, ibsCbsClassTrib: null,
  pTotTribFedCent: null, pTotTribEstCent: null, pTotTribMunCent: null, pTotTribSNCent: 1550,
  emissaoForaDoMes: 'BLOQUEAR', d1fConfirmado: true,
  emissao: { completo: true, faltantes: [], pendingExternalValidation: [] }, updatedAt: '2026-10-05T00:00:00.000Z',
  ...over,
});

const wire = (fn: unknown) => JSON.parse(JSON.stringify((fn as { mock: { calls: unknown[][] } }).mock.calls[0][0]));

describe('FiscalProfilePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(view());
    vi.mocked(accountingService.getAccounts).mockResolvedValue({ accounts });
  });
  // Dreno: respostas em voo não podem aterrissar depois do teardown do jsdom.
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  const ready = async () => { render(<FiscalProfilePanel unitId="u1" />); await screen.findByRole('button', { name: 'Salvar perfil' }); };

  it('lê o perfil do unitId recebido e hidrata o formulário (série 7, BLOQUEAR, 15,50 %)', async () => {
    await ready();
    expect(fiscalProfileService.getUnitProfile).toHaveBeenCalledWith('u1');
    expect(screen.getByLabelText('Série da DPS')).toHaveValue('7');
    expect(screen.getByLabelText('Competência fora do mês')).toHaveValue('BLOQUEAR');
    expect(screen.getByLabelText('Simples Nacional')).toHaveValue('15,50');
    expect(screen.getByLabelText('Alíquota do ISS (%)')).toHaveValue('2,00');
  });

  it('SIMPLES desabilita icmsContribuinte e trava PIS/COFINS; PRESUMIDO esconde o Simples e mostra os três tributos', async () => {
    await ready();
    expect(screen.getByLabelText('Contribuinte de ICMS')).toBeDisabled();
    expect(screen.getByLabelText('Regime de PIS/COFINS')).toBeDisabled();
    expect(screen.getByLabelText('Simples Nacional', { selector: 'input' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Federal')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Regime tributário'), { target: { value: 'PRESUMIDO' } });
    expect(screen.queryByLabelText('Simples Nacional', { selector: 'input' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Federal')).toBeInTheDocument();
    expect(screen.getByLabelText('Estadual')).toBeInTheDocument();
    expect(screen.getByLabelText('Municipal')).toBeInTheDocument();
    expect(screen.getByLabelText('Contribuinte de ICMS')).toBeEnabled();
    // saiu de SIMPLES → obriga a escolher o regime de PIS/COFINS
    expect(screen.getByLabelText('Regime de PIS/COFINS')).toHaveValue('');
  });

  it('PUT sem mexer: o corpo leva série 7 e BLOQUEAR (a classe "default do Zod reseta o campo")', async () => {
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalledTimes(1));
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({
      unitId: 'u1', dpsSerie: 7, emissaoForaDoMes: 'BLOQUEAR', issAliquotaBp: 200, pTotTribSNCent: 1550, regApTribSN: 1,
    });
  });

  it('depois do PUT a tela usa a view devolvida (faltantes novos aparecem)', async () => {
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(
      view({ emissao: { completo: false, faltantes: ['codMun'], pendingExternalValidation: [] } }),
    );
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByText('Município do emitente (código IBGE)')).toBeInTheDocument();
  });

  it('perfil ausente (GET null): formulário em branco + aviso "nenhuma venda emite"; regime vazio barra o salvar', async () => {
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(null);
    await ready();
    expect(screen.getByRole('status')).toHaveTextContent(/nenhuma venda emite/);
    expect(screen.getByLabelText('Regime tributário')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha o regime tributário.');
    expect(fiscalProfileService.putUnitProfile).not.toHaveBeenCalled();
  });

  it('emissao: faltante conhecido sai pelo rótulo; frase desconhecida sai como veio; D1f pendente avisa', async () => {
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(
      view({ emissao: { completo: false, faltantes: ['codMun', 'regime MEI — emissão fora do escopo (opSimpNac=2)'], pendingExternalValidation: ['issAliquotaBp'] } }),
    );
    await ready();
    expect(screen.getByText('Perfil da unidade incompleto')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'O que falta' });
    expect(within(list).getByText('Município do emitente (código IBGE)')).toBeInTheDocument();
    expect(within(list).getByText('regime MEI — emissão fora do escopo (opSimpNac=2)')).toBeInTheDocument();
    expect(screen.getByText(/ainda não confirmados \(D1f\)/)).toHaveTextContent('issAliquotaBp');
  });

  it('emissao.avisos: cada aviso sai como veio, fora da lista de faltantes', async () => {
    const avisos = ['Simples Nacional: a NFS-e vai exigir o grupo IBS/CBS.', 'Segundo aviso.'];
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(
      view({ emissao: { completo: false, faltantes: ['codMun'], pendingExternalValidation: [], avisos } }),
    );
    await ready();
    const itens = within(screen.getByRole('list', { name: 'Avisos' })).getAllByRole('listitem');
    expect(itens.map((li) => li.textContent?.trim())).toEqual(avisos);
    expect(within(screen.getByRole('list', { name: 'O que falta' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('só aviso, sem faltante: o perfil segue completo e salvar continua liberado, sem mandar o aviso de volta', async () => {
    const comAviso = view({ emissao: { completo: true, faltantes: [], pendingExternalValidation: [], avisos: ['Aviso.'] } });
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(comAviso);
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    expect(screen.getByText('Perfil da unidade completo')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'O que falta' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar perfil' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    // a view devolvida pelo PUT não traz aviso: ele some
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Avisos' })).not.toBeInTheDocument());
    expect(JSON.stringify(wire(fiscalProfileService.putUnitProfile))).not.toContain('Aviso.');
  });

  it.each([['lista vazia', []], ['campo ausente (servidor antigo)', undefined]])('emissao.avisos com %s: nada aparece e o formulário abre', async (_caso, avisos) => {
    vi.mocked(fiscalProfileService.getUnitProfile).mockResolvedValue(
      view({ emissao: { completo: true, faltantes: [], pendingExternalValidation: [], avisos } }),
    );
    await ready();
    expect(screen.queryByRole('list', { name: 'Avisos' })).not.toBeInTheDocument();
    expect(screen.getByText('Perfil da unidade completo')).toBeInTheDocument();
  });

  it('o 409 do contador ativo (política versionada) aparece íntegro, sem esconder o formulário', async () => {
    vi.mocked(fiscalProfileService.putUnitProfile).mockRejectedValue({ status: 409, error: 'Há contador responsável ativo: proponha a mudança.' });
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Há contador responsável ativo: proponha a mudança.');
    expect(screen.getByLabelText('Série da DPS')).toHaveValue('7');
  });

  it('só contas folha de Ativo chegam aos selects; o valor da conta é o id', async () => {
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    const select = screen.getByLabelText('Conta de ICMS a recuperar');
    const labels = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(labels).toContain('1.1.7.01 — ICMS a recuperar');
    expect(labels).not.toContain('1.1 — Circulante (sintética)');
    expect(labels).not.toContain('4.1.1.01 — Despesa');
    fireEvent.change(select, { target: { value: 'a-icms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalled());
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({ icmsRecuperavelAccountId: 'a-icms' });
  });

  it('RETENCOES-FONTE item 24: as duas contas de retenções a conciliar são escolhidas na tela e vão no PUT', async () => {
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    fireEvent.change(screen.getByLabelText('Retenções de PIS/COFINS a conciliar'), { target: { value: 'a-icms' } });
    fireEvent.change(screen.getByLabelText('Retenções de IRRF, CSLL e INSS a conciliar'), { target: { value: 'a-icms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalled());
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({ pisCofinsRetencaoConciliarAccountId: 'a-icms', retencaoConciliarAccountId: 'a-icms' });
  });

  it('RETENCOES-FONTE item 31: as três contas de retido a compensar são escolhidas na tela, cada uma no seu campo, e vão no PUT', async () => {
    vi.mocked(accountingService.getAccounts).mockResolvedValue({
      accounts: ['a-pc', 'a-irrf', 'a-csll'].map((id) => ({ ...accounts[0], id, code: id, name: id })),
    });
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    fireEvent.change(screen.getByLabelText('PIS/COFINS retido a compensar'), { target: { value: 'a-pc' } });
    fireEvent.change(screen.getByLabelText('IRRF retido a compensar'), { target: { value: 'a-irrf' } });
    fireEvent.change(screen.getByLabelText('CSLL retida a compensar'), { target: { value: 'a-csll' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalled());
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({
      pisCofinsRetidoCompensarAccountId: 'a-pc', retencaoIrrfCompensarAccountId: 'a-irrf', retencaoCsllCompensarAccountId: 'a-csll',
    });
  });

  it('RETENCOES-FONTE item 25: a dedução do ISS só oferece conta de receita, o a receber só ativo, e as duas vão no PUT', async () => {
    vi.mocked(accountingService.getAccounts).mockResolvedValue({
      accounts: [...accounts, { id: 'a-iss', code: '3.6.99', name: 'ISS sobre serviços', nature: 'Revenue', acceptsEntries: true }],
    });
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view());
    await ready();
    const deducao = screen.getByLabelText('ISS sobre serviços (dedução da receita)');
    const receber = screen.getByLabelText('ISS retido a receber do tomador');
    const opcoes = (el: HTMLElement) => Array.from((el as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    expect(opcoes(deducao)).toEqual(['a-iss']);
    expect(opcoes(receber)).toEqual(['a-icms']);
    fireEvent.change(deducao, { target: { value: 'a-iss' } });
    fireEvent.change(receber, { target: { value: 'a-icms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalled());
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({ issDeducaoAccountId: 'a-iss', issRetidoTomadorAccountId: 'a-icms' });
  });

  it('ISS retido pelo tomador PJ marcado → aviso do que muda na nota e das contas a informar', async () => {
    await ready();
    expect(screen.queryByText(/a nota para cliente com CNPJ sai com ISS retido/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('ISS retido pelo tomador pessoa jurídica'));
    expect(screen.getByText(/a nota para cliente com CNPJ sai com ISS retido/)).toBeInTheDocument();
  });

  it('troca de unidade com resposta atrasada: a unidade antiga NÃO preenche o formulário nem vai no PUT da nova (review A1)', async () => {
    let resolveA!: (v: FiscalProfileView) => void;
    vi.mocked(fiscalProfileService.getUnitProfile).mockImplementation((id: string) =>
      id === 'uA' ? new Promise<FiscalProfileView>((r) => { resolveA = r; }) : Promise.resolve(view({ unitId: 'uB', dpsSerie: 2 })),
    );
    vi.mocked(fiscalProfileService.putUnitProfile).mockResolvedValue(view({ unitId: 'uB', dpsSerie: 2 }));
    const { rerender } = render(<FiscalProfilePanel unitId="uA" />);
    rerender(<FiscalProfilePanel unitId="uB" />);
    await waitFor(() => expect(screen.getByLabelText('Série da DPS')).toHaveValue('2'));
    resolveA(view({ unitId: 'uA', dpsSerie: 99 })); // chega DEPOIS da resposta de uB
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByLabelText('Série da DPS')).toHaveValue('2');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(fiscalProfileService.putUnitProfile).toHaveBeenCalledTimes(1));
    expect(wire(fiscalProfileService.putUnitProfile)).toMatchObject({ unitId: 'uB', dpsSerie: 2 });
  });

  it('IPI no crédito de PIS/COFINS fica desmarcado e desabilitado (regra fixa do DTO)', async () => {
    await ready();
    const ipi = screen.getByLabelText(/inclui o IPI/);
    expect(ipi).toBeDisabled();
    expect(ipi).not.toBeChecked();
  });
});
