import jwt from 'jsonwebtoken';
import type { ApiConfig } from '../config';

export interface SessionPayload {
  sub: string;
  email: string;
}

export function signSessionToken(
  payload: SessionPayload,
  config: ApiConfig
): string {
  return jwt.sign(payload, config.API_JWT_SECRET, {
    expiresIn: `${config.SESSION_TTL_DAYS}d`,
  });
}

export function verifySessionToken(
  token: string,
  config: ApiConfig
): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, config.API_JWT_SECRET);
    if (typeof decoded === 'string') return null;
    if (!decoded || typeof decoded !== 'object' || !('sub' in decoded)) return null;
    const value = decoded as { sub?: unknown; email?: unknown };
    if (typeof value.sub !== 'string' || typeof value.email !== 'string') return null;
    return { sub: value.sub, email: value.email };
  } catch {
    return null;
  }
}