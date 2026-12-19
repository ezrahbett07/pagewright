import type { Request } from 'express';
import type { SessionPayload } from '../lib/jwt';

export interface RequestContext {
  requestId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-interface
  namespace Express {
    interface Request {
      session?: SessionPayload;
      context: RequestContext;
    }
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    session?: SessionPayload;
    context: RequestContext;
  }
}