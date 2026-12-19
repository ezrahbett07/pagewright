// Debug harness: boot API + web, publish a page, hit the public routes, and
// capture the web server's stderr so the 500 can be diagnosed.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WEB_DIR = fileURLToPath(new URL('../apps/web', import.meta.url));
const PG_PORT = 5433;
const API_PORT = 4100;
const WEB_PORT = 3101;
const DATABASE_URL = `postgresql://postgres:password@localhost:${PG_PORT}/pagewright`;
const nodeBin = process.execPath;
const OUT = fileURLToPath(new URL('../debug-out.txt', import.meta.url));

const lines = [];
const log = (s) => { lines.push(s); console.log(s); };
const finish = () => { writeFileSync(OUT, lines.join('\n') + '\n'); process.exit(0); };

async function waitForHealth(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { if ((await fetch(url)).ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  const { default: EmbeddedPostgres } = await import(
    pathToFileURL(`${ROOT}/node_modules/embedded-postgres/dist/index.js`).href
  );
  const pg = new EmbeddedPostgres({
    databaseDir: fileURLToPath(new URL('../.pgdata-debug', import.meta.url)),
    user: 'postgres', password: 'password', port: PG_PORT, persistent: false,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('pagewright');
  log('PASS embedded postgres boots');

  const env = { ...process.env, DATABASE_URL };
  const { spawnSync } = await import('node:child_process');
  for (const args of [
    ['node_modules/prisma/build/index.js', 'db', 'push', '--schema', 'prisma/schema.prisma', '--accept-data-loss'],
    ['node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts'],
  ]) {
    const r = spawnSync(nodeBin, args, { cwd: ROOT, env, encoding: 'utf8' });
    log(`${args[1]}: status=${r.status}`);
  }

  const api = spawn(nodeBin, ['node_modules/tsx/dist/cli.mjs', 'apps/api/src/index.ts'], {
    cwd: ROOT,
    env: { ...env, PORT: String(API_PORT), API_JWT_SECRET: 'dbg-secret-32-chars-minimum-abcdef', NODE_ENV: 'development' },
    stdio: 'ignore',
  });

  const webErr = [];
  const web = spawn(nodeBin, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(WEB_PORT)], {
    cwd: WEB_DIR,
    env: { ...process.env, PORT: String(WEB_PORT), API_URL: `http://localhost:${API_PORT}`, NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}`, NEXTAUTH_URL: `http://localhost:${WEB_PORT}`, NODE_ENV: 'development' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  web.stderr.on('data', (d) => webErr.push(d.toString()));

  const apiBase = `http://localhost:${API_PORT}`;
  const webBase = `http://localhost:${WEB_PORT}`;
  log(`api boots: ${await waitForHealth(`${apiBase}/health`)}`);

  let ready = false;
  for (let i = 0; i < 90 && !ready; i += 1) {
    try { ready = (await fetch(`${webBase}/login`)).status === 200; } catch {}
    if (!ready) await new Promise((r) => setTimeout(r, 1000));
  }
  log(`web boots: ${ready}`);

  const email = `dbg-${Date.now()}@example.com`;
  await fetch(`${apiBase}/api/v1/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password-1234', name: 'D' }),
  });
  const login = await fetch(`${apiBase}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password-1234' }),
  });
  const cookie = login.headers.getSetCookie().join('; ');
  const auth = { Cookie: cookie, 'Content-Type': 'application/json' };

  const site = await (await fetch(`${apiBase}/api/v1/sites`, {
    method: 'POST', headers: auth, body: JSON.stringify({ name: 'Dbg Site' }),
  })).json();
  const page = await (await fetch(`${apiBase}/api/v1/sites/${site.site.id}/pages`, {
    method: 'POST', headers: auth, body: JSON.stringify({ title: 'Dbg Page' }),
  })).json();

  await fetch(`${apiBase}/api/v1/documents/${page.page.id}`, {
    method: 'PUT', headers: auth,
    body: JSON.stringify({
      document: {
        ...(await (await fetch(`${apiBase}/api/v1/documents/${page.page.id}`, { headers: auth })).json()).document,
        sections: [{
          id: 'sec_dbg', sectionType: 'hero', sortOrder: 0, settings: { backgroundColor: '#1E3A5F' },
          columns: [{ id: 'col_dbg', gridRow: 1, gridCol: 1, span: 12, sortOrder: 0, settings: {},
            blocks: [{ id: 'blk_dbg', blockType: 'headingBlock', sortOrder: 0, props: { text: 'DBG PUBLIC HEADING', level: 1 }, styles: {} }] }],
        }],
      },
    }),
  });
  await fetch(`${apiBase}/api/v1/sites/${site.site.id}/pages/${page.page.id}/status`, {
    method: 'POST', headers: auth, body: JSON.stringify({ status: 'PUBLISHED' }),
  });
  log(`published: /s/${site.site.slug}/${page.page.slug}`);

  // 1. direct API public doc (sanity)
  const direct = await fetch(`${apiBase}/api/v1/public/documents/${site.site.slug}/${page.page.slug}`);
  log(`api public doc: ${direct.status}`);

  // 2. web public page
  let webPublic;
  for (let i = 0; i < 5; i += 1) {
    webPublic = await fetch(`${webBase}/s/${site.site.slug}/${page.page.slug}`);
    if (webPublic.status === 200) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  const html = await webPublic.text();
  log(`web public page: ${webPublic.status} contains heading: ${html.includes('DBG PUBLIC HEADING')}`);

  // 3. web site home
  const webHome = await fetch(`${webBase}/s/${site.site.slug}`, { redirect: 'manual' });
  log(`web site home: ${webHome.status} location=${webHome.headers.get('location')}`);

  // 4. unpublished 404 path
  const other = await (await fetch(`${apiBase}/api/v1/sites/${site.site.id}/pages`, { method: 'POST', headers: auth, body: JSON.stringify({ title: 'Hidden' }) })).json();
  const webHidden = await fetch(`${webBase}/s/${site.site.slug}/${other.page.slug}`);
  log(`web unpublished page: ${webHidden.status}`);

  // dump the web stderr (filtered)
  const errText = webErr.join('');
  const interesting = errText.split('\n').filter((l) => /Error|error|⨯|public page\]/.test(l)).slice(0, 25);
  log('---- web stderr (filtered) ----');
  for (const l of interesting) log(l);
  log('---- web stderr tail (raw) ----');
  for (const l of errText.split('\n').slice(-15)) log(l);

  api.kill(); web.kill(); await pg.stop();
  finish();
}

main().catch((e) => { log(`crashed: ${e?.stack || e}`); finish(); });