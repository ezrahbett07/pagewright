import { PrismaClient } from '@prisma/client';
import type { ApiConfig } from '../config';

declare global {
  // eslint-disable-next-line no-var
  var __pagewrightPrisma: PrismaClient | undefined;
}

export function createPrismaClient(config: ApiConfig): PrismaClient {
  if (process.env.NODE_ENV !== 'production') {
    if (!globalThis.__pagewrightPrisma) {
      globalThis.__pagewrightPrisma = new PrismaClient({
        log: config.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
      });
    }
    return globalThis.__pagewrightPrisma;
  }
  return new PrismaClient({ log: ['error'] });
}