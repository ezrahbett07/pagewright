import { Router } from 'express';
import multer from 'multer';
import type { PrismaClient } from '@prisma/client';
import { MediaService, ALLOWED_MIME_TYPES } from './media.service';
import { asyncHandler } from '../../core/error-handler';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
});

export function mediaRouter(prisma: PrismaClient, options: {
  storagePath: string;
  maxUploadBytes: number;
}): Router {
  const router = Router({ mergeParams: true });
  const service = new MediaService(prisma, options);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const media = await service.list(String(req.params.siteId), req.session!.sub);
      res.json({ media });
    })
  );

  router.post(
    '/',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Missing file' } });
        return;
      }
      if (!ALLOWED_MIME_TYPES.includes(req.file.mimetype)) {
        res.status(400).json({
          error: { code: 'BAD_REQUEST', message: `Unsupported type: ${req.file.mimetype}` },
        });
        return;
      }
      const media = await service.save(String(req.params.siteId), req.session!.sub, {
        bytes: req.file.buffer,
        mimetype: req.file.mimetype,
        originalname: req.file.originalname,
      });
      res.status(201).json({ media });
    })
  );

  return router;
}