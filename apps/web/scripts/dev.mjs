import { spawn } from 'child_process';
import { networkInterfaces } from 'os';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';

const require = createRequire(import.meta.url);

const port = process.env.PORT || 3100;

// Next.js only reads .env from its own app directory, but this monorepo keeps
// the canonical env file at the root (so prisma/tsx and Next agree). Forward
// root values into the Next child process (existing env wins).
function loadRootEnv() {
  const rootEnvPath = fileURLToPath(new URL('../../.env', import.meta.url));
  if (!existsSync(rootEnvPath)) return {};
  const env = {};
  for (const line of readFileSync(rootEnvPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) env[key] = value;
  }
  return env;
}

function getNetworkIP() {
  const ifaces = networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function start() {
  const ip = getNetworkIP();
  const localUrl = `http://localhost:${port}`;
  const networkUrl = `http://${ip}:${port}`;

  console.log('');
  console.log('  ▲ Pagewright Dev Server');
  console.log('');
  console.log(`  Local:    ${localUrl}`);
  console.log(`  Network:  ${networkUrl}`);
  console.log('');

  // Spawn node directly with the resolved next binary — more reliable on
  // Windows than going through npx/pnpm.cmd.
  const next = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '0.0.0.0', '--port', String(port)],
    {
      stdio: 'inherit',
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...loadRootEnv(), ...process.env, PORT: String(port) },
    }
  );

  next.on('exit', (code) => process.exit(code ?? 0));
}

start();