import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';

// Public site lookups (no session; published content only).
export function publicSitesRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/:siteSlug/home', async (req, res) => {
    const site = await prisma.site.findUnique({
      where: { slug: String(String(req.params.siteSlug)) },
      select: { id: true, slug: true },
    });
    if (!site) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Site not found' } });
      return;
    }

    const home = await prisma.page.findFirst({
      where: { siteId: site.id, status: 'PUBLISHED' },
      orderBy: [{ isHome: 'desc' }, { createdAt: 'asc' }],
      select: { slug: true },
    });
    if (!home) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No published pages' } });
      return;
    }

    res.json({ slug: home.slug });
  });

  return router;
}