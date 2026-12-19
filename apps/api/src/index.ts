import http from 'node:http';
import { loadConfig } from './config';
import { createPrismaClient } from './lib/prisma';
import { createApp } from './app';
import { createRealtimeGateway } from './modules/realtime/realtime';
import { logger } from './lib/logger';

const config = loadConfig();
const prisma = createPrismaClient(config);

const app = createApp(config, prisma, (pageId, savedAt, userId) => {
  realtime.emitDocumentSaved(pageId, savedAt, userId);
});

const server = http.createServer(app);

const realtime = createRealtimeGateway(server, prisma, config);

server.listen(config.PORT, () => {
  logger.info('api listening', {
    port: config.PORT,
    env: config.NODE_ENV,
    webOrigin: config.WEB_ORIGIN,
  });
});

async function shutdown(signal: string) {
  logger.info('shutting down', { signal });
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('unhandled rejection', { reason: String(reason) });
});