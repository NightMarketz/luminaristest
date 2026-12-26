import type { Prisma } from 'generated/prisma';
import type { DynamicRowVersionReader } from '../public/DynamicRowVersionReader';
import type { IDynamicTableVersionRepository } from '../repositories/DynamicTableVersionRepository';

export class DynamicRowVersionReaderService implements DynamicRowVersionReader {
  constructor(
    private readonly versionsIn: (tx: Prisma.TransactionClient) => Pick<IDynamicTableVersionRepository, 'listRowVersions' | 'findRowVersion'>,
  ) {}

  async latestVersion(tx: Prisma.TransactionClient, dataId: string): Promise<number | null> {
    const { rows } = await this.versionsIn(tx).listRowVersions(dataId, 0, 1);
    return rows[0]?.version ?? null;
  }

  async snapshot(tx: Prisma.TransactionClient, dataId: string, version: number): Promise<Record<string, unknown> | null> {
    const found = await this.versionsIn(tx).findRowVersion(dataId, version);
    return found ? (found.data as Record<string, unknown>) : null;
  }
}
