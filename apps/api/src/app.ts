import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { loadConfig, type ApiConfig } from './config';
import { createPrismaClient } from './lib/prisma';
import { createAuthMiddleware } from './core/auth-middleware';
import { errorHandler } from './core/error-handler';
import { authRouter } from './modules/auth/auth.routes';
import { sitesRouter } from './modules/sites/sites.routes';
import { pagesRouter } from './modules/pages/pages.routes';
import { documentsRouter } from './modules/documents/documents.routes';
import { publicDocumentsRouter } from './modules/documents/documents.public';
import { publicSitesRouter } from './modules/documents/documents.public-sites';
import { mediaRouter } from './modules/media/media.routes';
import { ChatService } from './modules/chat/chat.service';
import { chatRouter } from './modules/chat/chat.routes';
import { logger } from './lib/logger';

export function createApp(
  config: ApiConfig,
  prisma: PrismaClient,
  onDocumentSaved: (pageId: string, savedAt: Date, userId: string) => void
): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '8mb' }));
  app.use(cookieParser());

  // Request id + structured access log.
  app.use((req, res, next) => {
    req.context = { requestId: Math.random().toString(36).slice(2, 10) };
    const started = Date.now();
    res.on('finish', () => {
      logger.info('request', {
        requestId: req.context.requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
      });
    });
    next();
  });

  const { attachSession, requireSession } = createAuthMiddleware({ config });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  });

  app.use(
    '/media',
    express.static(path.resolve(config.STORAGE_PATH), {
      maxAge: config.NODE_ENV === 'production' ? '7d' : 0,
      fallthrough: false,
      index: false,
    })
  );

  const apiV1 = express.Router();
  apiV1.use(attachSession);
  apiV1.use('/auth', authRouter(prisma, config));

  // Public capability probe (no session): lets the UI show "mock mode".
  const chatService = new ChatService(prisma);
  apiV1.get('/chat/health', (_req, res) => {
    res.json({ live: chatService.isLive(), model: chatService.model() });
  });

  apiV1.use(requireSession);
  apiV1.use('/sites', sitesRouter(prisma));
  apiV1.use('/sites/:siteId/pages', pagesRouter(prisma));
  apiV1.use('/documents', documentsRouter(prisma, onDocumentSaved));
  apiV1.use('/sites/:siteId/media', mediaRouter(prisma, {
    storagePath: config.STORAGE_PATH,
    maxUploadBytes: config.MAX_UPLOAD_MB * 1024 * 1024,
  }));
  apiV1.use('/chat', chatRouter(prisma, chatService));

  // Public (unauthenticated) read for server-side rendering of published pages.
  // Mounted BEFORE the authenticated apiV1 router so it is not gated by it.
  app.use('/api/v1/public/documents', publicDocumentsRouter(prisma));
  app.use('/api/v1/public/sites', publicSitesRouter(prisma));

  app.use('/api/v1', apiV1);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  app.use(errorHandler);
  return app;
}