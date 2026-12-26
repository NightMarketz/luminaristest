import React, { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'next-i18next';
import { Modal } from '../../../../components/ui/Modal';
import { useConfirmModal } from '../../../../components/ui/feedback/useConfirmModal';
import type { CadastroImportKind } from '../../../../lib/services/cadastroImport.types';
import { PreviewStep } from './PreviewStep';
import { ResultStep } from './ResultStep';
import { Problem } from './shared';
import { UploadStep } from './UploadStep';
import { useCadastroImport } from './useCadastroImport';

export interface ImportAssistantProps {
  kind: CadastroImportKind;
  onClose: () => void;
  /** A lista da tela precisa recarregar: houve gravação ou desfazer. */
  onDataChanged: () => void;
}

/** Assistente de importação por planilha em 3 passos. Monte só quando aberto: desmontar descarta o que estiver em voo. */
export function ImportAssistant({ kind, onClose, onDataChanged }: ImportAssistantProps) {
  const { t } = useTranslation(['cadastro_import', 'common']);
  const state = useCadastroImport(kind, onDataChanged);
  const { confirm, confirmNode } = useConfirmModal();
  const asking = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(state.step);

  // Ao trocar de passo, e sempre que o botão que tinha o foco sai da tela (desfazer, continuar), o foco vai ao título.
  useEffect(() => {
    if (shownStep.current === state.step && document.activeElement !== document.body) return;
    shownStep.current = state.step;
    heading.current?.focus();
  }, [state.step, state.work]);

  const ask = useCallback((title: string, message: string, confirmLabel: string, action: () => void) => {
    if (asking.current) return;
    asking.current = true;
    void confirm({
      title, message, confirmLabel, variant: 'warning',
      onConfirm: async () => action(),
    }).finally(() => { asking.current = false; });
  }, [confirm]);

  const close = () => {
    if (state.work !== 'commit' && state.work !== 'undo') {
      onClose();
      return;
    }
    ask(t('close.title'), t('close.message'), t('actions.close'), onClose);
  };

  const askUndo = (jobId: string) => {
    const target = state.job?.id === jobId ? state.job : state.history.items.find((j) => j.id === jobId);
    if (target) ask(t('undo.title'), t('undo.message'), t('undo.confirm'), () => void state.undo(target));
  };

  const number = state.step === 'upload' ? 1 : state.step === 'preview' ? 2 : 3;
  const noUnit = !state.unitsLoading && state.units.length === 0;

  return (
    <Modal isOpen onClose={close} title={t(`title.${kind}`)} subtitle={null} maxWidth="max-w-2xl">
      <div className="p-4 sm:p-6 space-y-4">
        <h4 ref={heading} tabIndex={-1} className="text-base font-black focus:outline-none">
          {t('step', { number, name: t(`steps.${state.step}`) })}
        </h4>
        {state.unitsForbidden ? (
          <Problem error={{ status: 403 }} />
        ) : state.unitsLoading ? (
          <p role="status" className="text-sm text-neutral-500">{t('upload.loading_units')}</p>
        ) : noUnit && state.unitsError ? (
          <Problem error={{}} onRetry={() => void state.retryUnits()} />
        ) : noUnit ? (
          <p className="text-sm font-semibold">{t('upload.no_units')}</p>
        ) : state.step === 'upload' ? (
          <UploadStep key={state.unitId} kind={kind} state={state} onUndo={askUndo} />
        ) : state.step === 'preview' ? (
          <PreviewStep state={state} />
        ) : (
          <ResultStep state={state} onClose={close} onUndo={() => state.job && askUndo(state.job.id)} />
        )}
      </div>
      {confirmNode}
    </Modal>
  );
}
