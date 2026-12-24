'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { LabelListInput } from './LabelListInput';
import { useCreateVariants } from '../hooks/useCreateVariants';
import { MAX_VARIANTS, labelsOf, previewVariants } from '../utils/variantGroups';
import type { DynamicRecord, ProductData } from '../hooks/useProductsData';

interface CreateVariantsDialogProps {
  product: DynamicRecord<ProductData>;
  /** Todos os produtos carregados: a prévia desconta as variações que já existem. */
  products: DynamicRecord<ProductData>[];
  /** Unidade da trilha de auditoria e do perfil fiscal; as variações nascem em todas. */
  unitId: string;
  onClose: () => void;
  onChanged: () => void;
}

/** "Criar variações" (CP-25): cores e tamanhos em etiquetas, prévia do número de produtos e resumo no fim. */
export function CreateVariantsDialog({ product, products, unitId, onClose, onChanged }: CreateVariantsDialogProps) {
  const { t } = useTranslation('common');
  const { result, isBusy, error, create, retryFiscalProfiles } = useCreateVariants(product.id, unitId, onChanged);
  const [colors, setColors] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [copyFiscalProfile, setCopyFiscalProfile] = useState(true);
  const [askedEmpty, setAskedEmpty] = useState(false);

  const { requested, toCreate, existing } = previewVariants(product, products, colors, sizes);
  const tooMany = requested > MAX_VARIANTS;
  const own = [labelsOf(product).color, labelsOf(product).size].filter(Boolean).join(' · ');

  const submit = () => {
    if (requested === 0) setAskedEmpty(true);
    else void create({ colors, sizes, copyFiscalProfile });
  };

  const footer = result ? (
    <Button onClick={onClose}>{t('actions.close')}</Button>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isBusy}>{t('actions.cancel')}</Button>
      <Button onClick={submit} disabled={isBusy || tooMany}>{isBusy ? t('products_view.variants.creating') : t('products_view.variants.action')}</Button>
    </>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('products_view.variants.title', { name: String(product.data?.name ?? '') })}
      subtitle={null}
      isDirty={!result && requested > 0}
      footer={<div className="flex justify-end gap-2">{footer}</div>}
    >
      <div className="p-6 space-y-4 text-sm text-neutral-700 dark:text-neutral-200">
        {result ? (
          <VariantsSummary result={result} isBusy={isBusy} onRetry={retryFiscalProfiles} />
        ) : (
          <>
            <p>{t('products_view.variants.intro')}</p>
            {own && <p>{t('products_view.variants.own_labels', { labels: own })}</p>}
            <LabelListInput label={t('products_view.variants.colors')} value={colors} onChange={setColors} disabled={isBusy} />
            <LabelListInput label={t('products_view.variants.sizes')} value={sizes} onChange={setSizes} disabled={isBusy} />
            <Checkbox checked={copyFiscalProfile} onChange={setCopyFiscalProfile} disabled={isBusy} label={t('products_view.variants.copy_profile')} />
            <p role="status" className={`font-semibold ${tooMany ? 'text-red-600 dark:text-red-400' : ''}`}>
              {tooMany
                ? t('products_view.variants.too_many', { requested, max: MAX_VARIANTS })
                : requested === 0
                  ? askedEmpty && t('products_view.variants.empty')
                  : [t('products_view.variants.preview', { count: toCreate }), existing > 0 && t('products_view.variants.existing', { count: existing })].filter(Boolean).join(' ')}
            </p>
          </>
        )}
        {error && <p role="alert" className="text-red-600 dark:text-red-400">{error.message || t('products_view.variants.error')}</p>}
      </div>
    </Modal>
  );
}

interface VariantsSummaryProps {
  result: NonNullable<ReturnType<typeof useCreateVariants>['result']>;
  isBusy: boolean;
  onRetry: () => void;
}

function VariantsSummary({ result, isBusy, onRetry }: VariantsSummaryProps) {
  const { t } = useTranslation('common');
  const { copied, missing, skippedReason } = result.fiscalProfiles;
  // o botão que criou sai do rodapé e o foco cairia no body
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => summaryRef.current?.focus(), [missing.length]);
  return (
    <div ref={summaryRef} tabIndex={-1} role="status" className="space-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
      <ul className="list-disc pl-5 space-y-1">
        <li>{t('products_view.variants.done_created', { count: result.created.length })}</li>
        {result.skipped.length > 0 && <li>{t('products_view.variants.done_skipped', { count: result.skipped.length })}</li>}
        {copied > 0 && <li>{t('products_view.variants.done_profiles', { count: copied })}</li>}
      </ul>
      {missing.length > 0 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
          <p>{t('products_view.variants.missing_profiles', { count: missing.length })}</p>
          <p>{t(`products_view.variants.missing_reason.${skippedReason ?? 'FAILED'}`)}</p>
          {!skippedReason && <Button variant="secondary" onClick={onRetry} disabled={isBusy}>{t('products_view.variants.retry_profiles')}</Button>}
        </div>
      )}
    </div>
  );
}
