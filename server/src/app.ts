import { allowedOrigin, releaseTag as readReleaseTag, vectorDbPath as readVectorDbPath } from './config/env';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { json, urlencoded } from 'express';
import path from 'path';
import fs from 'fs';

// Routes
import { router as routes } from './routes';
import { authMiddleware } from './middleware/auth';
import { tenantMemberGate } from './middleware/tenantMemberGate';
import { httpTimingMiddleware } from './middleware/httpTiming';
import { requestContextMiddleware } from './middleware/requestContext';
import { accessLogMiddleware } from './middleware/accessLog';
import { handleApiError } from './lib/apiUtils';
import { jsonBigintReplacer } from './lib/jsonBigintReplacer';
import prisma from './lib/prisma';

/**
 * Builds the fully-configured Express app (middlewares + routes + handlers) WITHOUT starting it.
 * `server.ts` calls this and `listen()`s; tests import the same app into supertest, so the HTTP
 * layer under test is byte-for-byte the one that runs in production.
 */
export function createApp(): express.Express {
  const app = express();

  // §3.4 #18 (dono, 2026-10-22): um proxy na frente no deploy — `req.ip` (rate limit) vem do
  // X-Forwarded-For dele. Revisar se a topologia do deploy for outra.
  app.set('trust proxy', 1);

  // BE-INCR-MONEY-BIGINT (F-W2B-3) — last-resort net so a raw bigint `*Cents` value reaching
  // res.json() (any CRUD passthrough that didn't already convert at a service read boundary)
  // gets converted to `number` (safe-integer guarded) instead of crashing JSON.stringify.
  // Express feeds this straight into its own `JSON.stringify` call — no extra tree-walk.
  app.set('json replacer', jsonBigintReplacer);

  // Middleware
  app.use(helmet());
  // CORS restricted to the frontend origin (R21) — never open cors() in production.
  app.use(cors({ origin: allowedOrigin(), credentials: true }));
  app.use(compression());
  // Nó OBS, item 2: opens the per-request context (requestId/route; userId after auth) that every log
  // line carries — before httpTiming so the timing line has the id too.
  app.use(requestContextMiddleware);
  // Nó OBS, Fase B (item 11): Marco Civil access log — reuses the context above, writes on finish once
  // authMiddleware has set userId.
  app.use(accessLogMiddleware);
  // BRIEF-W2-D (F4, layer 2 / F-W2D-2): measures the WHOLE route — body parsing, auth, and the
  // route handler — so it must sit before json()/urlencoded()/authMiddleware/routes, not after.
  app.use(httpTimingMiddleware);
  // BE-INCR-DFE (nó X10b, item 28): o webhook precisa dos BYTES BRUTOS do corpo pra verificar a
  // assinatura do parceiro — `verify` captura em `req.rawBody` no mesmo passe do parse normal
  // (nunca reordene json()/webhook: mudaria o parsing de toda rota só por causa de uma).
  app.use(json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }));
  app.use(urlencoded({ extended: true }));

  // Basic rate limiting (customize as needed)
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5000, // Relaxed from 300 for massive seed & dev usage
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/', limiter);

  // Auth middleware
  app.use(authMiddleware);
  // USUARIOS-DO-TENANT UT-1.2: funcionário só alcança as famílias abertas na tabela do gate; dono passa direto.
  app.use(tenantMemberGate);

  // Routes
  app.use('/api', routes);

  // Serve static OpenAPI if present
  app.use('/api/docs/static', express.static(path.join(process.cwd(), 'public')));

  const releaseTag = readReleaseTag();

  // Liveness probe (Sprint 5 / SRE): processo vivo, sem I/O externo.
  app.get('/health/live', (_req, res) => {
    return res.status(200).json({
      status: 'ok',
      release: releaseTag,
      uptime: process.uptime(),
    });
  });

  // Readiness probe (R19 + Fase H6): valida DB (SELECT 1), pasta de vetores (quando configurada)
  // e devolve release. Redis opcional nunca derruba readiness (Bloco R do Runbook M2).
  const readinessHandler: express.RequestHandler = async (_req, res) => {
    const checks: Record<string, string> = {};

    // Database ping
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
      checks.database = 'ok';
    } catch (_err) {
      checks.database = 'error';
    }

    // Vector store path check (RAG-PR-A)
    const vectorDbPath = readVectorDbPath();
    if (!vectorDbPath) {
      checks.vectors = 'not_configured';
    } else {
      try {
        const target = fs.existsSync(vectorDbPath) ? vectorDbPath : path.dirname(vectorDbPath);
        fs.accessSync(target, fs.constants.R_OK | fs.constants.W_OK);
        checks.vectors = 'ok';
      } catch (_err) {
        checks.vectors = 'error';
      }
    }

    const allOk = Object.values(checks).every((v) => v === 'ok' || v === 'not_configured');
    const status = allOk ? 'ok' : 'degraded';

    return res.status(allOk ? 200 : 503).json({
      status,
      release: releaseTag,
      uptime: process.uptime(),
      checks,
    });
  };

  app.get('/health/ready', readinessHandler);
  app.get('/health', readinessHandler);

  // 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      error: 'Route not found',
      message: `${req.method} ${req.originalUrl} not found`
    });
  });

  // Centralized error handler: any error reaching Express (thrown in sync middleware or passed to
  // next(err)) is mapped to the standard { code, message } envelope via handleApiError — consistent
  // with the per-controller catches. The 4-arg signature is what marks this as an error handler;
  // `_next` is required even though unused.
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    handleApiError(error, res);
  });

  return app;
}

const app = createApp();

export default app;
