# radityaharya.com — v4

Personal site and blog for Raditya Harya. Rebuilt as a fast, server-rendered
"sticker press" site: cream paper, ink outlines, hard offset shadows, pastel
die-cut stickers and a tangerine accent.

Live at [radityaharya.com](https://radityaharya.com).

## Stack

- **Framework** — [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router + TanStack Query, SSR + server functions)
- **Runtime** — Cloudflare Workers via `@cloudflare/vite-plugin`
- **Database** — Cloudflare D1 (`env.DB`), SQL migrations in `migrations/`
- **Media** — Cloudflare R2 (`env.MEDIA`), streamed at `/media/<key>` with immutable caching and range support
- **KV** — Cloudflare KV (`env.BLOG_KV`) for GitHub API caching
- **Styling** — Tailwind CSS v4, Base UI (`@base-ui/react`) primitives, self-hosted Fontsource fonts
- **Markdown** — `marked` + Shiki (server-side rendering with copy buttons and TOCs)
- **OG images** — dynamic 1200×630 PNGs rendered with `workers-og` (satori + resvg-wasm) at `/og/<slug>.png`, cached in R2
- **Package manager / scripts** — **bun** (`bun add`, `bunx`). Vite itself runs on Node.

## Local development

The dev server is expected to run inside the `blog-v4` zellij session on
`100.101.101.101:3000` (hot reload enabled):

```bash
bun install
bun run dev
# → http://100.101.101.101:3000
# logs: zellij --session blog-v4 action dump-screen -p terminal_0 | tail -40
```

Local D1/R2 state lives under `.wrangler/state/`. The admin password in
`.dev.vars` is `dev`. Sign in at `/admin/login`.

### Useful scripts

| Script                          | What it does                                                        |
| ------------------------------- | ------------------------------------------------------------------- |
| `bun run dev`                   | Vite dev server on `100.101.101.101:3000`                           |
| `bun run build`                 | Production build (client + SSR bundles)                             |
| `bun run preview`               | Build + preview the Worker locally                                  |
| `bun run typecheck`             | `tsc --noEmit`                                                      |
| `bun run db:migrate:local`      | Apply D1 migrations locally                                         |
| `bun run db:migrate:remote`     | Apply D1 migrations to production D1                                |
| `bun run seed` / `seed:local`   | Import legacy content from `content/` into local D1 + R2            |
| `bun run seed:remote`           | Same, against production D1 + R2                                    |
| `bun run cf-typegen`            | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc`        |
| `bun run deploy`                | Build + `wrangler deploy`                                           |
| `bun scripts/gen-og-assets.mjs` | Refresh OG fonts and resized mascot PNGs from Fontsource / stickers |

### Seeding

`scripts/seed.mjs` reads the legacy Astro MDX content in `content/` and upserts
posts, pages, tags, projects, and media into D1/R2. It is idempotent (posts and
pages are keyed by slug, R2 assets under `content/<file>`).

```bash
bun run seed:local          # local D1 + R2 (default)
bun run seed:remote         # production D1 + R2 — requires wrangler auth
```

The local database currently seeds 14 posts, 2 pages, and 5 projects.

## Environment & secrets

Bindings and vars are declared in `wrangler.jsonc`. Secrets are set with
`wrangler secret put <NAME>` (locally read from `.dev.vars`):

| Name                  | Purpose                                                                              |
| --------------------- | ------------------------------------------------------------------------------------ |
| `ADMIN_PASSWORD`      | First password for `/admin`. Changing it in Settings replaces it with a hash in D1    |
| `SESSION_SECRET`      | HMAC key for signing admin session cookies                                           |
| `GITHUB_ACCESS_TOKEN` | Optional token for GitHub repo / activity / now-playing fetches (higher rate limits) |

Public vars: `SITE_URL` (canonical origin, `https://radityaharya.com`) and
`GITHUB_USERNAME`.

`.dev.vars`, `.env*` and `.wrangler/` are gitignored — never commit secrets.

## Project layout

```
src/
  routes/
    __root.tsx            head defaults, JSON-LD Person/WebSite, theme script
    _site.tsx             public shell (header, nav, footer)
    _site/                home, blog index/post, pages, projects, tags
    admin/                CMS routes (auth-gated, code-split)
    og/$.ts               GET /og/<slug>.png dynamic OG cards
    media/$.ts            R2 media streaming
    robots.txt, rss.xml, sitemap.xml
  server/
    fns/                  server functions (posts, site, github)
    og.ts                 satori/resvg OG renderer + R2 cache
    auth.ts, session.ts   admin auth middleware + signed sessions
    markdown.ts           marked + Shiki + TOC/anchor/copy-button rendering
    env.ts                Cloudflare bindings
  lib/
    queries.ts            all TanStack Query options + keys (single source of truth)
    seo.ts                seo() head helper, ogImagePath, JSON-LD builders
    types.ts              shared DTOs
  components/
    ui/                   Base UI primitives (button, dialog, menu, tabs, toast…)
    site/                 public site components
    admin/                CMS shell, editor, media picker…
  styles.css              Tailwind v4 theme tokens + sticker-press utilities
public/
  stickers/               mascot + die-cut sticker art (webp/png)
  fonts/                  WOFF fonts for OG rendering
  og-assets/              resized mascot PNGs for OG rendering
  _headers                Cloudflare static asset cache headers
  site.webmanifest        PWA manifest
scripts/                  seed, sticker generation, OG asset generation
migrations/               D1 SQL migrations
wrangler.jsonc            Worker, D1, R2, KV, smart placement config
```

## CMS overview

The CMS lives at `/admin` and is protected by the signed session cookie
(`ADMIN_PASSWORD` + `SESSION_SECRET`; all admin server functions are wrapped in
the `adminOnly` middleware).

- **Dashboard** — published/draft counts, totals, and top posts by views/likes.
- **Posts** — list, create, edit with a CodeMirror Markdown editor (toolbar, live
  server-rendered preview, tags, cover picker, SEO title/description, featured
  toggle, draft/published). Saving keeps up to 30 revisions; revisions can be
  viewed and restored. Slugs are sanitized and checked for uniqueness.
- **Pages** — standalone pages (e.g. about, contact) with nav visibility/order.
- **Projects** — curated projects merged with live GitHub metadata.
- **Media** — upload images to R2 (up to 25 MB, with dimensions/alt text),
  browse, copy URL, edit alt text, delete.
- **Settings** — site name, tagline, hero copy, location, email, socials, and
  the `/now` page content.

Public content is served through TanStack Query; loaders call
`queryClient.ensureQueryData(query())` so SSR data dehydrates into the client
cache, and mutations update optimistically then invalidate `qk.content` and
`qk.admin`.

## SEO & social cards

- `src/lib/seo.ts` exports `seo({ title, description, image, path, type,
publishedTime, modifiedTime, tags, noindex, jsonLd })` which returns
  `{ meta, links }` for a route's `head()` — including the
  `%s · Raditya Harya` title template, canonical link, Open Graph, Twitter
  card, and article metadata. It also exports `ogImagePath(slug)`,
  `articleJsonLd`, `pageJsonLd`, `breadcrumbJsonLd`, and site-wide
  `personJsonLd` / `websiteJsonLd` (already wired into `__root.tsx`).
- Dynamic OG cards: `GET /og/<slug>.png` renders a 1200×630 sticker-press PNG
  for a published post, page, or `home`. Rendered PNGs are cached in R2 under
  `og/<slug>-<updatedAt>.png` with `Cache-Control: public, max-age=86400`.
- `robots.txt`, `sitemap.xml`, and `rss.xml` are generated server-side from D1.

## Performance notes

- `public/_headers` marks `/assets/*`, `/stickers/*`, and `/fonts/*` immutable
  for a year; icons and the manifest get shorter caching.
- Fonts are self-hosted via Fontsource with `font-display: swap`; Dela Gothic
  One and Zen Kaku Gothic New 500 are preloaded in `__root.tsx`.
- TanStack Router auto code-splitting keeps admin/CodeMirror/Shiki admin code
  out of the public entry chunks; public routes only load their own chunks.
- Cloudflare smart placement is enabled in `wrangler.jsonc` so the Worker runs
  near D1/R2.

## Deployment

`.github/workflows/deploy.yml` runs on pushes to `main` and `v4` (and manual
dispatch):

1. `bun install --frozen-lockfile`
2. `bunx tsc --noEmit`
3. `bun run build`
4. `bunx wrangler d1 migrations apply DB --remote`
5. `bunx wrangler deploy`
6. `bun scripts/sync-domains.mjs` (re-attaches page subdomains)

Required GitHub repository secrets: `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`. The Worker is configured as `radityaharya-v4` with the
custom domain `v4.radityaharya.com` in `wrangler.jsonc`. The API token needs
*Account · Workers Scripts · Edit* and *Account · D1 · Edit*, plus *Zone · Zone ·
Read* so the page subdomain sync can look up the zone.

## License

- Code: GNU General Public License v3.0 — see [LICENSE-GPL-3.0](./LICENSE-GPL-3.0).
- Content: Creative Commons Attribution 4.0 International — see [LICENSE-CC-BY-4.0](./LICENSE-CC-BY-4.0).
