
import type { CreateStockAdjustmentInput } from '@/types/contracts/accounting/StockAdjustmentDto.gen';
import type { accountingService } from '@/lib/services/accounting.service';
import type { inventoryValuedService } from '@/lib/services/inventoryValued.service';
import { ApiClient } from '../utils/ApiClient';
import { DataGenerator } from '../utils/DataGenerator';

type SeedRow = { id: string; data?: Record<string, unknown> };
export type SeedStockProduct = { id: string; initialStock: number; salePrice?: number; usageType?: string };

/** Chamadas de contabilidade e estoque valorado; quem as liga é o `useDevSeed`. */
export type SeedOpeningDeps = {
    listPeriods: typeof accountingService.listPeriods;
    seedYear: typeof accountingService.seedYear;
    openPeriod: typeof accountingService.openPeriod;
    createAdjustment: typeof inventoryValuedService.createAdjustment;
};

export class SeedInventory {
    private api: ApiClient;
    private gen: DataGenerator;
    private deps: SeedOpeningDeps;

    constructor(api: ApiClient, gen: DataGenerator, deps: SeedOpeningDeps) {
        this.api = api;
        this.gen = gen;
        this.deps = deps;
    }

    async seedProductUnits(productUnitsId: string, products: Array<string | { id: string }>, units: string[]) {
        console.log('[SeedInventory] Syncing Product Units...');

        // Wait for auto-creation plugins to settle (essential race condition mitigation)
        await new Promise(r => setTimeout(r, 1500));

        const existing = await this.api.getRows(productUnitsId);

        for (const prod of products) {
            const prodId = typeof prod === 'string' ? prod : prod.id;
            for (const uId of units) {
                let entry = existing.find((e) =>
                    String((e as SeedRow).data?.productId) === String(prodId) &&
                    String((e as SeedRow).data?.unitId) === String(uId)
                ) as SeedRow | undefined;

                if (!entry) {
                    // If plugin didn't create it, we create it manually
                    const id = await this.api.postRow(productUnitsId, {
                        productId: prodId,
                        unitId: uId,
                        stock: 0,
                        reserved: 0
                    }, 'Product Units');
                    entry = { id, data: { productId: prodId, unitId: uId, stock: 0, reserved: 0 } };
                }
            }
        }
    }

    /**
     * Estoque de partida (EV-24). Produto de venda entra pela carga inicial valorada (um documento por unidade): o servidor
     * recusa a entrada manual dele. Produto de uso interno segue pela movimentação.
     */
    async seedStockMovements(
        stockMovementsId: string,
        productUnitsId: string,
        products: SeedStockProduct[],
        units: string[],
        supplierId: string
    ): Promise<void> {
        console.log('[SeedInventory] seeding Initial Stock...');
        const saleProducts = products.filter((p) => p.usageType !== 'Internal Use');
        const internalProducts = products.filter((p) => p.usageType === 'Internal Use');

        // 1. Carga inicial + movimentos de uso interno
        for (const uId of units) {
            const stockOf = await this.stockByProduct(productUnitsId, uId);
            if (saleProducts.some((p) => !stockOf.get(p.id))) await this.loadOpeningStock(uId, saleProducts);

            for (const prod of internalProducts) {
                if ((stockOf.get(prod.id) ?? 0) >= prod.initialStock) continue;
                await this.api.postRow(stockMovementsId, {
                    productId: prod.id,
                    unitId: uId,
                    type: 'In',
                    quantity: prod.initialStock,
                    date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
                    // INV F-41.1: o servidor recusa compra manual (entra pelo Contas a Pagar); estoque inicial do seed é ajuste.
                    reason: 'Adjustment',
                    sourceType: 'SEED',
                    cost: this.gen.randomInt(500, 5000), // Total cost for batch
                    supplierId
                }, 'Stock Movements');
            }
        }

        // 2. Update salePrice for all Product Units
        console.log('[SeedInventory] Updating Sale Prices...');
        for (const prod of products) {
            if (prod.salePrice) {
                type SeedRow3 = { id: string; data?: Record<string, unknown> };
                const allUnits = await this.api.getRows(productUnitsId);
                for (const uId of units) {
                    const entry = allUnits.find((u) => (u as SeedRow3).data?.productId === prod.id && (u as SeedRow3).data?.unitId === uId) as SeedRow3 | undefined;
                    if (entry && Number(entry.data?.salePrice || 0) !== prod.salePrice) {
                        // Só o preço: `stock`, `reserved`, produto e unidade são somente leitura e derrubam o PUT.
                        await this.api.putRow(productUnitsId, entry.id, { salePrice: prod.salePrice }, 'Product Units');
                    }
                }
            }
        }

        // 3. Conferência (só leitura: o saldo não se conserta por fora da carga)
        for (const uId of units) {
            const stockOf = await this.stockByProduct(productUnitsId, uId);
            const empty = products.filter((p) => !stockOf.get(p.id));
            if (empty.length > 0) throw new Error(`[SeedInventory] Sem estoque na unidade ${uId}: ${empty.map((p) => p.id).join(', ')}`);
        }
    }

    private async stockByProduct(productUnitsId: string, unitId: string): Promise<Map<string, number>> {
        const rows = (await this.api.getRows(productUnitsId)) as SeedRow[];
        return new Map(
            rows.filter((r) => r.data?.unitId === unitId).map((r) => [String(r.data?.productId), Number(r.data?.stock ?? 0)])
        );
    }

    /** A carga lança no razão na data de hoje: o mês precisa estar aberto, e a unidade recém-criada não tem período. */
    private async openCurrentPeriod(unitId: string, year: number, month: number): Promise<void> {
        let periods = await this.deps.listPeriods(unitId, year);
        if (periods.length === 0) periods = await this.deps.seedYear(unitId, year);
        const period = periods.find((p) => p.month === month);
        if (period && period.status !== 'OPEN') await this.deps.openPeriod(period.id, unitId);
    }

    /** Quantidade e custo são fixos por posição e a chave é fixa por unidade: rodar de novo repete o mesmo documento. */
    private async loadOpeningStock(unitId: string, products: SeedStockProduct[]): Promise<void> {
        const today = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        await this.openCurrentPeriod(unitId, today.getFullYear(), today.getMonth() + 1);

        const adjustment = await this.deps.createAdjustment({
            unitId,
            clientKey: await seedUuid(`seed-opening:${unitId}`),
            kind: 'OPENING',
            occurredOn: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
            note: 'Seed de desenvolvimento',
            // O catálogo do seed nunca é vazio; o contrato pede ao menos uma linha.
            lines: products.map((p, i) => ({ productRef: p.id, qty: p.initialStock, unitCostCents: 1000 + i * 250 })) as CreateStockAdjustmentInput['lines'],
        });
        if (adjustment.status !== 'APPLIED') {
            throw new Error(`[SeedInventory] Carga inicial parada (${adjustment.status}): ${adjustment.blockedReason ?? ''}`);
        }
    }
}

/** UUID estável a partir de um texto: a `clientKey` do ajuste precisa ser uuid e a mesma a cada execução. */
async function seedUuid(seed: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
