'use client';

/**
 * useSalesCreateForm Hook - Gerencia o estado do modal Nova Venda
 *
 * @description
 * Hook principal para gerenciar todo o estado e lógica do modal Nova Venda.
 * Inclui gerenciamento de items, cálculos e submissão.
 */

import { useState, useCallback, useMemo, useRef } from 'react';
import type { NewSaleItem, SalesCreateFormState, SaleData, SaleVariant } from '../../types';
import { salesService, type CreateSalePayload } from '@/lib/services/sales.service';
import { FinanceService, toSaleItemPayload } from '../../services/FinanceService';
import {
    saleLinesSubtotal,
    isAboveCatalog,
    packageSaleIssue,
    type PackageCatalog,
    type PackageSaleIssue,
} from '../../utils/packageSale';
import { scopeToday } from '../../../../shared/utils/formatters';

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface UseSalesCreateFormReturn {
    // State
    state: SalesCreateFormState;

    // Header setters
    setDate: (date: string) => void;
    setCustomerId: (id: string) => void;
    setUnitId: (id: string) => void;
    setNotes: (notes: string) => void;
    setSimpleCustomer: (simple: boolean) => void;
    setSimpleCustomerName: (name: string) => void;
    setPaymentMethod: (method: string) => void;
    setPaymentTermDays: (days: number) => void;
    setVariant: (variant: SaleVariant) => void;
    setDiscount: (amount: number) => void;

    // Item management
    addItem: () => void;
    removeItem: (tempId: string) => void;
    updateItem: (tempId: string, updates: Partial<NewSaleItem>) => void;

    // Computed values
    subtotal: number;
    totalAmount: number;
    itemCount: number;

    // Validation
    canSubmit: boolean;
    /** Impedimento da venda de pacote (null fora da variante `packages`) */
    packageIssue: PackageSaleIssue | null;

    // Submission
    /** Cria venda + itens e devolve o id da venda (o aceite da validade — FE-INCR-PACOTE-VALIDADE item 11 — precisa dele) */
    /**
     * `registerProof` (F-PP-6 a): com `finalize`, a venda nasce Rascunho e só vira Finalized se o callback resolver
     * (aceite gravado). Se rejeitar, a venda fica Rascunho e o submit resolve com o id (o callback já avisou o usuário).
     * Sem `finalize` ele roda depois de gravado o rascunho. Aceite já gravado não é chamado de novo.
     */
    submit: (salesTableId: string, saleItemsTableId: string, finalize?: boolean, registerProof?: (saleId: string) => Promise<void>) => Promise<string>;
    reset: () => void;
}

// ─────────────────────────────────────────────────────────────
// Initial State
// ─────────────────────────────────────────────────────────────

// A data da venda vira o dia do RECONHECIMENTO DE RECEITA na ponte contábil: `scopeToday()` (fuso do
// escopo), nunca `toISOString()` — das 21h às 23h59 BRT o dia UTC já é o de amanhã.

const createInitialState = (): SalesCreateFormState => ({
    date: scopeToday(),
    customerId: '',
    unitId: '',
    notes: '',
    simpleCustomer: false,
    simpleCustomerName: '',
    paymentMethod: '',
    paymentTermDays: 0,
    discountAmount: 0,
    variant: 'products',
    items: [],
    isSubmitting: false,
    error: null,
});

// ─────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────

export interface UseSalesCreateFormOptions {
    /** Índice do catálogo de pacotes (usePackageCatalog) — preço de referência da variante `packages` */
    packageCatalog?: PackageCatalog;
    /** A tabela de vendas tem o campo `aboveCatalogPrice` (F-FE-VP-1b) */
    canFlagAboveCatalog?: boolean;
}

const EMPTY_CATALOG: PackageCatalog = {};

/** Venda já gravada cuja finalização falhou (caminho com aceite): a nova tentativa a reaproveita. */
interface PendingSale {
    saleId: string;
    /** Unidade, variante e itens gravados — mudou, não há como reaproveitar (editar item é outra entrega). */
    itemsKey: string;
    /** Cliente e data que o aceite registrou. */
    proofKey: string;
    proven: boolean;
    /** A resposta de uma finalização se perdeu: a venda pode já estar finalizada. */
    maybeFinalized?: boolean;
    /** Cabeçalho gravado no rascunho: o que tinha valor e foi apagado depois precisa ir limpo no PUT. */
    sent: SaleData;
}

/**
 * O servidor junta o PUT ao rascunho e o JSON omite `undefined`: campo apagado entre as tentativas vai como `null`
 * (como no `DynamicForm`); o prazo vai 0 e leva junto o vencimento, que o `SalesPlugin` só recalcula com prazo > 0.
 */
function clearedFields(sent: SaleData, next: SaleData): Record<string, unknown> {
    const out: Record<string, unknown> = Object.fromEntries(
        Object.keys(sent).filter(k => sent[k] !== undefined && next[k] === undefined).map(k => [k, null]),
    );
    if ('paymentTermDays' in out) Object.assign(out, { paymentTermDays: 0, dueDate: null });
    return out;
}

/** Código da tentativa de venda. `randomUUID` só existe em HTTPS/localhost; `getRandomValues` existe sempre. */
function newAttemptKey(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

const SALE_UNCONFIRMED = 'Não deu para confirmar se a venda foi gravada. Tente de novo aqui mesmo, sem mudar nada: ela não sai em dobro. Se fechar esta janela, confira a lista de vendas antes de criar outra.';
const FINALIZE_UNCONFIRMED = 'A venda já está gravada, mas não deu para confirmar se foi finalizada. Tente de novo aqui mesmo ou confira a lista de vendas. Não crie outra venda.';
const MAYBE_FINALIZED = 'A venda já está gravada e pode ter sido finalizada na tentativa anterior. Confira a lista de vendas e, se ela ainda estiver como rascunho, finalize por lá. Não crie outra venda.';

/** Só um 4xx garante que nada foi gravado: sem `status` a resposta não chegou; 5xx ou 2xx ilegível pode vir depois da gravação. */
function isUnconfirmed(err: unknown): boolean {
    const status = (err as { status?: unknown } | null)?.status;
    return typeof status !== 'number' || status < 400 || status >= 500;
}

/**
 * Hook para gerenciar o modal Nova Venda
 */
export function useSalesCreateForm(options: UseSalesCreateFormOptions = {}): UseSalesCreateFormReturn {
    const packageCatalog = options.packageCatalog ?? EMPTY_CATALOG;
    const canFlagAboveCatalog = options.canFlagAboveCatalog ?? false;
    const [state, setState] = useState<SalesCreateFormState>(createInitialState);

    // Ref de snapshot — permite que submit leia o estado atual sem dependência estável quebrada
    const stateRef = useRef(state);
    stateRef.current = state;
    const catalogRef = useRef(packageCatalog);
    catalogRef.current = packageCatalog;
    const canFlagRef = useRef(canFlagAboveCatalog);
    canFlagRef.current = canFlagAboveCatalog;
    const pendingRef = useRef<PendingSale | null>(null);
    const inFlightRef = useRef<Promise<string> | null>(null);
    // Nasce na 1ª tentativa e só troca quando a venda termina ou o formulário recomeça: se a resposta se perde, o novo
    // clique repete o código e o servidor devolve a venda já gravada (L-20261223-045508-bf35).
    const attemptKeyRef = useRef<string | null>(null);

    // ─────────────────────────────────────────────────────────────
    // Header Setters
    // ─────────────────────────────────────────────────────────────

    const setDate = useCallback((date: string) => {
        setState(prev => ({ ...prev, date }));
    }, []);

    const setCustomerId = useCallback((customerId: string) => {
        setState(prev => ({ ...prev, customerId }));
    }, []);

    const setUnitId = useCallback((unitId: string) => {
        setState(prev => ({ ...prev, unitId }));
    }, []);

    const setNotes = useCallback((notes: string) => {
        setState(prev => ({ ...prev, notes }));
    }, []);

    const setSimpleCustomer = useCallback((simpleCustomer: boolean) => {
        setState(prev => {
            // Pacote exige cliente cadastrado: o saldo fica no nome dele (BRIEF item 5, V7)
            if (simpleCustomer && prev.variant === 'packages') return prev;
            return { ...prev, simpleCustomer, customerId: simpleCustomer ? '' : prev.customerId };
        });
    }, []);

    const setSimpleCustomerName = useCallback((simpleCustomerName: string) => {
        setState(prev => ({ ...prev, simpleCustomerName }));
    }, []);

    const setPaymentMethod = useCallback((paymentMethod: string) => {
        setState(prev => ({ ...prev, paymentMethod }));
    }, []);

    const setPaymentTermDays = useCallback((paymentTermDays: number) => {
        setState(prev => ({ ...prev, paymentTermDays }));
    }, []);

    const setDiscount = useCallback((discountAmount: number) => {
        setState(prev => ({ ...prev, discountAmount }));
    }, []);

    // Variant setter — clears items on change to enforce type homogeneity (backend rule).
    // Pacote desliga o cliente avulso (item 5).
    const setVariant = useCallback((variant: SaleVariant) => {
        setState(prev => ({
            ...prev,
            variant,
            items: [],
            ...(variant === 'packages' ? { simpleCustomer: false, simpleCustomerName: '' } : {}),
        }));
    }, []);

    // ─────────────────────────────────────────────────────────────
    // Item Management
    // ─────────────────────────────────────────────────────────────

    const addItem = useCallback(() => {
        setState(prev => {
            const itemType = prev.variant === 'services' ? 'Service' : prev.variant === 'packages' ? 'Package' : 'Product';
            const newItem: NewSaleItem = {
                id: `temp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                itemType,
                quantity: 1,
                unitPrice: 0,
            };
            return { ...prev, items: [...prev.items, newItem] };
        });
    }, []);

    const removeItem = useCallback((tempId: string) => {
        setState(prev => ({
            ...prev,
            items: prev.items.filter(item => item.id !== tempId),
        }));
    }, []);

    const updateItem = useCallback((tempId: string, updates: Partial<NewSaleItem>) => {
        setState(prev => ({
            ...prev,
            items: prev.items.map(item =>
                item.id === tempId ? { ...item, ...updates } : item
            ),
        }));
    }, []);

    // ─────────────────────────────────────────────────────────────
    // Computed Values
    // ─────────────────────────────────────────────────────────────

    const subtotal = useMemo(() => {
        return saleLinesSubtotal(state.items);
    }, [state.items]);

    const totalAmount = useMemo(
        () => Math.max(0, subtotal - (state.discountAmount || 0)),
        [subtotal, state.discountAmount]
    );

    const itemCount = useMemo(() => state.items.length, [state.items]);

    // ─────────────────────────────────────────────────────────────
    // Validation
    // ─────────────────────────────────────────────────────────────

    const packageIssue = useMemo(
        () => state.variant === 'packages'
            ? packageSaleIssue(state.items, state.customerId, packageCatalog, canFlagAboveCatalog)
            : null,
        [state.variant, state.items, state.customerId, packageCatalog, canFlagAboveCatalog]
    );

    const canSubmit = useMemo(() => {
        if (!state.unitId) return false;
        if (!state.simpleCustomer && !state.customerId) return false;
        if (state.items.length === 0) return false;
        if (packageIssue) return false;
        const idField = state.variant === 'services' ? 'serviceId' : state.variant === 'packages' ? 'packageId' : 'productId';
        return state.items.every(item => {
            if (!item[idField]) return false;
            if (Number(item.unitPrice || 0) <= 0) return false;
            return true;
        });
    }, [state.unitId, state.simpleCustomer, state.customerId, state.items, state.variant, packageIssue]);

    // ─────────────────────────────────────────────────────────────
    // Submission — useRef snapshot pattern: deps vazios, referência estável
    // ─────────────────────────────────────────────────────────────

    const save = useCallback(async (
        salesTableId: string,
        saleItemsTableId: string,
        finalize: boolean,
        registerProof?: (saleId: string) => Promise<void>
    ): Promise<string> => {
        const s = stateRef.current;

        // Recompute totals from snapshot to avoid stale closure on subtotal/totalAmount
        const sub = saleLinesSubtotal(s.items);
        const total = Math.max(0, sub - (s.discountAmount || 0));
        // F-FE-VP-1b: flag na venda, sem guardar o preço do catálogo. Só vai quando a tabela tem o
        // campo (`canFlagAboveCatalog`); sem ele, a venda acima já foi barrada por `packageIssue`.
        const aboveCatalog = s.variant === 'packages' && s.items.some(i => isAboveCatalog(i, catalogRef.current));

        setState(prev => ({ ...prev, isSubmitting: true, error: null }));

        try {
            const saleData: SaleData = {
                date: s.date,
                customerId: s.simpleCustomer ? undefined : (s.customerId || undefined),
                simpleCustomer: s.simpleCustomer,
                simpleCustomerName: s.simpleCustomer ? s.simpleCustomerName : undefined,
                unitId: s.unitId || undefined,
                // INV F-40.2 (Q-11): a venda nasce rascunho; o finalizar é por atualização, depois dos itens.
                status: 'Draft',
                paymentStatus: 'Pending',
                subtotal: sub,
                totalAmount: total,
                discountAmount: s.discountAmount > 0 ? s.discountAmount : undefined,
                paymentMethod: s.paymentMethod || undefined,
                paymentTermDays: s.paymentTermDays || undefined,
                notes: s.notes || undefined,
                ...(s.variant === 'packages' && canFlagRef.current ? { aboveCatalogPrice: aboveCatalog } : {}),
            };

            const itemsKey = JSON.stringify([s.unitId, s.variant, s.items]);
            const proofKey = JSON.stringify([s.customerId, s.date]);
            const retry = pendingRef.current;
            let pending = retry;
            if (!pending) {
                // Sem aceite, venda + itens + finalização vão juntos: ou grava tudo, ou nada.
                const atomic = finalize && !registerProof;
                const { id: saleId } = await salesService.createSale({
                    attemptKey: (attemptKeyRef.current ??= newAttemptKey()),
                    salesTableId,
                    saleItemsTableId,
                    sale: saleData,
                    // O tipo gerado é tupla não-vazia (`.min(1)`); `canSubmit` da tela garante, e o servidor recusa lista vazia.
                    items: s.items.map(item => toSaleItemPayload(undefined, item)) as CreateSalePayload['items'],
                    finalize: atomic,
                }).catch((err: unknown) => { throw isUnconfirmed(err) ? new Error(SALE_UNCONFIRMED) : err; });
                // Rascunho com validade: o aceite vem depois da venda; a falha só avisa (o modal faz o aviso).
                if (!finalize && registerProof) await registerProof(saleId).catch(() => undefined);
                if (atomic || !finalize) {
                    attemptKeyRef.current = null;
                    setState(prev => ({ ...prev, isSubmitting: false }));
                    return saleId;
                }
                pending = pendingRef.current = { saleId, itemsKey, proofKey, proven: false, sent: saleData };
            } else if (pending.itemsKey !== itemsKey || (pending.proven && pending.proofKey !== proofKey)) {
                throw new Error(pending.maybeFinalized
                    ? MAYBE_FINALIZED
                    : 'Esta venda já foi gravada como rascunho e não dá para trocar itens, unidade ou o que já teve aceite. Finalize ou exclua o rascunho pela lista de vendas antes de criar outra.');
            }

            const { saleId } = pending;
            let proven = true;
            // `proven` é a única memória do aceite já gravado: nem finalizar nem "Salvar Rascunho" o chamam de novo.
            if (registerProof && !pending.proven) {
                try {
                    await registerProof(saleId);
                    pending.proven = true;
                    pending.proofKey = proofKey;
                } catch {
                    proven = false; // a venda fica rascunho de propósito (o modal avisa)
                }
            }
            if (proven) {
                // Totais no corpo: a ponte contábil lê a linha antes do afterUpdate (PUT sem totalAmount não lança nada).
                // Na nova tentativa o cabeçalho corrigido (desconto, pagamento, observação) vai junto.
                const header = retry
                    ? { ...saleData, ...clearedFields(pending.sent, saleData), status: undefined, paymentStatus: undefined, discountAmount: s.discountAmount || 0 }
                    : { subtotal: sub, totalAmount: total };
                try {
                    await FinanceService.updateSale(salesTableId, saleId, { ...header, ...(finalize ? { status: 'Finalized' } : {}) });
                } catch (err) {
                    if (finalize && isUnconfirmed(err)) {
                        pending.maybeFinalized = true;
                        throw new Error(FINALIZE_UNCONFIRMED);
                    }
                    if (pending.maybeFinalized) throw new Error(MAYBE_FINALIZED);
                    throw new Error(`A venda foi gravada como rascunho e NÃO foi finalizada: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
                }
            }
            pendingRef.current = null;
            attemptKeyRef.current = null;
            setState(prev => ({ ...prev, isSubmitting: false }));
            return saleId;
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Erro ao criar venda';
            setState(prev => ({ ...prev, isSubmitting: false, error: message }));
            throw err; // re-throw so the modal catch block receives the real error
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps -- stateRef.current always fresh

    // Segundo clique antes do re-render devolve a mesma gravação em voo (não grava outra venda).
    const submit = useCallback((
        salesTableId: string,
        saleItemsTableId: string,
        finalize: boolean = false,
        registerProof?: (saleId: string) => Promise<void>
    ): Promise<string> => {
        inFlightRef.current ??= save(salesTableId, saleItemsTableId, finalize, registerProof)
            .finally(() => { inFlightRef.current = null; });
        return inFlightRef.current;
    }, [save]);

    const reset = useCallback(() => {
        pendingRef.current = null;
        attemptKeyRef.current = null;
        setState(createInitialState());
    }, []);

    // ─────────────────────────────────────────────────────────────
    // Return
    // ─────────────────────────────────────────────────────────────

    return {
        state,
        setDate,
        setCustomerId,
        setUnitId,
        setNotes,
        setSimpleCustomer,
        setSimpleCustomerName,
        setPaymentMethod,
        setPaymentTermDays,
        setVariant,
        setDiscount,
        addItem,
        removeItem,
        updateItem,
        subtotal,
        totalAmount,
        itemCount,
        canSubmit,
        packageIssue,
        submit,
        reset,
    };
}
