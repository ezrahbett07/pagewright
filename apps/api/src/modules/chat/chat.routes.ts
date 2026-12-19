import { Router } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { ChatService } from './chat.service';
import { asyncHandler } from '../../core/error-handler';

const createConversationSchema = z.object({
  siteId: z.string().optional(),
});

const sendMessageSchema = z.object({
  content: z.string().min(1).max(8000),
});

export function chatRouter(prisma: PrismaClient, service: ChatService): Router {
  const router = Router();

  router.get(
    '/conversations',
    asyncHandler(async (req, res) => {
      const conversations = await service.listConversations(req.session!.sub);
      res.json({ conversations });
    })
  );

  router.post(
    '/conversations',
    asyncHandler(async (req, res) => {
      const input = createConversationSchema.parse(req.body ?? {});
      const conversation = await service.createConversation(req.session!.sub, input.siteId);
      res.status(201).json({ conversation });
    })
  );

  router.get(
    '/conversations/:conversationId',
    asyncHandler(async (req, res) => {
      const conversation = await service.getConversation(
        req.session!.sub,
        String(req.params.conversationId)
      );
      res.json({ conversation });
    })
  );

  router.delete(
    '/conversations/:conversationId',
    asyncHandler(async (req, res) => {
      const result = await service.deleteConversation(
        req.session!.sub,
        String(req.params.conversationId)
      );
      res.json(result);
    })
  );

  // SSE stream: events are `delta` (text), `tool` (tool call), `done`.
  router.post(
    '/conversations/:conversationId/messages',
    asyncHandler(async (req, res) => {
      const input = sendMessageSchema.parse(req.body ?? {});
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const send = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      try {
        await service.sendMessage(
          req.session!.sub,
          String(req.params.conversationId),
          input.content,
          (ev) => {
            if (ev.type === 'text') send('delta', { text: ev.text });
            else if (ev.type === 'tool_use') {
              send('tool', { name: ev.toolName, input: ev.toolInput });
            }
          }
        );
        send('done', { ok: true });
      } catch (error) {
        send('error', {
          message: error instanceof Error ? error.message : 'stream failed',
        });
      }
      res.end();
    })
  );

  return router;
}