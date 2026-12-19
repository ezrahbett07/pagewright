import { Router } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { PagesService } from './pages.service';
import { asyncHandler } from '../../core/error-handler';

const createPageSchema = z.object({
  title: z.string().min(1).max(120),
});

const renamePageSchema = z.object({
  title: z.string().min(1).max(120),
});

const statusSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
});

export function pagesRouter(prisma: PrismaClient): Router {
  const router = Router({ mergeParams: true });
  const service = new PagesService(prisma);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const pages = await service.list(String(req.params.siteId), req.session!.sub);
      res.json({ pages });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createPageSchema.parse(req.body);
      const page = await service.create(String(req.params.siteId), req.session!.sub, input.title);
      res.status(201).json({ page });
    })
  );

  router.patch(
    '/:pageId',
    asyncHandler(async (req, res) => {
      const siteId = String(req.params.siteId);
      const pageId = String(req.params.pageId);
      const input = renamePageSchema.parse(req.body);
      await service.rename(siteId, pageId, req.session!.sub, input.title);
      res.json({ success: true });
    })
  );

  router.delete(
    '/:pageId',
    asyncHandler(async (req, res) => {
      await service.remove(String(req.params.siteId), String(req.params.pageId), req.session!.sub);
      res.json({ success: true });
    })
  );

  router.post(
    '/:pageId/home',
    asyncHandler(async (req, res) => {
      await service.setHome(String(req.params.siteId), String(req.params.pageId), req.session!.sub);
      res.json({ success: true });
    })
  );

  router.post(
    '/:pageId/status',
    asyncHandler(async (req, res) => {
      const input = statusSchema.parse(req.body);
      const page = await service.setStatus(String(req.params.pageId), req.session!.sub, input.status);
      res.json({ page });
    })
  );

  return router;
}