import React, { createContext, useContext, useEffect, useId, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'next-i18next';
import { useConfirmModal } from './feedback/useConfirmModal';
import { useDialogFocus } from './useDialogFocus';
import { useIsClient } from '../../lib/hooks/useIsClient';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: string;
  footer?: React.ReactNode;
  isDirty?: boolean;
  themeColor?: string; // e.g. "bg-blue-600", "bg-purple-600"
  /** Linha abaixo do título. Ausente = "Formulário Administrativo" (padrão de sempre); `null` = sem linha. */
  subtitle?: string | null;
}

/** Quantos Modais há acima na árvore React (atravessa o portal). */
const ModalDepth = createContext(0);

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = "max-w-md",
  footer,
  isDirty = false,
  themeColor = "bg-blue-600",
  subtitle
}: ModalProps) {
  const { t } = useTranslation(['common', 'database']);
  const modalRef = useRef<HTMLDivElement>(null);
  const mounted = useIsClient();
  const { confirmNode, confirm } = useConfirmModal();
  const confirmingRef = useRef(false);
  const titleId = useId();
  const depth = useContext(ModalDepth);

  const handleClose = useCallback(() => {
    // While the unsaved-changes confirmation is open, Escape/click-outside belong to it, not to this modal.
    if (confirmingRef.current) return;
    if (isDirty) {
      confirmingRef.current = true;
      void confirm({
        message: t('common:unsavedChangesConfirm', 'There are unsaved changes. Are you sure you want to close?'),
        variant: 'warning',
        onConfirm: async () => onClose(),
      }).finally(() => {
        confirmingRef.current = false;
      });
      return;
    }
    onClose();
  }, [isDirty, onClose, t, confirm]);

  // Foco: entra no diálogo ao abrir, circula com Tab e volta ao gatilho ao fechar (a11y: L-20261113-152224-a0c9).
  useDialogFocus(isOpen && mounted, modalRef);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Check if the click was inside a portal that belongs to the modal
      // This is necessary because Portals are technically outside the modalRef DOM tree
      const target = event.target as HTMLElement;
      const isPortalClick = target.closest('[data-modal-portal="true"]');
      // A nested Modal is portaled to <body> too: clicks inside ANOTHER modal's overlay are not ours to handle.
      const overlay = target.closest('[data-modal-overlay="true"]');
      const isOtherModalClick = overlay !== null && overlay !== modalRef.current?.parentElement;

      if (modalRef.current && !modalRef.current.contains(target) && !isPortalClick && !isOtherModalClick) {
        handleClose();
      }
    };

    const handleEscapeKey = (event: KeyboardEvent) => {
      // O Esc dado dentro de um diálogo aberto por cima (a confirmação, num portal no <body>) é dele.
      const target = event.target as HTMLElement;
      if (event.key === 'Escape' && !target.closest?.('[role="dialog"][data-modal-portal="true"]')) {
        handleClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, handleClose]);

  if (!mounted || !isOpen) return null;

  // Abrindo no mesmo commit, o portal do filho entra no body antes do do pai: a ordem do DOM não basta.
  return createPortal(
    <ModalDepth.Provider value={depth + 1}>
      <div data-modal-overlay="true" style={depth > 0 ? { zIndex: 100 + depth } : undefined} className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm transition-all duration-300 animate-in fade-in">
        <div
          ref={modalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={`bg-white dark:bg-neutral-900 ${maxWidth} w-full max-h-[90vh] rounded-3xl shadow-2xl relative overflow-hidden flex flex-col border border-white/20 dark:border-neutral-800 animate-in zoom-in-95 duration-200`}
        >
          {/* Top Accent Bar */}
          <div className={`h-1.5 w-full ${themeColor} opacity-80`} />

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-neutral-800 bg-white/50 dark:bg-neutral-900/50 backdrop-blur-md">
            <div>
              <h3 id={titleId} className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                {title}
              </h3>
              {subtitle !== null && (
                <p className="text-[11px] text-gray-500 dark:text-neutral-500 uppercase font-bold tracking-widest mt-0.5">
                  {subtitle ?? t('common:dashboard.form.administrative_subtitle', 'Formulário Administrativo')}
                </p>
              )}
            </div>
            <button
              onClick={handleClose}
              className="p-2.5 rounded-2xl hover:bg-gray-100 dark:hover:bg-neutral-800 transition-all duration-200 text-gray-400 hover:text-gray-900 dark:hover:text-white group"
              aria-label={t('common:actions.close', 'Close')}
            >
              <svg
                className="w-5 h-5 transition-transform group-hover:rotate-90 duration-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto custom-scrollbar dark:custom-scrollbar">
            {children}
          </div>

          {/* Footer */}
          {footer && (
            <div className="px-6 py-4 bg-gray-50/80 dark:bg-neutral-800/50 backdrop-blur-sm border-t border-gray-100 dark:border-neutral-800 flex justify-end gap-3">
              {footer}
            </div>
          )}
        </div>
        {confirmNode}
      </div>
    </ModalDepth.Provider>,
    document.body
  );
}
