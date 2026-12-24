import prisma from '../../../lib/prisma';
import type { IAuthThrottleRepository } from './IAuthThrottleRepository';

export class AuthThrottleRepository implements IAuthThrottleRepository {
  /** `ON CONFLICT … RETURNING`: a contagem devolvida é a da própria escrita, sem leitura separada. */
  public async increment(key: string, windowStart: Date): Promise<number> {
    const [row] = await prisma.$queryRaw<{ count: number | bigint }[]>`
      INSERT INTO "auth_throttles" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
      ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "count" + 1
      RETURNING "count"`;
    return Number(row.count);
  }

  public async sumAfter(key: string, after: Date): Promise<number> {
    const { _sum } = await prisma.authThrottle.aggregate({ where: { key, windowStart: { gt: after } }, _sum: { count: true } });
    return _sum.count ?? 0;
  }

  public async deleteBefore(windowStartedBefore: Date): Promise<number> {
    const { count } = await prisma.authThrottle.deleteMany({ where: { windowStart: { lt: windowStartedBefore } } });
    return count;
  }
}
