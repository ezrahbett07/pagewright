import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { DocumentsService } from './documents.service';
import { asyncHandler } from '../../core/error-handler';

export function documentsRouter(
  prisma: PrismaClient,
  onSaved: DocumentsSavedHandler
): Router {
  const router = Router();
  const service = new DocumentsService(prisma, { onSaved });

  router.get(
    '/:pageId',
    asyncHandler(async (req, res) => {
      const document = await service.load(String(req.params.pageId), req.session!.sub);
      res.json({ document });
    })
  );

  router.put(
    '/:pageId',
    asyncHandler(async (req, res) => {
      const body = req.body as { document?: unknown } | null;
      if (!body?.document) {
        res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Missing document' } });
        return;
      }
      const savedAt = await service.save(
        String(req.params.pageId),
        req.session!.sub,
        body.document as Parameters<DocumentsService['save']>[2]
      );
      res.json({ savedAt: savedAt.toISOString() });
    })
  );

  return router;
}

export type DocumentsSavedHandler = (
  pageId: string,
  savedAt: Date,
  userId: string
) => void;