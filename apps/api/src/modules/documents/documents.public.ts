import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { DocumentsService } from './documents.service';
import { asyncHandler } from '../../core/error-handler';

// Public document reads: no session required, published pages only.
export function publicDocumentsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new DocumentsService(prisma);

  router.get(
    '/:siteSlug/:pageSlug',
    asyncHandler(async (req, res) => {
      const document = await service.loadPublished(
        String(String(req.params.siteSlug)),
        String(String(req.params.pageSlug))
      );
      if (!document) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Page not found' } });
        return;
      }
      res.json({ document });
    })
  );

  return router;
}