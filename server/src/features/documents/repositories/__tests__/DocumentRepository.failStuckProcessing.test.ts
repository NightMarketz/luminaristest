/** R18: o vigia do bootstrap marca como FAILED o documento preso em PROCESSING. */
jest.mock('../../../../lib/prisma', () => ({ __esModule: true, default: { document: { updateMany: jest.fn() } } }));

import prisma from '../../../../lib/prisma';
import { DocumentRepository } from '../DocumentRepository';

const updateMany = prisma.document.updateMany as unknown as jest.Mock;

describe('DocumentRepository.failStuckProcessing', () => {
  it('grava FAILED só em quem está em PROCESSING sem atualização desde o corte, e devolve quantos foram', async () => {
    const cutoff = new Date('2026-12-22T10:00:00.000Z');
    updateMany.mockResolvedValue({ count: 3 });

    await expect(new DocumentRepository().failStuckProcessing(cutoff)).resolves.toBe(3);

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { status: 'PROCESSING', updatedAt: { lt: cutoff } },
      data: { status: 'FAILED', processingError: 'Processing timeout', processingDate: expect.any(Date) },
    });
  });
});
