import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';
import { useSalesCreateForm } from '../useSalesCreateForm';
import { FinanceService } from '../../../services/FinanceService';
import { salesService } from '@/lib/services/sales.service';

/**
 * Teste-guarda INV F-40.2 (tela): "Finalizar Venda" criava o cabeçalho já `Finalized` e só depois os itens — que o servidor
 * recusa para venda finalizada. Decisão do dono (questionário 2026-11-10, Q-11): a criação só aceita rascunho; a tela cria o
 * rascunho, cria os itens e finaliza por atualização.
 */
vi.mock('../../../services/FinanceService', async (original) => ({
    ...(await original<typeof import('../../../services/FinanceService')>()),
    FinanceService: { updateSale: vi.fn(async () => ({})) },
}));
vi.mock('@/lib/services/sales.service', async (original) => ({
    ...(await original<typeof import('@/lib/services/sales.service')>()),
    salesService: { createSale: vi.fn(async () => ({ id: 'sale-1', data: {} })) },
}));

describe('useSalesCreateForm — finalizar (INV F-40.2)', () => {
    afterEach(() => cleanup());

    // L-20261222-123136-84e1: a ordem rascunho → itens → finalizar passou para o servidor, numa transação só
    // (guarda em SaleCreationService.integration.test.ts). A tela manda `Draft` e o pedido de finalizar.
    it('INV F-40.2: finalize manda a venda em Draft e pede a finalização na mesma requisição', async () => {
        const { result } = renderHook(() => useSalesCreateForm());
        act(() => {
            result.current.setUnitId('u1');
            result.current.setCustomerId('c1');
            result.current.addItem();
        });
        const id = result.current.state.items[0].id;
        act(() => result.current.updateItem(id, { productId: 'p1', quantity: 2, unitPrice: 10 }));

        await act(async () => { await result.current.submit('sales-t', 'items-t', true); });

        const [body] = vi.mocked(salesService.createSale).mock.calls.at(-1)!;
        expect(body.sale.status).toBe('Draft');
        expect(body.finalize).toBe(true);
        expect(FinanceService.updateSale).not.toHaveBeenCalled();
    });
});
