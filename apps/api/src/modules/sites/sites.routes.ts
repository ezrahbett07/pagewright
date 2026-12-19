import { Router } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { SitesService } from './sites.service';
import { asyncHandler } from '../../core/error-handler';

const createSiteSchema = z.object({
  name: z.string().min(1).max(80),
  slug: z.string().max(80).optional(),
  description: z.string().max(280).optional(),
});

const updateSiteSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(280).optional(),
  settings: z.record(z.unknown()).optional(),
});

export function sitesRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new SitesService(prisma);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const sites = await service.list(req.session!.sub);
      res.json({ sites });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createSiteSchema.parse(req.body);
      const site = await service.create(req.session!.sub, input);
      res.status(201).json({ site });
    })
  );

  router.get(
    '/:siteId',
    asyncHandler(async (req, res) => {
      const site = await service.get(String(req.params.siteId), req.session!.sub);
      res.json({ site });
    })
  );

  router.patch(
    '/:siteId',
    asyncHandler(async (req, res) => {
      const input = updateSiteSchema.parse(req.body);
      const site = await service.update(String(req.params.siteId), req.session!.sub, input);
      res.json({ site });
    })
  );

  router.delete(
    '/:siteId',
    asyncHandler(async (req, res) => {
      await service.remove(String(req.params.siteId), req.session!.sub);
      res.json({ success: true });
    })
  );

  return router;
}