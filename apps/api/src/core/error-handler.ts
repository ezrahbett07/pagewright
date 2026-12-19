import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { isAppError } from '../core/errors';
import { logger } from '../lib/logger';

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (isAppError(error)) {
    if (error.status >= 500) {
      logger.error('request failed', {
        requestId: req.context?.requestId,
        status: error.status,
        message: error.message,
      });
    }
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Validation failed',
        details: error.flatten(),
      },
    });
    return;
  }

  logger.error('unhandled error', {
    requestId: req.context?.requestId,
    message: error instanceof Error ? error.message : String(error),
  });
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Unexpected error' },
  });
};

/** Wraps async route handlers so rejected promises reach the error handler. */
export function asyncHandler<T extends RequestHandler>(handler: T): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve(handler(req, res, next)).catch(next);
  };
}