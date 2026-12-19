import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken } from '../lib/jwt';
import { unauthorized } from '../core/errors';
import type { ApiConfig } from '../config';

export interface AuthMiddlewareOptions {
  config: ApiConfig;
}

export function createAuthMiddleware({ config }: AuthMiddlewareOptions) {
  /** Optional auth: attaches session when a valid cookie/bearer token exists. */
  function attachSession(req: Request, _res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = bearer ?? (req.cookies?.[config.SESSION_COOKIE_NAME] as string | undefined);
    if (token) {
      const session = verifySessionToken(token, config);
      if (session) req.session = session;
    }
    next();
  }

  /** Hard auth: rejects the request without a valid session. */
  function requireSession(req: Request, _res: Response, next: NextFunction) {
    if (!req.session) {
      next(unauthorized());
      return;
    }
    next();
  }

  return { attachSession, requireSession };
}