import React, { ReactNode, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'next-i18next';
import dynamic from 'next/dynamic';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { notify } from '@/lib/notifications/notify';
import type { ITableSchema } from './dynamic-tables.client';
import type { RecordFormRules } from '../forms/recordFormRules';

// Dynamic import for performance optimization
const DynamicForm = dynamic(
  () => import('@/features/dashboard/components/forms/DynamicForm'),
  { ssr: false }
);

import { Modal } from '@/components/ui/Modal';
import { useFocusOnRefusal } from '@/lib/hooks/useFocusOnRefusal';

/**
 * Shape of API error responses surfaced by DynamicTableService.
 * Backend may return `details` (field-level errors), `code`, or just `message`/`error`.
 */
interface ApiErrorShape {
  message?: string;
  error?: string;
  code?: string;
  details?: Record<string, string | string[]>;
}

interface FloatingActionButtonProps {
  /** Button text or content */
  children: ReactNode;
  /** The ID of the table to create records in */
  tableId?: string;
  /** The schema for the dynamic form */
  tableSchema?: ITableSchema;
  /** Function to call on successful creation */
  onSuccess?: () => void;
  /** Title for the creation modal */
  modalTitle?: string;
  /** Custom theme color for the modal header (e.g., 'bg-blue-600') */
  themeColor?: string;
  /** Additional CSS classes */
  className?: string;
  /** If true, renders as a simple button without modal functionality */
  simpleButton?: boolean;
  /** Click handler for simple button mode */
  onClick?: () => void;
  /** Table-specific rules layered over the generic form */
  rules?: RecordFormRules;
}

export function FloatingActionButton({
  children,
  tableId,
  tableSchema,
  onSuccess,
  modalTitle,
  themeColor,
  className = '',
  simpleButton = false,
  onClick,
  rules
}: FloatingActionButtonProps) {
  const { t } = useTranslation(['common', 'database']);
  const finalModalTitle = modalTitle || t('common:new_record', 'Add New Record');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const bodyRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // Primeiro o campo marcado; sem ele, a mensagem geral.
  const refused = useFocusOnRefusal(
    () => bodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? errorRef.current ?? bodyRef.current,
  );

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setIsDirty(false);
  }, []);

  const handleButtonClick = useCallback(() => {
    if (simpleButton && onClick) {
      onClick();
    } else if (!simpleButton) {
      setIsDirty(false);
      setIsModalOpen(true);
    }
  }, [simpleButton, onClick]);

  const handleDirtyChange = useCallback(() => setIsDirty(true), []);

  const handleSubmit = useCallback(async (formData: Record<string, unknown>) => {
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    if (!tableId) {
      console.error('[FloatingActionButton] Error: tableId is missing!');
      notify(t('common:table_not_found', 'Table not found'), 'error');
      setIsSubmitting(false);
      return false;
    }

    let saved = false;
    try {
      await DynamicTableService.createRecord(tableId, { data: formData }, { silent: true });
      setIsModalOpen(false);
      if (onSuccess) onSuccess();
      saved = true;
      return true;
    } catch (err: unknown) {
      const explained = await rules?.explainRefusal?.(err, formData);
      if (explained) {
        setFieldErrors(explained);
        return false;
      }
      const responseData = (err ?? {}) as ApiErrorShape;
      if (responseData.details && typeof responseData.details === 'object') {
        const errors: Record<string, string> = {};
        Object.entries(responseData.details).forEach(([field, messages]) => {
          errors[field] = Array.isArray(messages) ? messages.join(', ') : String(messages);
        });
        setFieldErrors(errors);
        // Recusa de regra traz `details` com `code`, sem campo do formulário: sem a mensagem, a tela ficaria muda.
        if (!tableSchema?.fields.some(f => f.name in errors) && responseData.message) setError(responseData.message);
        return false;
      }

      const msg = String(responseData.message || responseData.error || '');
      setError(msg || t('common:error_saving_record', 'Erro ao salvar o registro.'));

      return false;
    } finally {
      setIsSubmitting(false);
      if (!saved) refused();
    }
  }, [tableId, tableSchema, onSuccess, rules, t, refused]);

  return (
    <>
      <button
        onClick={handleButtonClick}
        disabled={isSubmitting}
        className={`inline-flex items-center justify-center px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        <svg
          className={`h-5 w-5 mr-2 ${isSubmitting ? 'animate-spin' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          {isSubmitting ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          )}
        </svg>
        {isSubmitting ? (t('processing', 'Processing...') as string) : children}
      </button>

      {!simpleButton && tableSchema && (
        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title={finalModalTitle}
          maxWidth="max-w-2xl"
          isDirty={isDirty}
          themeColor={themeColor || 'bg-blue-600'}
        >
          <div ref={bodyRef} tabIndex={-1} className="p-5">
            {error && (
              <div ref={errorRef} role="alert" tabIndex={-1} className="mb-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 px-3 py-2 text-sm">
                {error}
              </div>
            )}
            <DynamicForm
              schema={tableSchema}
              onSubmit={handleSubmit}
              onClose={handleCloseModal}
              onChange={handleDirtyChange}
              fieldErrors={fieldErrors}
              isSubmitting={isSubmitting}
              rules={rules}
            />
          </div>
        </Modal>
      )}
    </>
  );
}

export default FloatingActionButton;
