import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// W3 (F-W3-1) itens 9, 10 e 12: os dois botões da confirmação do resumo.
(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import SummaryConfirmation from '../SummaryConfirmation';

describe('SummaryConfirmation (W3)', () => {
  it.each([
    ['summaryConfirmYes', 'confirm'],
    ['summaryConfirmCorrect', 'correct'],
  ])('%s envia %s direto, sem modal', (name, choice) => {
    const onChoose = vi.fn();
    render(<SummaryConfirmation disabled={false} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name }));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(choice);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('em voo, os dois botões ficam desabilitados', () => {
    render(<SummaryConfirmation disabled onChoose={vi.fn()} />);
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  });
});
