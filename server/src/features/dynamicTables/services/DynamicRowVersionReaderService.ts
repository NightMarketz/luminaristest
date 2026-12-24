import type { Prisma } from 'generated/prisma';
import type { DynamicRowVersionReader } from '../public/DynamicRowVersionReader';
import type { IDynamicTableVersionRepository } from '../repositories/DynamicTableVersionRepository';

export class DynamicRowVersionReaderService implements DynamicRowVersionReader {
  constructor(
    private readonly versionsIn: (tx: Prisma.TransactionClient) => Pick<IDynamicTableVersionRepository, 'listRowVersions'>,
  ) {}

  async latestVersion(tx: Prisma.TransactionClient, dataId: string): Promise<number | null> {
    const { rows } = await this.versionsIn(tx).listRowVersions(dataId, 0, 1);
    return rows[0]?.version ?? null;
  }
}
