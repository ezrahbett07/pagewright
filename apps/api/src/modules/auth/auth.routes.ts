import { Router } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import type { ApiConfig } from '../../config';
import { AuthService } from './auth.service';
import { asyncHandler } from '../../core/error-handler';

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80).optional(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export function authRouter(prisma: PrismaClient, config: ApiConfig): Router {
  const router = Router();
  const service = new AuthService(prisma, config);

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const input = registerSchema.parse(req.body);
      const user = await service.register(input);
      res.status(201).json({ user });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const input = loginSchema.parse(req.body);
      const { user, token } = await service.login(input);
      res.cookie(config.SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.NODE_ENV === 'production',
        maxAge: config.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
        path: '/',
      });
      res.json({ user });
    })
  );

  router.post('/logout', (_req, res) => {
    res.clearCookie(config.SESSION_COOKIE_NAME, { path: '/' });
    res.json({ success: true });
  });

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      if (!req.session) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not signed in' } });
        return;
      }
      const user = await service.me(req.session);
      res.json({ user });
    })
  );

  return router;
}