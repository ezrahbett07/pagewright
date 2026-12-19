// Generates the Prisma client after `pnpm install` even when DATABASE_URL
// is not set yet. Client codegen does not need a reachable database;
// migrations/seeding do. Run `pnpm db:generate` manually if this is skipped.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const url =
  process.env.DATABASE_URL ??
  'postgresql://user:password@localhost:5432/pagewright';

const result = spawnSync(
  process.execPath,
  [require.resolve('prisma/build/index.js'), 'generate', '--schema', 'prisma/schema.prisma'],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  }
);

if (result.status !== 0) {
  console.warn(
    '[pagewright] prisma generate did not succeed. Set DATABASE_URL in .env and run `pnpm db:generate`.'
  );
}