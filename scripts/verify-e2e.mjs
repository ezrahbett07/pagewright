// Full-stack verification against a real embedded Postgres (dev-only).
// Boots PostgreSQL in-process on port 5433, applies the schema, seeds demo
// data, starts the API (4100) and the Next dev server (3101), and exercises
// the whole flow through the WEB app where possible:
//   boot → pages render → register → login (cookie) → dashboard → site CRUD →
//   page CRUD → builder load/save → publish → public page render (+ media).
// Prints PASS/FAIL per step; exits non-zero on any failure.
//
// Run: node scripts/verify-e2e.mjs

import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WEB_DIR = fileURLToPath(new URL('../apps/web', import.meta.url));
const API_DIR = fileURLToPath(new URL('../apps/api', import.meta.url));
const PG_PORT = 5433;
const API_PORT = 4100;
const WEB_PORT = 3101;
const DATABASE_URL = `postgresql://postgres:password@localhost:${PG_PORT}/pagewright`;
const PG_DIR = fileURLToPath(new URL('../.pgdata-e2e', import.meta.url));
const STORAGE_DIR = fileURLToPath(new URL('../storage/e2e', import.meta.url));
const nodeBin = process.execPath;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function run(command, args, cwd, env = {}) {
  return spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

async function waitForHealth(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  rmSync(PG_DIR, { recursive: true, force: true });
  rmSync(STORAGE_DIR, { recursive: true, force: true });

  const { default: EmbeddedPostgres } = await import(
    pathToFileURL(`${ROOT}/node_modules/embedded-postgres/dist/index.js`).href
  );
  const pg = new EmbeddedPostgres({
    databaseDir: PG_DIR,
    user: 'postgres',
    password: 'password',
    port: PG_PORT,
    persistent: false,
  });

  console.log('Booting embedded PostgreSQL…');
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('pagewright');
  check('embedded postgres boots', true, `port ${PG_PORT}`);

  const env = {
    ...process.env,
    DATABASE_URL,
    API_JWT_SECRET: 'e2e-secret-value-32-chars-minimum!!',
    WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
    PORT: String(API_PORT),
    NODE_ENV: 'development',
  };

  const apiProc = spawn(
    nodeBin,
    ['node_modules/tsx/dist/cli.mjs', 'apps/api/src/index.ts'],
    {
      cwd: ROOT,
      env,
      stdio: ['ignore', 'ignore', 'ignore'],
    }
  );
  apiProc.on('error', () => {});

  const webEnv = {
    ...process.env,
    PORT: String(WEB_PORT),
    NODE_ENV: 'development',
    API_URL: `http://localhost:${API_PORT}`,
    NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}`,
    NEXTAUTH_URL: `http://localhost:${WEB_PORT}`,
    NEXTAUTH_SECRET: 'unused-web-now',
  };

  const webProc = spawn(
    nodeBin,
    [
      'node_modules/next/dist/bin/next',
      'dev',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(WEB_PORT),
    ],
    {
      cwd: WEB_DIR,
      env: webEnv,
      stdio: ['ignore', 'ignore', 'ignore'],
    }
  );
  webProc.on('error', () => {});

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

    const apiBase = `http://localhost:${API_PORT}`;
    const webBase = `http://localhost:${WEB_PORT}`;

    check('api boots', await waitForHealth(`${apiBase}/health`));
    let ready = false;
    for (let i = 0; i < 60 && !ready; i += 1) {
      try {
        ready = (await fetch(`${webBase}/login`)).status === 200;
      } catch {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    check('next dev server boots', ready);
    if (!ready) return;

    const email = `e2e-${Date.now()}@example.com`;
    const password = 'e2e-password-123';

    // ── Public routes ──
    const home = await fetch(`${webBase}/`, { redirect: 'manual' });
    check('home redirects to /dashboard', home.status === 307 || home.status === 302, `status ${home.status}`);

    const loginAnon = await fetch(`${webBase}/dashboard`, { redirect: 'manual' });
    check('/dashboard requires auth (redirects to /login)', loginAnon.status === 307 || loginAnon.status === 302);

    // Seeded site is unpublished → 404 publicly.
    const seedPublic = await fetch(`${webBase}/s/demo-site/home`, { redirect: 'manual' });
    check('unpublished page 404s publicly', seedPublic.status === 404, `status ${seedPublic.status}`);

    // ── Auth ──
    const register = await fetch(`${apiBase}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'E2E' }),
    });
    check('register', register.status === 201, `status ${register.status}`);

    const login = await fetch(`${apiBase}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const cookie = login.headers.getSetCookie().join('; ');
    check('login sets session cookie', login.status === 200 && Boolean(cookie), login.status === 200 ? '' : `status ${login.status}`);
    const auth = { Cookie: cookie };

    // Web app must accept the same cookie through its own /auth/me proxy? (Web
    // renders /dashboard server-side using the API with the cookie forwarded.)
    const dashboard = await fetch(`${webBase}/dashboard`, {
      headers: auth,
      redirect: 'manual',
    });
    const dashHtml = await dashboard.text();
    check(
      'dashboard renders for signed-in user',
      dashboard.status === 200 && dashHtml.includes('Your sites'),
      `status ${dashboard.status}`
    );

    // ── Sites / pages via API (what the web app calls) ──
    const siteRes = await fetch(`${apiBase}/api/v1/sites`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'E2E Site', description: 'created by verify:e2e' }),
    });
    const siteData = await siteRes.json();
    check('create site', siteRes.status === 201, siteData.site?.slug ?? '');
    const siteId = siteData.site?.id ?? '';

    const pageRes = await fetch(`${apiBase}/api/v1/sites/${siteId}/pages`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Landing' }),
    });
    const pageData = await pageRes.json();
    check('create page', pageRes.status === 201, pageData.page?.slug ?? '');
    const pageId = pageData.page?.id ?? '';

    // ── Document round-trip ──
    const doc = await (await fetch(`${apiBase}/api/v1/documents/${pageId}`, { headers: auth })).json();
    const save = await fetch(`${apiBase}/api/v1/documents/${pageId}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        document: {
          ...doc.document,
          title: 'Landing',
          sections: [
            {
              id: 'sec_e2e',
              sectionType: 'hero',
              sortOrder: 0,
              settings: { backgroundColor: '#1E3A5F', paddingTop: 48 },
              columns: [
                {
                  id: 'col_e2e',
                  gridRow: 1,
                  gridCol: 1,
                  span: 12,
                  sortOrder: 0,
                  settings: {},
                  blocks: [
                    {
                      id: 'blk_e2e',
                      blockType: 'headingBlock',
                      sortOrder: 0,
                      props: { text: 'Built by verify:e2e', level: 1 },
                      styles: { textAlign: 'center', color: '#FFFFFF' },
                    },
                  ],
                },
              ],
            },
          ],
        },
      }),
    });
    check('save document', save.status === 200);

    const reload = await (await fetch(`${apiBase}/api/v1/documents/${pageId}`, { headers: auth })).json();
    check(
      'persistence round-trip',
      reload.document?.sections?.[0]?.columns?.[0]?.blocks?.[0]?.props?.text === 'Built by verify:e2e'
    );

    // ── Publish + public render through the WEB app ──
    const publish = await fetch(`${apiBase}/api/v1/sites/${siteId}/pages/${pageId}/status`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    check('publish page', publish.status === 200);

    let publicHtml = '';
    let publicOk = false;
    for (let i = 0; i < 20 && !publicOk; i += 1) {
      const res = await fetch(`${webBase}/s/${siteData.site.slug}/${pageData.page.slug}`, {
        redirect: 'manual',
      });
      publicHtml = await res.text();
      publicOk = res.status === 200 && publicHtml.includes('Built by verify:e2e');
    }
    check('public page renders saved content (web SSR)', publicOk);

    const siteHome = await fetch(`${webBase}/s/${siteData.site.slug}`, { redirect: 'manual' });
    check('site home redirects to published page', siteHome.status >= 300 && siteHome.status < 400);

    // ── Media upload via API ──
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const form = new FormData();
    form.set('file', new Blob([png], { type: 'image/png' }), 'pixel.png');
    const upload = await fetch(`${apiBase}/api/v1/sites/${siteId}/media`, {
      method: 'POST',
      headers: auth,
      body: form,
    });
    const uploadData = await upload.json().catch(() => null);
    check('media upload', upload.status === 201, uploadData?.media?.url ?? '');

    const mediaList = await (await fetch(`${apiBase}/api/v1/sites/${siteId}/media`, { headers: auth })).json();
    check('media list', (mediaList.media ?? []).length === 1);
  } finally {
    apiProc.kill();
    webProc.kill();
    await pg.stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error('verify-e2e crashed:', error);
  process.exitCode = 1;
});