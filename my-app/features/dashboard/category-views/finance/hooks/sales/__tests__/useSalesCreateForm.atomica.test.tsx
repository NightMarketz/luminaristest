import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Shim obrigatório (jsx "preserve" + runtime clássico) — nunca em código de produção.
(globalThis as unknown as { React: typeof React }).React = React;

const post = vi.fn();
const createRecord = vi.fn();
const updateRecord = vi.fn();
vi.mock('@/lib/api/api-client', () => ({ apiClient: { post: (...a: unknown[]) => post(...a) } }));
vi.mock('@/lib/services/dynamic-table.service', () => ({
    DynamicTableService: { createRecord: (...a: unknown[]) => createRecord(...a), updateRecord: (...a: unknown[]) => updateRecord(...a) },
}));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import { useSalesCreateForm } from '../useSalesCreateForm';

/** L-20261222-123136-84e1 — a "Nova venda" não pode deixar rascunho nem criar segunda venda. */
function open() {
    const view = renderHook(() => useSalesCreateForm());
    act(() => {
        view.result.current.setUnitId('u1');
        view.result.current.setCustomerId('c1');
        view.result.current.addItem();
    });
    act(() => view.result.current.updateItem(view.result.current.state.items[0].id, { productId: 'p1', unitPrice: 50 }));
    return view;
}
type View = ReturnType<typeof open>;
const submit = async (view: View, finalize: boolean, proof?: (id: string) => Promise<void>) => {
    let out: { id?: string; error?: string } = {};
    await act(async () => {
        out = await view.result.current.submit('t-sales', 't-items', finalize, proof).then((id) => ({ id }), (e: Error) => ({ error: e.message }));
    });
    return out;
};
/** Recusa do servidor (4xx): a resposta chegou, nada foi gravado. */
const refused = (message: string) => Object.assign(new Error(message), { status: 400 });
const created = { success: true, data: { id: 'sale-1' } };

describe('useSalesCreateForm — venda atômica', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        post.mockResolvedValue(created);
        updateRecord.mockResolvedValue(created);
        createRecord.mockResolvedValue(created);
    });

    it('finalizar é UMA requisição: nada de gravar venda, item e finalização em separado', async () => {
        const view = open();
        expect(await submit(view, true)).toEqual({ id: 'sale-1' });
        expect(createRecord).not.toHaveBeenCalled();
        expect(updateRecord).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][0]).toBe('/sales');
        expect(post.mock.calls[0][1]).toMatchObject({ salesTableId: 't-sales', saleItemsTableId: 't-items', finalize: true, sale: { status: 'Draft' }, items: [{ productId: 'p1' }] });
    });

    it('dois cliques seguidos gravam uma venda só', async () => {
        const view = open();
        await act(async () => {
            const a = view.result.current.submit('t-sales', 't-items', true);
            const b = view.result.current.submit('t-sales', 't-items', true);
            await Promise.all([a, b]);
        });
        expect(post).toHaveBeenCalledTimes(1);
    });

    it('com aceite: a finalização falhou e o clique seguinte reaproveita a venda (sem 2º POST nem 2º aceite)', async () => {
        updateRecord.mockRejectedValueOnce(new Error('Failed to fetch'));
        const proof = vi.fn(async () => undefined);
        const view = open();
        act(() => view.result.current.setDiscount(10));
        expect((await submit(view, true, proof)).error).toContain('não deu para confirmar se foi finalizada');
        act(() => view.result.current.setDiscount(0));
        expect(await submit(view, true, proof)).toEqual({ id: 'sale-1' });
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][1]).toMatchObject({ finalize: false });
        expect(proof).toHaveBeenCalledTimes(1);
        expect(updateRecord).toHaveBeenCalledTimes(2);
        expect(updateRecord.mock.calls[1].slice(0, 2)).toEqual(['t-sales', 'sale-1']);
        expect(updateRecord.mock.calls[1][2]).toMatchObject({ data: { status: 'Finalized', discountAmount: 0 } });
    });

    it('com aceite: item mudado depois da venda gravada → recusa, sem segunda venda nem finalização', async () => {
        updateRecord.mockRejectedValueOnce(refused('falhou'));
        const view = open();
        await submit(view, true, async () => undefined);
        act(() => view.result.current.updateItem(view.result.current.state.items[0].id, { quantity: 2 }));
        expect((await submit(view, true, async () => undefined)).error).toContain('já foi gravada como rascunho');
        expect(post).toHaveBeenCalledTimes(1);
        expect(updateRecord).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['o cliente', (v: View) => v.result.current.setCustomerId('c2')],
        ['a data', (v: View) => v.result.current.setDate('2026-01-02')],
    ])('com aceite: mudar %s depois do aceite → recusa, sem segunda venda nem finalização', async (_campo, change) => {
        updateRecord.mockRejectedValueOnce(refused('sem estoque'));
        const view = open();
        await submit(view, true, async () => undefined);
        act(() => change(view));
        expect((await submit(view, true, async () => undefined)).error).toContain('já foi gravada como rascunho');
        expect(post).toHaveBeenCalledTimes(1);
        expect(updateRecord).toHaveBeenCalledTimes(1);
    });

    it('com aceite: observação e desconto apagados vão limpos; o que não foi apagado segue como está', async () => {
        updateRecord.mockRejectedValueOnce(new Error('Failed to fetch'));
        const view = open();
        act(() => {
            view.result.current.setNotes('obs');
            view.result.current.setDiscount(10);
            view.result.current.setPaymentMethod('Pix');
        });
        await submit(view, true, async () => undefined);
        act(() => {
            view.result.current.setNotes('');
            view.result.current.setDiscount(0);
        });
        await submit(view, true, async () => undefined);
        const sent = JSON.parse(JSON.stringify((updateRecord.mock.calls[1][2] as { data: unknown }).data));
        expect(sent).toMatchObject({ discountAmount: 0, paymentMethod: 'Pix', customerId: 'c1' });
        expect(sent.notes ?? null).toBeNull();
        expect(sent).toHaveProperty('notes');
        expect(sent).not.toHaveProperty('dueDate');
    });

    // L-20261223-045508-bf35: o servidor gravou e a resposta se perdeu.
    const keys = () => post.mock.calls.map((c) => (c[1] as { attemptKey: string }).attemptKey);

    it.each([
        ['finalizar', true, undefined],
        ['rascunho', false, undefined],
        ['com aceite', true, async () => undefined],
    ])('resposta perdida (%s): o novo clique repete o código; a venda seguinte leva outro', async (_caso, finalize, proof) => {
        post.mockRejectedValueOnce(new Error('Failed to fetch')).mockRejectedValueOnce(new Error('Failed to fetch'));
        const view = open();
        for (let i = 0; i < 4; i++) await submit(view, finalize, proof);
        const [a, b, c, d] = keys();
        expect(a).toMatch(/^[0-9a-f]{32}$/);
        expect([b, c]).toEqual([a, a]);
        expect(d).not.toBe(a);
    });

    it.each([
        ['sem resposta', new Error('Failed to fetch')],
        ['5xx', Object.assign(new Error('Erro 502'), { status: 502 })],
        ['2xx ilegível', Object.assign(new Error('Resposta inválida do servidor.'), { status: 201 })],
    ])('criação sem confirmação (%s): orienta a repetir ali mesmo ou conferir a lista', async (_caso, err) => {
        post.mockRejectedValueOnce(err);
        const view = open();
        const { error } = await submit(view, true);
        expect(error).toMatch(/Tente de novo aqui mesmo.*não sai em dobro.*espere alguns segundos e atualize a lista de vendas antes de criar outra/);
        expect(view.result.current.state.error).toBe(error);
    });

    it('recusa do servidor na criação aparece como veio', async () => {
        post.mockRejectedValueOnce(refused('Estoque insuficiente.'));
        expect((await submit(open(), true)).error).toBe('Estoque insuficiente.');
    });

    it('com aceite: recusa conhecida da finalização diz que ficou rascunho, com o motivo', async () => {
        updateRecord.mockRejectedValueOnce(refused('Estoque insuficiente.'));
        expect((await submit(open(), true, async () => undefined)).error).toBe('A venda foi gravada como rascunho e NÃO foi finalizada: Estoque insuficiente.');
    });

    it.each([
        ['o servidor recusa por já estar finalizada', () => undefined, 2],
        ['os itens mudaram', (v: View) => v.result.current.updateItem(v.result.current.state.items[0].id, { quantity: 2 }), 1],
    ])('com aceite: resposta da finalização perdida e, na repetição, %s → não diz que é rascunho nem sugere outra venda', async (_caso, change, puts) => {
        updateRecord.mockRejectedValueOnce(new Error('Failed to fetch'))
            .mockRejectedValueOnce(refused('Finalized, cancelled or returned sales cannot be edited.'));
        const view = open();
        expect((await submit(view, true, async () => undefined)).error).toContain('Não crie outra venda');
        act(() => { change(view); });
        const { error } = await submit(view, true, async () => undefined);
        expect(error).toMatch(/pode ter sido finalizada.*Confira a lista de vendas.*Não crie outra venda/);
        expect(error).not.toContain('NÃO foi finalizada');
        expect(post).toHaveBeenCalledTimes(1);
        expect(updateRecord).toHaveBeenCalledTimes(puts);
    });

    it('recomeçar o formulário troca o código', async () => {
        post.mockRejectedValueOnce(new Error('Failed to fetch'));
        const view = open();
        await submit(view, true);
        act(() => view.result.current.reset());
        await submit(view, true);
        expect(new Set(keys()).size).toBe(2);
    });
});

/** L-20261203-064442-0c81: o corpo real leva TODOS os itens, na ordem. */
describe('useSalesCreateForm — corpo da venda com vários itens', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        post.mockResolvedValue(created);
    });

    it('os dois itens vão no mesmo pedido', async () => {
        const view = open();
        act(() => view.result.current.addItem());
        act(() => view.result.current.updateItem(view.result.current.state.items[1].id, { productId: 'p2', unitPrice: 30 }));
        await submit(view, true);
        const { items } = post.mock.calls[0][1] as { items: Array<{ productId?: string }> };
        expect(items.map((i) => i.productId)).toEqual(['p1', 'p2']);
    });
});
