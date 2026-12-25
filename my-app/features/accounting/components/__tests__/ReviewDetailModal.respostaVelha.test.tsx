import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, act } from '@testing-library/react';
import { ReviewDetailModal } from '../ReviewDetailModal';
import { accountingReviewService, type ReviewDetail } from '../../../../lib/services/accountingReview.service';

/** L-20261223-034056-5a8c: o detalhe da revisão anterior chegando depois não sobrescreve a atual. */
vi.mock('next-i18next', () => {
  const t = (key: string, fallback?: unknown, vars?: Record<string, unknown>) =>
    typeof fallback === 'string' ? fallback.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(vars?.[n] ?? '')) : key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('../../../../lib/services/accountingReview.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../lib/services/accountingReview.service')>();
  return { ...actual, accountingReviewService: { get: vi.fn() } };
});
vi.mock('../../../../lib/services/accounting.service', () => ({
  accountingService: { getAccounts: vi.fn(async () => ({ accounts: [] })) },
}));

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const detail = (id: string, year: number): ReviewDetail => ({
  review: {
    id, unitId: 'u1', year, ecdJobId: 'jobecd000001', ecfJobId: null, status: 'OPEN', reviewerUserId: 'o',
    reviewerName: null, reviewerCrc: null, statement: null, closeReason: null, openedAt: '2025-06-01T12:00:00.000Z',
    updatedAt: '', closedAt: null, findings: [],
  },
  findings: [],
});
const modal = (reviewId: string) => (
  <ReviewDetailModal reviewId={reviewId} unitId="u1" onClose={() => {}} onChanged={() => {}} onNavigateTab={() => {}} />
);

describe('ReviewDetailModal: resposta velha', () => {
  beforeEach(() => { cleanup(); vi.mocked(accountingReviewService.get).mockReset(); });

  it('a revisão anterior que responde depois não sobrescreve a atual', async () => {
    const velha = deferred<ReviewDetail>();
    const nova = deferred<ReviewDetail>();
    vi.mocked(accountingReviewService.get).mockImplementation((id) => (id === 'r1' ? velha.promise : nova.promise));
    const view = render(modal('r1'));
    view.rerender(modal('r2'));
    await act(async () => { nova.resolve(detail('r2', 2025)); });
    await act(async () => { velha.resolve(detail('r1', 2023)); });
    expect(screen.getByText('Revisão 2025')).toBeTruthy();
    expect(screen.queryByText('Revisão 2023')).toBeNull();
  });
});
