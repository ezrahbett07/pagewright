# Pagewright

A lean visual website builder/CMS: create sites, compose pages from blocks on a
drag-and-drop canvas, and publish instantly. Built as a focused successor to
sukit-v1 — one Next.js app, one Prisma schema, no plugin marketplace.

## Stack

- **Next.js 16** (App Router, webpack build) + **React 19** + **TypeScript 5.9**
- **Tailwind CSS 4** via `@tailwindcss/postcss`
- **Prisma 6** + **PostgreSQL** (single schema in `prisma/schema.prisma`)
- **NextAuth v5** credentials auth (JWT sessions)
- **Zustand 5** builder store (sections → columns → blocks, undo/redo)
- **Vitest 4** for unit tests
- pnpm 8 + Turborepo (workspace: `apps/web`, `packages/blocks`)

## Requirements

- Node.js 20+ (developed on 24)
- pnpm 8 (`npm i -g pnpm`)
- A PostgreSQL database (local or hosted)

## Setup

```bash
# 1. Install dependencies (auto-generates the Prisma client)
pnpm install

# 2. Configure environment
cp .env.example .env
#    - set DATABASE_URL to your Postgres instance
#    - NEXTAUTH_SECRET is pre-filled in .env.example; rotate it for real use

# 3. Create the schema and seed demo data
pnpm db:push          # or: pnpm db:migrate (requires migrations — see below)
pnpm db:seed          # demo@pagewright.dev / demo1234

# 4. Run
pnpm dev              # http://localhost:3100
```

### Migrations

The Prisma client is generated automatically on `pnpm install`. To create your
first migration once a database is reachable:

```bash
pnpm db:migrate       # prisma migrate dev — creates migrations/ and applies them
```

For CI/production-style deploys use `pnpm db:deploy`.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Start the web app (port 3100, `PORT` env overrides) |
| `pnpm build` | Turbo build (web app → `next build --webpack`) |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | Full workspace checks |
| `pnpm db:seed` | Seed the demo user, site, and pages |
| `pnpm db:studio` | Prisma Studio |

## Builder model

- **Sections** stack vertically; each section holds **columns** on a 12-column
  grid; each column holds **blocks**.
- **Blocks** are registered in `apps/web/lib/builder/registry.ts` with default
  props, declarative field schemas, and a renderer in
  `apps/web/components/blocks/BlockView.tsx`. 8 core blocks: heading, text,
  button, image, list, spacer, divider, HTML.
- **Responsive overrides**: editing while the tablet/phone viewport is active
  writes to `block.responsive.{tablet,phone}` (props/styles) and overrides are
  resolved at render time. Desktop edits always write base values.
- **Saving**: the API `PUT /api/pages/[pageId]` replaces the whole document
  tree transactionally; the builder autosaves 5s after the last change
  (Ctrl/Cmd+S saves immediately).

## Published sites

Published pages render server-side at `/s/{siteSlug}/{pageSlug}`; the site home
page redirects to the published home page. Media uploads are stored on local
disk under `apps/web/public/media`.

## Notes for this machine

- Turbopack segfaults (0xC0000005) on the primary dev machine, so the build
  uses webpack. Flip `apps/web/package.json` if that gets fixed.
- Running many `tsc` processes in parallel crashes on this machine. Use
  `pnpm typecheck --concurrency=1` (same for lint/build when memory is tight),
  optionally with `NODE_OPTIONS=--max-old-space-size=6144`.