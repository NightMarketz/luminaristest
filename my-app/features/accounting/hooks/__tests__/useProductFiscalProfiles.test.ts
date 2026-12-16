import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useProductFiscalProfiles } from '../useProductFiscalProfiles';
import { productFiscalProfileService, type ProductFiscalProfileView } from '../../../../lib/services/productFiscalProfile.service';
import { loadProductOptions } from '../../lib/loadProductOptions';

/** EN-21: perfil e código são duas gravações; a segunda pode falhar sozinha e tem de poder ser repetida. */
vi.mock('../../../../lib/services/productFiscalProfile.service', () => ({
  productFiscalProfileService: { list: vi.fn(), put: vi.fn(), getBr: vi.fn(), putBr: vi.fn() },
}));
vi.mock('../../lib/loadProductOptions', () => ({ loadProductOptions: vi.fn() }));

const svc = vi.mocked(productFiscalProfileService);
const shampoo = { id: 'p1', name: 'Shampoo' };
const pente = { id: 'p2', name: 'Pente' };
const view = (over: Partial<ProductFiscalProfileView> = {}): ProductFiscalProfileView => ({
  productRef: 'p1', ncm: '33051000', cest: '2001900', origem: 0, cfopPadrao: '5102', csosn: '102', cstIcms: null, uCom: 'UN',
  cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null,
  updatedAt: '2026-12-16T00:00:00.000Z', ...over,
});
const br = (cAtivSN: string | null, productRef = 'p1') => ({ productRef, cAtivSN, updatedAt: null });

async function opened(product = shampoo) {
  const h = renderHook(({ unitId }) => useProductFiscalProfiles(unitId), { initialProps: { unitId: 'u1' } });
  await waitFor(() => expect(h.result.current.loading).toBe(false));
  act(() => h.result.current.open(product));
  await waitFor(() => expect(h.result.current.editor?.codeStatus).not.toBe('loading'));
  return h;
}

describe('useProductFiscalProfiles', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(loadProductOptions).mockResolvedValue([shampoo, pente]);
    svc.list.mockResolvedValue([view()]);
    svc.getBr.mockResolvedValue(br(null));
    svc.put.mockImplementation(async (productRef, { unitId: _u, ...b }) => view({ productRef, ncm: b.ncm, cfopPadrao: b.cfopPadrao }));
    svc.putBr.mockImplementation(async (ref, b) => br(b.cAtivSN, ref));
  });

  it('só o código mudou ⇒ grava só o código', async () => {
    const { result } = await opened();
    act(() => result.current.setCode('02'));
    await act(() => result.current.save());
    expect(svc.put).not.toHaveBeenCalled();
    expect(svc.putBr).toHaveBeenCalledWith('p1', { unitId: 'u1', cAtivSN: '02' });
    expect(result.current.editor).toBeNull();
  });

  it('limpar o código envia null; nada mudou ⇒ nenhuma gravação', async () => {
    svc.getBr.mockResolvedValue(br('01'));
    const { result } = await opened();
    expect(result.current.editor?.code).toBe('01');
    act(() => result.current.setCode(''));
    await act(() => result.current.save());
    expect(svc.putBr).toHaveBeenCalledWith('p1', { unitId: 'u1', cAtivSN: null });

    svc.putBr.mockClear();
    act(() => result.current.open(shampoo));
    await waitFor(() => expect(result.current.editor?.codeStatus).toBe('ready'));
    await act(() => result.current.save());
    expect(svc.put).not.toHaveBeenCalled();
    expect(svc.putBr).not.toHaveBeenCalled();
  });

  it('gravação parcial: o perfil salva, o código falha, e repetir chama só o código', async () => {
    svc.putBr.mockRejectedValueOnce({ status: 500, error: 'Falha no servidor.' });
    const { result } = await opened();
    act(() => { result.current.setField('cfopPadrao', '5405'); result.current.setCode('01'); });
    await act(() => result.current.save());
    expect(result.current.editor?.error).toMatch(/perfil fiscal foi salvo, mas o código de atividade não.*Falha no servidor\./);
    expect(result.current.editor?.code).toBe('01');
    expect(result.current.profiles.p1.cfopPadrao).toBe('5405');

    await act(() => result.current.save());
    expect(svc.put).toHaveBeenCalledTimes(1);
    expect(svc.putBr).toHaveBeenCalledTimes(2);
    expect(result.current.editor).toBeNull();
  });

  it('falha no perfil ⇒ o código nem é tentado', async () => {
    svc.put.mockRejectedValue({ status: 400, error: 'ncm inválido' });
    const { result } = await opened();
    act(() => { result.current.setField('ncm', '1'); result.current.setCode('01'); });
    await act(() => result.current.save());
    expect(svc.putBr).not.toHaveBeenCalled();
    expect(result.current.editor?.error).toContain('ncm inválido');
    expect(result.current.readOnly).toBe(false);
  });

  it('produto sem perfil: não lê o código; depois de criar, lê e libera', async () => {
    const { result } = await opened(pente);
    expect(result.current.editor?.codeStatus).toBe('no-profile');
    expect(svc.getBr).not.toHaveBeenCalled();
    await act(() => result.current.save());
    expect(svc.put).not.toHaveBeenCalled(); // obrigatórios vazios
    expect(result.current.editor?.error).toContain('obrigatórios');

    const campos = { ncm: '9615.11.00', origem: '0', cfopPadrao: '5102', uCom: 'UN', cEan: 'sem gtin', cstPis: '49', cstCofins: '49' } as const;
    act(() => (Object.keys(campos) as (keyof typeof campos)[]).forEach((k) => result.current.setField(k, campos[k])));
    await act(() => result.current.save());
    expect(svc.put).toHaveBeenCalledWith('p2', {
      unitId: 'u1', ncm: '96151100', cest: null, origem: 0, cfopPadrao: '5102', csosn: null, cstIcms: null, uCom: 'UN',
      cEan: 'SEM GTIN', cstPis: '49', cstCofins: '49', ibsCbsCst: null, ibsCbsClassTrib: null, xProd: null,
    });
    expect(svc.putBr).not.toHaveBeenCalled();
    expect(result.current.editor).toMatchObject({ codeStatus: 'ready', justCreated: true, code: '', error: null });
  });

  it('403 ao gravar tranca a edição', async () => {
    svc.putBr.mockRejectedValue({ status: 403, error: 'Sem permissão.' });
    const { result } = await opened();
    act(() => result.current.setCode('01'));
    await act(() => result.current.save());
    expect(result.current.readOnly).toBe(true);
    await act(() => result.current.save());
    expect(svc.putBr).toHaveBeenCalledTimes(1);
  });

  it('código não lido não é gravado por cima; tentar de novo lê', async () => {
    svc.getBr.mockRejectedValueOnce({ status: 500 }).mockResolvedValue(br('03'));
    const { result } = await opened();
    expect(result.current.editor?.codeStatus).toBe('error');
    act(() => result.current.retryCode());
    await waitFor(() => expect(result.current.editor).toMatchObject({ codeStatus: 'ready', code: '03' }));
  });

  it('resposta atrasada de outro produto ou unidade é descartada', async () => {
    svc.list.mockResolvedValue([view(), view({ productRef: 'p2' })]);
    let late!: (v: ReturnType<typeof br>) => void;
    svc.getBr.mockImplementation((ref) => (ref === 'p1' ? new Promise((r) => { late = r; }) : Promise.resolve(br('02', 'p2'))));
    const h = renderHook(({ unitId }) => useProductFiscalProfiles(unitId), { initialProps: { unitId: 'u1' } });
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    act(() => h.result.current.open(shampoo));
    act(() => h.result.current.open(pente));
    await waitFor(() => expect(h.result.current.editor?.code).toBe('02'));
    await act(async () => late(br('01')));
    expect(h.result.current.editor).toMatchObject({ product: pente, code: '02' });
    h.rerender({ unitId: 'u2' });
    expect(h.result.current.editor).toBeNull();
    await waitFor(() => expect(svc.list).toHaveBeenLastCalledWith('u2'));
  });
});
