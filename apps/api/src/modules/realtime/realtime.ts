// Socket.IO gateway: authenticated page rooms with document-save broadcast
// and lightweight presence. Clients join `page:{pageId}` after the server
// verifies the page belongs to the socket's user.

import { Server as HttpServer } from 'node:http';
import { Server as SocketServer, type Socket } from 'socket.io';
import type { PrismaClient } from '@prisma/client';
import { verifySessionToken } from '../../lib/jwt';
import { logger } from '../../lib/logger';
import type { ApiConfig } from '../../config';

export interface RealtimeGateway {
  emitDocumentSaved: (pageId: string, savedAt: Date, userId: string) => void;
}

interface AuthedSocket extends Socket {
  userId?: string;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

export function createRealtimeGateway(
  httpServer: HttpServer,
  prisma: PrismaClient,
  config: ApiConfig
): RealtimeGateway {
  const io = new SocketServer(httpServer, {
    cors: { origin: config.WEB_ORIGIN, credentials: true },
    path: '/realtime',
  });

  io.use((socket, next) => {
    const cookies = parseCookies(socket.request.headers.cookie);
    const header = socket.request.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = bearer ?? cookies[config.SESSION_COOKIE_NAME];
    const session = token ? verifySessionToken(token, config) : null;
    if (!session) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    (socket as AuthedSocket).userId = session.sub;
    next();
  });

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    logger.debug('socket connected', { socketId: socket.id, userId: socket.userId });

    socket.on(
      'page:join',
      async (payload: { pageId?: string }, ack?: (result: { ok: boolean; error?: string }) => void) => {
        const pageId = payload?.pageId;
        if (!pageId || !socket.userId) {
          ack?.({ ok: false, error: 'MISSING_PAGE' });
          return;
        }
        const page = await prisma.page.findFirst({
          where: { id: pageId, site: { userId: socket.userId } },
          select: { id: true },
        });
        if (!page) {
          ack?.({ ok: false, error: 'NOT_FOUND' });
          return;
        }
        const room = `page:${pageId}`;
        await socket.join(room);
        ack?.({ ok: true });

        // Presence: tell the room someone new arrived.
        const members = await io.in(room).fetchSockets();
        io.to(room).emit('presence:update', { pageId, members: members.length });
      }
    );

    socket.on('page:leave', (payload: { pageId?: string }) => {
      if (payload?.pageId) void socket.leave(`page:${payload.pageId}`);
    });

    socket.on('disconnect', () => {
      logger.debug('socket disconnected', { socketId: socket.id });
    });
  });

  return {
    emitDocumentSaved: (pageId, savedAt, userId) => {
      io.to(`page:${pageId}`).emit('document:saved', {
        pageId,
        savedAt: savedAt.toISOString(),
        by: userId,
      });
    },
  };
}