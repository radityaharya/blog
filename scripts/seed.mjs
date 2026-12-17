#!/usr/bin/env bun
// Seed D1 + R2 from the legacy Astro content in ./content.
//   bun scripts/seed.mjs --local    (default)
//   bun scripts/seed.mjs --remote
// Idempotent: posts/pages are upserted by slug, assets re-uploaded under content/<file>.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { execFileSync } from 'node:child_process'
import matter from 'gray-matter'

const target = process.argv.includes('--remote') ? '--remote' : '--local'
const root = new URL('..', import.meta.url).pathname
const C = join(root, 'content')

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-')
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const words = (s) => s.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length

/** Strip MDX-only syntax that lives outside fenced code (imports, JSX component tags). */
function cleanMdx(body) {
  const out = []
  let inFence = false
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
    if (!inFence) {
      if (/^import\s.+from\s+['"].+['"];?\s*$/.test(line)) continue
      if (/^\s*<[A-Z][A-Za-z]*[^>]*\/>\s*$/.test(line)) continue
    }
    out.push(line)
  }
  return out
    .join('\n')
    .replace(/\]\(\.\.\/assets\/([^)]+)\)/g, '](/media/content/$1)')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function wrangler(args, opts = {}) {
  return execFileSync('bunx', ['wrangler', ...args], { cwd: root, stdio: opts.quiet ? 'pipe' : 'inherit' })
}

// ── assets → R2 ──
const assets = readdirSync(join(C, 'assets'))
const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
const sql = []
const now = Date.now()
for (const f of assets) {
  const key = `content/${f}`
  const ct = types[extname(f).toLowerCase()] ?? 'application/octet-stream'
  console.log(`r2 ← ${key}`)
  wrangler(['r2', 'object', 'put', `blog-media/${key}`, `--file=${join(C, 'assets', f)}`, `--content-type=${ct}`, '--cache-control=public, max-age=31536000, immutable', target], { quiet: true })
  const size = readFileSync(join(C, 'assets', f)).length
  sql.push(
    `INSERT INTO media (key, filename, content_type, size, created_at) VALUES (${q(key)}, ${q(f)}, ${q(ct)}, ${size}, ${now}) ON CONFLICT (key) DO UPDATE SET size = excluded.size;`,
  )
}

// ── posts ──
const coverFor = (body) => body.match(/\]\(\/media\/(content\/[^)]+)\)/)?.[1] ?? null
for (const f of readdirSync(join(C, 'blog'))) {
  const { data, content } = matter(readFileSync(join(C, 'blog', f), 'utf8'))
  const slug = f.replace(/\.(mdx?|md)$/, '')
  const body = cleanMdx(content)
  const published = new Date(data.publishDate).getTime()
  const updated = data.updatedDate ? new Date(data.updatedDate).getTime() : published
  const id = `legacy-${slug}`
  const status = data.draft ? 'draft' : 'published'
  sql.push(
    `INSERT INTO posts (id, slug, title, excerpt, body, cover_key, status, featured, reading_minutes, seo_title, seo_description, published_at, created_at, updated_at)
     VALUES (${q(id)}, ${q(slug)}, ${q(data.title)}, ${q(data.excerpt ?? null)}, ${q(body)}, ${q(coverFor(body))}, ${q(status)}, ${data.isFeatured ? 1 : 0}, ${Math.max(1, Math.round(words(body) / 220))}, ${q(data.seo?.title ?? null)}, ${q(data.seo?.description ?? null)}, ${published}, ${published}, ${updated})
     ON CONFLICT (slug) DO UPDATE SET title = excluded.title, excerpt = excluded.excerpt, body = excluded.body, cover_key = excluded.cover_key,
       featured = excluded.featured, reading_minutes = excluded.reading_minutes, seo_title = excluded.seo_title, seo_description = excluded.seo_description,
       published_at = excluded.published_at, updated_at = excluded.updated_at;`,
  )
  sql.push(`DELETE FROM post_tags WHERE post_id = (SELECT id FROM posts WHERE slug = ${q(slug)});`)
  for (const name of [...new Set((data.tags ?? []).map((t) => String(t).trim()).filter(Boolean))]) {
    const ts = slugify(name)
    sql.push(`INSERT INTO tags (slug, name) VALUES (${q(ts)}, ${q(name)}) ON CONFLICT (slug) DO NOTHING;`)
    sql.push(
      `INSERT OR IGNORE INTO post_tags (post_id, tag_slug) SELECT id, ${q(ts)} FROM posts WHERE slug = ${q(slug)};`,
    )
  }
}

// ── pages ──
const navOrder = { about: 1, contact: 2 }
for (const f of readdirSync(join(C, 'pages'))) {
  const { data, content } = matter(readFileSync(join(C, 'pages', f), 'utf8'))
  const slug = f.replace(/\.(mdx?|md)$/, '')
  sql.push(
    `INSERT INTO pages (slug, title, body, seo_description, show_in_nav, nav_order, updated_at)
     VALUES (${q(slug)}, ${q(data.title)}, ${q(cleanMdx(content))}, ${q(data.seo?.description ?? null)}, 1, ${navOrder[slug] ?? 9}, ${now})
     ON CONFLICT (slug) DO UPDATE SET title = excluded.title, body = excluded.body, seo_description = excluded.seo_description;`,
  )
}

// ── projects (curated; GitHub fills in stars/language/desc at runtime) ──
const projects = [
  ['uptime-kuma-rn', 'Uptime Kuma Mobile', 1],
  ['flowify', 'Flowify', 1],
  ['tunneldock', 'TunnelDock', 1],
  ['trakt-calendar', 'Trakt Calendar', 0],
  ['ryo', 'Ryo', 0],
]
projects.forEach(([repo, name, featured], i) => {
  sql.push(
    `INSERT INTO projects (id, name, repo, featured, hidden, sort_order, updated_at) VALUES (${q(`seed-${repo}`)}, ${q(name)}, ${q(repo)}, ${featured}, 0, ${i}, ${now}) ON CONFLICT (id) DO NOTHING;`,
  )
})

mkdirSync(join(root, '.wrangler'), { recursive: true })
const file = join(root, '.wrangler', 'seed.sql')
writeFileSync(file, sql.join('\n'))
console.log(`d1 ← ${sql.length} statements (${target})`)
wrangler(['d1', 'execute', 'DB', target, `--file=${file}`, '--yes'])
console.log('done')
