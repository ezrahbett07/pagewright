// Standalone API smoke test: boots embedded Postgres in-process, applies the
// schema, starts the API (tsx), and exercises the real HTTP surface:
// health → register → login (cookie) → me → create site → list sites →
// create page → load/save document → publish → public read.
//
// Run: node scripts/api-smoke.mjs
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5433;
const API_PORT = 4100;
const DATABASE_URL = `postgresql://postgres:password@localhost:${PORT}/pagewright`;
const nodeBin = process.execPath;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function run(command, args, cwd, env = {}) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
}

async function waitForHealth(base, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  // Start from a clean data directory (previous runs may leave a stopped cluster).
  rmSync(fileURLToPath(new URL('../.pgdata-smoke', import.meta.url)), {
    recursive: true,
    force: true,
  });

  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const pg = new EmbeddedPostgres({
    databaseDir: fileURLToPath(new URL('../.pgdata-smoke', import.meta.url)),
    user: 'postgres',
    password: 'password',
    port: PORT,
    persistent: false,
  });

  console.log('Booting embedded PostgreSQL…');
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('pagewright');
  check('embedded postgres boots', true, `port ${PORT}`);
  const env = { ...process.env, DATABASE_URL };

  try {
    const push = run(
      nodeBin,
      ['node_modules/prisma/build/index.js', 'db', 'push', '--schema', 'prisma/schema.prisma', '--accept-data-loss'],
      ROOT,
      env
    );
    check('prisma db push', push.status === 0, push.status === 0 ? '' : String(push.stderr).slice(-300));

    const seed = run(nodeBin, ['node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts'], ROOT, env);
    check('seed', seed.status === 0, seed.status === 0 ? '' : String(seed.stderr).slice(-300));

    // Start the API.
    const api = spawn(
      nodeBin,
      ['node_modules/tsx/dist/cli.mjs', 'apps/api/src/index.ts'],
      {
        cwd: ROOT,
        env: { ...env, PORT: String(API_PORT), NODE_ENV: 'development' },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    let apiLog = '';
    api.stdout.on('data', (d) => { apiLog += d; });
    api.stderr.on('data', (d) => { apiLog += d; });

    const base = `http://localhost:${API_PORT}`;
    const up = await waitForHealth(base);
    check('api boots and /health responds', up);
    if (!up) {
      console.log(apiLog.slice(-1500));
      api.kill();
      return;
    }

    const email = `smoke-${Date.now()}@example.com`;
    const password = 'smoke-password-123';

    const reg = await fetch(`${base}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'Smoke' }),
    });
    check('register', reg.status === 201, `status ${reg.status}`);

    const login = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const cookie = login.headers.getSetCookie().join('; ');
    check('login sets session cookie', login.status === 200 && Boolean(cookie), login.status === 200 ? '' : 'bad status');
    const auth = { Cookie: cookie };

    const me = await fetch(`${base}/api/v1/auth/me`, { headers: auth });
    check('me returns the session user', me.status === 200);

    const anon = await fetch(`${base}/api/v1/sites`);
    check('sites requires auth', anon.status === 401, `status ${anon.status}`);

    const site = await fetch(`${base}/api/v1/sites`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Smoke Site' }),
    });
    const siteData = await site.json();
    check('create site', site.status === 201, siteData.site?.slug ?? '');
    const siteId = siteData.site?.id ?? '';

    const page = await fetch(`${base}/api/v1/sites/${siteId}/pages`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Smoke Page' }),
    });
    const pageData = await page.json();
    check('create page', page.status === 201, pageData.page?.slug ?? '');
    const pageId = pageData.page?.id ?? '';

    const doc = await fetch(`${base}/api/v1/documents/${pageId}`, { headers: auth });
    const docData = await doc.json();
    check('load empty document', doc.status === 200);

    const save = await fetch(`${base}/api/v1/documents/${pageId}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        document: {
          ...docData.document,
          title: 'Smoke Page',
          sections: [
            {
              id: 'sec_smoke',
              sectionType: 'hero',
              sortOrder: 0,
              settings: { backgroundColor: '#1E3A5F' },
              columns: [
                {
                  id: 'col_smoke',
                  gridRow: 1,
                  gridCol: 1,
                  span: 12,
                  sortOrder: 0,
                  settings: {},
                  blocks: [
                    {
                      id: 'blk_smoke',
                      blockType: 'headingBlock',
                      sortOrder: 0,
                      props: { text: 'API smoke heading', level: 1 },
                      styles: { textAlign: 'center' },
                    },
                  ],
                },
              ],
            },
          ],
        },
      }),
    });
    check('save document', save.status === 200, await save.text());

    const pub = await fetch(`${base}/api/v1/sites/${siteId}/pages/${pageId}/status`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    check('publish page', pub.status === 200);

    const publicDoc = await fetch(
      `${base}/api/v1/public/documents/${siteData.site.slug}/${pageData.page.slug}`
    );
    const publicData = await publicDoc.json().catch(() => null);
    const okPublic =
      publicData?.document?.sections?.[0]?.columns?.[0]?.blocks?.[0]?.props?.text ===
      'API smoke heading';
    check('public document exposes saved block', okPublic, okPublic ? '' : JSON.stringify(publicData).slice(0, 300));

    const bad = await fetch(`${base}/api/v1/documents/${pageId}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ document: { title: 'x' } }),
    });
    check('invalid document rejected', bad.status === 400, `status ${bad.status}`);

    api.kill();
  } finally {
    await pg.stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) process.exitCode = 1;
}

// Removed: spawnSync is imported at the top.

main().catch((error) => {
  console.error('api-smoke crashed:', error);
  process.exitCode = 1;
});