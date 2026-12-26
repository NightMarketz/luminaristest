import type { Response } from 'express';
import { ZodError, ZodIssue } from 'zod';
<<<<<<< b1084a01bcce408a5f8838cdb924aa606017162f
<<<<<<< d9da4effc73ee738212f1f5d7da2a043731c9c01
import { AppError, LinhaLegalComDependenteError, ModuleNotInstalledError, ReportTooLargeError, ProductCodeAmbiguousError, RetencaoExcedePagamentoError, RoleOverrideCompileDraftError, SystemResetBlockedByAccountingError, ValidationError } from './errors';
=======
import { AdjustmentReversalRefusedError, AppError, LinhaLegalComDependenteError, ModuleNotInstalledError, ReportTooLargeError, RetencaoExcedePagamentoError, RoleOverrideCompileDraftError, SystemResetBlockedByAccountingError, ValidationError } from './errors';
>>>>>>> dev/ensaio-estoque
=======
import { AppError, CadastroImportError, LinhaLegalComDependenteError, ModuleNotInstalledError, ReportTooLargeError, RetencaoExcedePagamentoError, RoleOverrideCompileDraftError, SystemResetBlockedByAccountingError, ValidationError } from './errors';
>>>>>>> dev/recorte-planilha
import { logger } from './logger';
import { LlmProviderError, type LlmProviderErrorKind } from './llm/LlmProvider';

/**
 * BRD F-56.1: falha do provedor de LLM sai com a categoria. Transitória (taxa, cota, servidor, prazo) = 503;
 * credencial ou pedido recusado pelo provedor = 502. O texto do provedor nunca vai ao cliente.
 */
const LLM_ERROR_HTTP: Record<LlmProviderErrorKind, { status: number; message: string }> = {
  RATE_LIMIT: { status: 503, message: 'O serviço de IA atingiu o limite de requisições. Tente de novo em instantes.' },
  QUOTA: { status: 503, message: 'O crédito do serviço de IA acabou.' },
  SERVER: { status: 503, message: 'O serviço de IA está indisponível no momento.' },
  TIMEOUT: { status: 503, message: 'O serviço de IA demorou demais para responder.' },
  AUTH: { status: 502, message: 'O serviço de IA recusou a credencial configurada.' },
  BAD_REQUEST: { status: 502, message: 'O serviço de IA recusou o pedido.' },
};

/**
 * Interface for a standardized API error response.
 */
interface StandardApiErrorResponse {
  code: string;
  message: string;
  details?: { [key: string]: string[] | undefined } | Record<string, unknown> | ZodIssue[];
}

/**
 * Centralized API error handler. Maps known error shapes to a standardized JSON envelope and status.
 * Used both by controllers (in their catch) and by the global Express error handler in `app.ts`.
 */
export function handleApiError(error: unknown, res: Response): void {
  let statusCode: number;
  let responseBody: StandardApiErrorResponse &
    Partial<Pick<LinhaLegalComDependenteError, 'dependentes' | 'total'>> & { retryAfterSeconds?: number };

  // Duck-typed Prisma error code, mapped here so it is not coupled to the ORM type.
  const prismaCode = (error as { code?: string })?.code;
  // BRD F-02.1: body-parser (express.json) marks client errors with `type`; without this they were 500.
  const bodyParserType = (error as { type?: string })?.type;

  if (bodyParserType === 'entity.parse.failed') {
    statusCode = 400;
    responseBody = { code: 'MALFORMED_JSON', message: 'The request body is not valid JSON.' };
  } else if (bodyParserType === 'entity.too.large') {
    statusCode = 413;
    responseBody = { code: 'PAYLOAD_TOO_LARGE', message: 'The request body exceeds the size limit.' };
  } else if (error instanceof ZodError) {
    statusCode = 400;
    responseBody = {
      code: 'VALIDATION_ERROR',
      message: 'Validation failed. Check the details for more information.',
      details: error.issues,
    };
  } else if (error instanceof AppError) {
    statusCode = error.statusCode;
    responseBody = {
      code: error.errorCode,
      message: error.message,
    };
<<<<<<< b1084a01bcce408a5f8838cdb924aa606017162f
<<<<<<< d9da4effc73ee738212f1f5d7da2a043731c9c01
    if ((error instanceof ValidationError || error instanceof ModuleNotInstalledError || error instanceof ReportTooLargeError || error instanceof RoleOverrideCompileDraftError || error instanceof SystemResetBlockedByAccountingError || error instanceof RetencaoExcedePagamentoError || error instanceof ProductCodeAmbiguousError) && error.details) {
=======
    if ((error instanceof ValidationError || error instanceof ModuleNotInstalledError || error instanceof ReportTooLargeError || error instanceof RoleOverrideCompileDraftError || error instanceof SystemResetBlockedByAccountingError || error instanceof RetencaoExcedePagamentoError || error instanceof AdjustmentReversalRefusedError) && error.details) {
>>>>>>> dev/ensaio-estoque
=======
    if ((error instanceof ValidationError || error instanceof ModuleNotInstalledError || error instanceof ReportTooLargeError || error instanceof RoleOverrideCompileDraftError || error instanceof SystemResetBlockedByAccountingError || error instanceof RetencaoExcedePagamentoError || error instanceof CadastroImportError) && error.details) {
>>>>>>> dev/recorte-planilha
      responseBody.details = error.details;
    }
    // Bloqueio do segundo fator (BRIEF item 17): o tempo de espera vai no primeiro nível.
    if ('retryAfterSeconds' in error) responseBody = { ...responseBody, retryAfterSeconds: error.retryAfterSeconds as number };
    // PAIS-NA-BORDA-F3 §R3: o corpo deste 409 tem a lista no primeiro nível, não em `details`.
    if (error instanceof LinhaLegalComDependenteError) responseBody = { ...responseBody, dependentes: error.dependentes, total: error.total };
  } else if (error instanceof LlmProviderError) {
    const mapped = LLM_ERROR_HTTP[error.kind];
    statusCode = mapped.status;
    responseBody = { code: `LLM_${error.kind}`, message: mapped.message };
  } else if (prismaCode === 'P2002') {
    // Unique constraint violation.
    statusCode = 409;
    const target = (error as { meta?: { target?: unknown } })?.meta?.target;
    responseBody = {
      code: 'CONFLICT',
      message: 'A record with this value already exists.',
      details: target ? { fields: target } : undefined,
    };
  } else if (prismaCode === 'P2025') {
    // Record required for the operation was not found (e.g. update/delete of a since-deleted row).
    // Mapped centrally so features that don't catch it locally still return 404, not 500.
    statusCode = 404;
    responseBody = {
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.',
    };
  } else {
    statusCode = 500;
    responseBody = {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal server error occurred.',
    };
    // Include error details only in development (never leak internals in production).
    if (process.env.NODE_ENV === 'development' && error instanceof Error) {
      responseBody.details = { rawError: error.message, stack: error.stack?.split('\n') };
    }
  }

  // Nó OBS, item 6 (F-OBS-2 c): logged AFTER classifying, so a user's 400 is not filed as a defect.
  // Only a 5xx carries the full error; a 4xx carries code + status, never stack or details.
  if (statusCode >= 500) {
    logger.event('error', 'api.error', '[API Error Handler]', { statusCode, code: responseBody.code, error });
  } else if (statusCode === 401 || statusCode === 403) {
    logger.event('warn', 'api.error', '[API Error Handler]', { statusCode, code: responseBody.code });
  } else {
    logger.event('info', 'api.error', '[API Error Handler]', { statusCode, code: responseBody.code });
  }

  res.status(statusCode).json(responseBody);
}
