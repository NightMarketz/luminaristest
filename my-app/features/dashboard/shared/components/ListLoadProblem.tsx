'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import type { ListLoadProblemKind } from '../utils/listLoad';

interface ListLoadProblemProps {
    problem: ListLoadProblemKind;
    /** A lista está na tela, mas parte dela não carregou ou é de antes da falha. */
    partial?: boolean;
    onRetry: () => void;
}

/** Falha de carga de uma lista: diz o que houve em vez de mostrar "nenhum registro". */
export function ListLoadProblem({ problem, partial = false, onRetry }: ListLoadProblemProps) {
    const { t } = useTranslation('common');
    const text = problem === 'forbidden'
        ? partial
            ? t('list_load.forbidden_partial', 'Você não tem permissão para ver parte destes dados.')
            : t('list_load.forbidden', 'Você não tem permissão para ver esta lista.')
        : partial
            ? t('list_load.error_partial', 'Parte dos dados não carregou. O que está na tela pode estar incompleto ou desatualizado.')
            : t('list_load.error', 'Não deu para carregar a lista.');

    return (
        <div role="alert" className="m-3 rounded-2xl border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <span>{text}</span>
            {problem === 'error' && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="rounded-xl border border-amber-400 dark:border-amber-800 px-3 py-2 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    {t('list_load.retry', 'Tentar de novo')}
                </button>
            )}
        </div>
    );
}
