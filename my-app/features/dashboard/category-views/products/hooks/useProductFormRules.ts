'use client';

import { useMemo } from 'react';
import { useTranslation } from 'next-i18next';
import { isValidGtin } from '@/lib/gtin';
import { ProductCatalogService } from '@/lib/services/productCatalog.service';
import { unitOfMeasureOf } from '../../../shared/utils/unitOfMeasure';
import type { RecordFormRules } from '../../../components/forms/recordFormRules';
import type { InventoryLookup } from './useProductsData';

const SUGGESTIONS = { unitOfMeasure: ['UN', 'CX', 'KG', 'L', 'ML', 'PCT', 'PAR', 'KIT'] };
const UNIT_MAX_LENGTH = 6;
const CODE_FIELDS = ['barcode', 'sku'] as const;

/** Regras do formulário de produto (CP-13 a CP-16): código de barras, código repetido e troca de unidade. */
export function useProductFormRules(inventoryLookup: InventoryLookup): RecordFormRules {
    const { t } = useTranslation('common');

    return useMemo<RecordFormRules>(() => ({
        suggestions: SUGGESTIONS,

        validate(data, before) {
            const errors: Record<string, string> = {};
            // Valor que não mudou passa: a conta pode já ter um campo com esse nome e outro uso.
            if (data.barcode && data.barcode !== before.barcode && !isValidGtin(String(data.barcode))) {
                errors.barcode = t('products_view.form.barcode_invalid', 'Código de barras inválido. Confira os números ou deixe em branco.');
            }
            if (String(data.unitOfMeasure ?? '').length > UNIT_MAX_LENGTH) {
                errors.unitOfMeasure = t('products_view.form.unit_too_long', 'Use até 6 caracteres na unidade.');
            }
            return errors;
        },

        confirmUpdate(data, record) {
            const to = unitOfMeasureOf({ data });
            const stock = Object.values(inventoryLookup[record.id] ?? {}).reduce((sum, row) => sum + Number(row.data?.stock || 0), 0);
            if (to === unitOfMeasureOf(record) || stock === 0) return null;
            return {
                title: t('products_view.form.unit_change_title', { to, defaultValue: 'Trocar a unidade para {{to}}?' }),
                message: t('products_view.form.unit_change_message', { stock, to, defaultValue: 'O saldo continua {{stock}}; agora são {{stock}} {{to}}. Nada é convertido.' }),
                confirmLabel: t('products_view.form.unit_change_confirm', 'Trocar unidade'),
            };
        },

        async explainRefusal(err, data, recordId) {
            if ((err as { status?: number } | null)?.status !== 400) return null;
            for (const field of CODE_FIELDS) {
                if (!data[field]) continue;
                const found = await ProductCatalogService.lookup(String(data[field])).catch(() => null);
                if (found?.match === field && found.product.id !== recordId) {
                    return { [field]: t('products_view.form.code_taken', { name: found.product.name, defaultValue: 'Este código já é do produto "{{name}}".' }) };
                }
            }
            return null;
        },
    }), [inventoryLookup, t]);
}
