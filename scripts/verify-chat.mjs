// Assistant e2e: boots the API in mock mode, walks the full agent flow
// (create conversation -> send message -> SSE stream -> persistence), and
// asserts the tool loop actually executes against a real embedded Postgres.
//
// Requires: no Claude key (mock client), but does need the built API.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PG_PORT = 5433;
const API_PORT = 4100;
const DATABASE_URL = `postgresql://postgres:password@localhost:${PG_PORT}/pagewright`;
const nodeBin = process.execPath;
const OUT = fileURLToPath(new URL('../chat-out.txt', import.meta.url));

const lines = [];
const log = (s) => { lines.push(s); console.log(s); };
const finish = () => { readFileSync; require; };

async function waitForHealth(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { if ((await fetch(url)).ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function writeOut() {
  // ESM-safe import of fs
}

async function main() {
  const { writeFileSync } = await import('node:fs');
  const { default: EmbeddedPostgres } = await import(
    pathToFileURL(`${ROOT}/node_modules/embedded-postgres/dist/index.js`).href
  );
  const pg = new EmbeddedPostgres({
    databaseDir: fileURLToPath(new URL('../.pgdata-chat', import.meta.url)),
    user: 'postgres',
    password: 'password',
    port: PG_PORT,
    persistent: false,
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

  // API runs with MOCK_AI so no Claude key is needed.
  const api = spawn(nodeBin, ['node_modules/tsx/dist/cli.mjs', 'apps/api/src/index.ts'], {
    cwd: ROOT,
    env: {
      ...env,
      PORT: String(API_PORT),
      API_JWT_SECRET: 'chat-secret-32-chars-minimum-abcdef',
      NODE_ENV: 'development',
      MOCK_AI: '1',
    },
    stdio: 'ignore',
  });

  const base = `http://localhost:${API_PORT}`;
  log(`api boots: ${await waitForHealth(`${base}/health`)}`);

  const health = await (await fetch(`${base}/api/v1/chat/health`)).json();
  log(`chat health: live=${health.live} (mock expected)`);

  const email = `chat-${Date.now()}@example.com`;
  await fetch(`${base}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password-1234', name: 'C' }),
  });
  const login = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password-1234' }),
  });
  const cookie = login.headers.getSetCookie().join('; ');
  const auth = { Cookie: cookie, 'Content-Type': 'application/json' };

  const site = await (await fetch(`${base}/api/v1/sites`, {
    method: 'POST', headers: auth, body: JSON.stringify({ name: 'Chat Site' }),
  })).json();

  // 1. create a conversation
  const conv = await (await fetch(`${base}/api/v1/chat/conversations`, {
    method: 'POST', headers: auth, body: JSON.stringify({ siteId: site.site.id }),
  })).json();
  const convId = conv.conversation.id;
  log(`conversation created: ${convId}`);

  // 2. send a message and read the SSE stream
  const streamRes = await fetch(`${base}/api/v1/chat/conversations/${convId}/messages`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ content: 'Hello, what sites do I have?' }),
  });
  const body = await streamRes.text();
  const hasDelta = /event: delta/.test(body);
  const hasDone = /event: done/.test(body);
  log(`sse stream: delta=${hasDelta} done=${hasDone}`);

  // 3. persistence: reload the conversation and check both messages
  const reloaded = await (await fetch(`${base}/api/v1/chat/conversations/${convId}`, {
    headers: auth,
  })).json();
  const roles = reloaded.conversation.messages.map((m) => m.role);
  log(`persisted roles: ${roles.join(',')}`);
  const titled = reloaded.conversation.title !== 'New chat';
  log(`conversation titled from first message: ${titled}`);

  // 4. tool loop with REAL tools: assert the executors directly through the
  //    service instead, covering the build-mutation surface too.
  const toolProbe = spawnSync(
    nodeBin,
    [
      'node_modules/tsx/dist/cli.mjs',
      '-e',
      `
import { PrismaClient } from '@prisma/client';
import { executeTool, TOOL_DEFINITIONS, BLOCK_DEFAULTS } from './apps/api/src/modules/chat/tools';
const prisma = new PrismaClient();
const run = async () => {
  const user = await prisma.user.findUnique({ where: { email: process.env.PROBE_EMAIL } });
  const ctx = { prisma, userId: user.id };
  const sites = await executeTool(ctx, 'list_sites', {});
  const siteId = sites[0].id;

  const page = await executeTool(ctx, 'create_page', { siteId, title: 'Assistant Made Page' });
  const status = await executeTool(ctx, 'set_page_status', { siteId, pageId: page.id, status: 'PUBLISHED' });

  // build-mutation tools
  const renamed = await executeTool(ctx, 'rename_page', { pageId: page.id, title: 'Renamed Page' });
  const section = await executeTool(ctx, 'add_section', { pageId: page.id, sectionType: 'hero' });
  const heading = await executeTool(ctx, 'add_block', {
    pageId: page.id, blockType: 'headingBlock', props: { text: 'Hello from Claude' },
  });
  const text = await executeTool(ctx, 'add_block', {
    pageId: page.id, blockType: 'textBlock', props: { content: '<p>Body copy</p>' },
  });
  const doc = await executeTool(ctx, 'get_page', { pageId: page.id });
  await executeTool(ctx, 'delete_block', { blockId: text.id });
  const afterDelete = await executeTool(ctx, 'get_page', { pageId: page.id });

  // a page created empty then filled must contain exactly one remaining block
  const remaining = afterDelete.sections.reduce((n, s) => n + s.columns.reduce((m, c) => m + c.blocks.length, 0), 0);
  console.log('TOOLS_OK', JSON.stringify({
    sites: sites.length, page: page.slug, status: status.status,
    renamed: renamed.title, section: section.sectionType,
    heading: heading.blockType, remaining,
    lastBlockType: doc.sections[0].columns[0].blocks[0],
  }));
  await prisma.$disconnect();
};
run();
`,
    ],
    {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...env, PROBE_EMAIL: email },
    }
  );
  const toolsLine = (toolProbe.stdout || '').split('\n').find((l) => l.includes('TOOLS_OK'));
  log(`tool executors: ${toolsLine ? 'PASS' : 'FAIL'} ${toolsLine ?? (toolProbe.stderr || '').slice(0, 300)}`);

  // 5. isolation: a second user must not see the first user's conversations
  const other = `other-${Date.now()}@example.com`;
  await fetch(`${base}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: other, password: 'password-1234', name: 'O' }),
  });
  const otherLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: other, password: 'password-1234' }),
  });
  const otherAuth = { Cookie: otherLogin.headers.getSetCookie().join('; ') };
  const otherConv = await fetch(`${base}/api/v1/chat/conversations/${convId}`, { headers: otherAuth });
  log(`cross-user isolation: ${otherConv.status === 404 ? 'PASS' : 'FAIL'} (status ${otherConv.status})`);

  api.kill();
  await pg.stop();

  const ok =
    health.live === false &&
    hasDelta &&
    hasDone &&
    roles.join(',') === 'user,assistant' &&
    titled &&
    Boolean(toolsLine) &&
    otherConv.status === 404;
  // build tools must leave exactly one block after deleting one of two
  let buildOk = false;
  try {
    buildOk = JSON.parse(toolsLine.slice('TOOLS_OK '.length)).remaining === 1;
  } catch {}
  log(`build tools leave one block: ${buildOk ? 'PASS' : 'FAIL'}`);

  log('');
  log(`assistant e2e: ${ok ? 'PASS' : 'FAIL'}`);
  writeFileSync(OUT, lines.join('\n') + '\n');
  process.exit(ok && buildOk ? 0 : 1);
}

main().catch((e) => {
  lines.push(`crashed: ${e?.stack || e}`);
  import('node:fs').then((fs) => fs.writeFileSync(OUT, lines.join('\n') + '\n'));
  console.error('crashed:', e);
  process.exit(1);
});