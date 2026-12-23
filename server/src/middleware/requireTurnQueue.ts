import type { NextFunction, Request, Response } from 'express';
import { getTurnQueue } from '../features/teammates/adapters/turnQueueRegistry';
import { turnQueueUnavailable } from '../features/teammates/ports/TurnQueue';

/** BE-INCR-TEAMMATES PR-4, item 22: sem a fila, só as rotas de teammates respondem 503; o resto do app segue. */
export function requireTurnQueue(_req: Request, _res: Response, next: NextFunction): void {
  next(getTurnQueue().isAvailable() ? undefined : turnQueueUnavailable());
}
