import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4100),
  DATABASE_URL: z.string().min(1),
  API_JWT_SECRET: z.string().min(16, 'API_JWT_SECRET must be at least 16 chars'),
  SESSION_COOKIE_NAME: z.string().default('pagewright_session'),
  SESSION_TTL_DAYS: z.coerce.number().default(7),
  WEB_ORIGIN: z.string().default('http://localhost:3100'),
  STORAGE_PATH: z.string().default('./storage/media'),
  MAX_UPLOAD_MB: z.coerce.number().default(10),
});

export type ApiConfig = z.infer<typeof envSchema>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): ApiConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid API configuration:\n${issues}`);
  }
  return parsed.data;
}