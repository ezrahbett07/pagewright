// Boots an embedded Postgres in the background and keeps it running so other
// terminals/scripts can point DATABASE_URL at it. Usage:
//   node scripts/dev-pg.mjs            (start; Ctrl+C to stop)
//   node scripts/dev-pg.mjs stop       (stop by recorded PID)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { default as EmbeddedPostgres } from 'embedded-postgres';
import { fileURLToPath } from 'node:url';

const PORT = 5433;
const DATABASE_URL = `postgresql://postgres:password@localhost:${PORT}/pagewright`;
const command = process.argv[2] ?? 'start';
const pidFile = fileURLToPath(new URL('../.pgdata/pg.pid', import.meta.url));

if (command === 'stop') {
  if (!existsSync(pidFile)) {
    console.log('no running instance recorded');
    process.exit(0);
  }
  const pid = Number(readFileSync(pidFile, 'utf8'));
  try {
    process.kill(pid);
    console.log(`stopped embedded postgres (pid ${pid})`);
  } catch (error) {
    console.log(`could not stop pid ${pid}:`, error instanceof Error ? error.message : error);
  }
  process.exit(0);
}

const pg = new EmbeddedPostgres({
  databaseDir: fileURLToPath(new URL('../.pgdata', import.meta.url)),
  user: 'postgres',
  password: 'password',
  port: PORT,
  persistent: true,
});

await pg.initialise();
await pg.start();
await pg.createDatabase('pagewright');

writeFileSync(pidFile, String(process.pid));
console.log(`EMBEDDED_PG_READY ${DATABASE_URL}`);

async function stop() {
  await pg.stop();
  process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

setInterval(() => {}, 1 << 30);