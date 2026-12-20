import { createServerFn } from '@tanstack/react-start'
import { notFound } from '@tanstack/react-router'
import { z } from 'zod'
import { env } from '../env'
import { adminOnly } from '../auth'
import { renderMarkdown, slugify } from '../markdown'
import { mediaUrl } from '../media-url'
import type { DashboardStats, MediaItem, Page, Project, SiteSettings } from '#/lib/types'
import { fetchRepos } from '../github'

// ───────────────────────────── settings ─────────────────────────────

export const DEFAULT_SETTINGS: SiteSettings = {
  name: 'Raditya Harya',
  tagline: 'Software engineer',
  heroTitle: 'I build things for the web and automate the boring parts.',
  heroBody:
    "I'm Raditya, a software engineer from Indonesia. I write about web development, self-hosting, Cloudflare, and whatever I'm tinkering with lately.",
  location: 'Indonesia',
  email: 'contact@radityaharya.com',
  socials: [
    { label: 'GitHub', href: 'https://github.com/radityaharya' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/radityaharya' },
    { label: 'Bluesky', href: 'https://bsky.app/profile/radityaharya.com' },
  ],
  now: '',
  blogEnabled: false,
}

async function readSettings(): Promise<SiteSettings> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
  return row ? { ...DEFAULT_SETTINGS, ...JSON.parse(row) } : DEFAULT_SETTINGS
}

export const getSettings = createServerFn({ method: 'GET' }).handler(readSettings)

const settingsInput = z.object({
  name: z.string().min(1).max(100),
  tagline: z.string().max(200),
  heroTitle: z.string().max(300),
  heroBody: z.string().max(2000),
  location: z.string().max(100),
  email: z.string().max(200),
  socials: z.array(z.object({ label: z.string().max(40), href: z.string().max(300) })).max(12),
  now: z.string().max(5000),
  blogEnabled: z.boolean().default(false),
})

export const adminSaveSettings = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(settingsInput)
  .handler(async ({ data }) => {
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('site', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
      .bind(JSON.stringify(data))
      .run()
    return data
  })

// ───────────────────────────── pages ─────────────────────────────

interface PageRow {
  slug: string
  title: string
  body: string
  seo_description: string | null
  show_in_nav: number
  nav_order: number
  updated_at: number
}
const toPage = (r: PageRow): Page => ({
  slug: r.slug,
  title: r.title,
  body: r.body,
  seoDescription: r.seo_description,
  showInNav: !!r.show_in_nav,
  navOrder: r.nav_order,
  updatedAt: r.updated_at,
})

export const getPage = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }): Promise<Page> => {
    const row = await env.DB.prepare('SELECT * FROM pages WHERE slug = ?').bind(data.slug).first<PageRow>()
    if (!row) throw notFound()
    const { html } = await renderMarkdown(row.body)
    return { ...toPage(row), html }
  })

export const listNavPages = createServerFn({ method: 'GET' }).handler(async () => {
  const { results } = await env.DB.prepare(
    'SELECT slug, title FROM pages WHERE show_in_nav = 1 ORDER BY nav_order, title',
  ).all<{ slug: string; title: string }>()
  return results
})

export const adminListPages = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const { results } = await env.DB.prepare('SELECT * FROM pages ORDER BY nav_order, title').all<PageRow>()
    return results.map(toPage)
  })

export const adminSavePage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(
    z.object({
      originalSlug: z.string().optional(),
      slug: z.string().min(1).max(100),
      title: z.string().min(1).max(200),
      body: z.string().max(500_000),
      seoDescription: z.string().max(300).nullable().optional(),
      showInNav: z.boolean().default(false),
      navOrder: z.number().int().default(0),
    }),
  )
  .handler(async ({ data }) => {
    const slug = slugify(data.slug)
    const now = Date.now()
    const stmts = []
    if (data.originalSlug && data.originalSlug !== slug) {
      stmts.push(env.DB.prepare('DELETE FROM pages WHERE slug = ?').bind(data.originalSlug))
    }
    stmts.push(
      env.DB.prepare(
        `INSERT INTO pages (slug, title, body, seo_description, show_in_nav, nav_order, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (slug) DO UPDATE SET title = ?2, body = ?3, seo_description = ?4, show_in_nav = ?5, nav_order = ?6, updated_at = ?7`,
      ).bind(slug, data.title, data.body, data.seoDescription ?? null, data.showInNav ? 1 : 0, data.navOrder, now),
    )
    await env.DB.batch(stmts)
    return { slug }
  })

export const adminDeletePage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    await env.DB.prepare('DELETE FROM pages WHERE slug = ?').bind(data.slug).run()
    return { ok: true }
  })

// ───────────────────────────── projects ─────────────────────────────

interface ProjectRow {
  id: string
  name: string
  repo: string | null
  url: string | null
  description: string | null
  cover_key: string | null
  featured: number
  hidden: number
  sort_order: number
}
const toProject = (r: ProjectRow): Project => ({
  id: r.id,
  name: r.name,
  repo: r.repo,
  url: r.url,
  description: r.description,
  coverKey: r.cover_key,
  coverUrl: mediaUrl(r.cover_key),
  featured: !!r.featured,
  hidden: !!r.hidden,
  sortOrder: r.sort_order,
})

async function projectsMerged(includeHidden: boolean): Promise<Project[]> {
  const [{ results }, repos] = await Promise.all([
    env.DB.prepare(
      `SELECT * FROM projects ${includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY featured DESC, sort_order, name`,
    ).all<ProjectRow>(),
    fetchRepos().catch(() => []),
  ])
  const byName = new Map(repos.map((r) => [r.name.toLowerCase(), r]))
  return results.map((row) => {
    const p = toProject(row)
    const gh = p.repo ? byName.get(p.repo.toLowerCase()) : undefined
    if (!gh) return p
    return {
      ...p,
      description: p.description ?? gh.description,
      url: p.url ?? gh.homepage,
      stars: gh.stars,
      language: gh.language,
      topics: gh.topics,
      pushedAt: gh.pushedAt,
    }
  })
}

export const listProjects = createServerFn({ method: 'GET' }).handler(() => projectsMerged(false))

export const adminListProjects = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(() => projectsMerged(true))

export const adminSaveProject = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1).max(120),
      repo: z.string().max(120).nullable().optional(),
      url: z.string().max(500).nullable().optional(),
      description: z.string().max(1000).nullable().optional(),
      coverKey: z.string().nullable().optional(),
      featured: z.boolean().default(false),
      hidden: z.boolean().default(false),
      sortOrder: z.number().int().default(0),
    }),
  )
  .handler(async ({ data }) => {
    const id = data.id ?? crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO projects (id, name, repo, url, description, cover_key, featured, hidden, sort_order, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT (id) DO UPDATE SET name = ?2, repo = ?3, url = ?4, description = ?5, cover_key = ?6,
         featured = ?7, hidden = ?8, sort_order = ?9, updated_at = ?10`,
    )
      .bind(
        id,
        data.name,
        data.repo || null,
        data.url || null,
        data.description || null,
        data.coverKey ?? null,
        data.featured ? 1 : 0,
        data.hidden ? 1 : 0,
        data.sortOrder,
        Date.now(),
      )
      .run()
    return { id }
  })

export const adminDeleteProject = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(data.id).run()
    return { ok: true }
  })

export const adminReorderProjects = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ ids: z.array(z.string()).max(500) }))
  .handler(async ({ data }) => {
    if (data.ids.length)
      await env.DB.batch(
        data.ids.map((id, i) => env.DB.prepare('UPDATE projects SET sort_order = ? WHERE id = ?').bind(i, id)),
      )
    return { ok: true }
  })

// ───────────────────────────── media (R2) ─────────────────────────────

interface MediaRow {
  key: string
  filename: string
  content_type: string
  size: number
  width: number | null
  height: number | null
  alt: string | null
  created_at: number
}
const toMedia = (r: MediaRow): MediaItem => ({
  key: r.key,
  url: mediaUrl(r.key)!,
  filename: r.filename,
  contentType: r.content_type,
  size: r.size,
  width: r.width,
  height: r.height,
  alt: r.alt,
  createdAt: r.created_at,
})

export const adminListMedia = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY created_at DESC').all<MediaRow>()
    return results.map(toMedia)
  })

export const adminUploadMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error('Expected FormData')
    const file = input.get('file')
    if (!(file instanceof File)) throw new Error('Missing file')
    if (file.size > 25 * 1024 * 1024) throw new Error('File is larger than 25 MB')
    const num = (k: string) => {
      const v = Number(input.get(k))
      return Number.isFinite(v) && v > 0 ? Math.round(v) : null
    }
    return { file, width: num('width'), height: num('height'), alt: (input.get('alt') as string | null) || null }
  })
  .handler(async ({ data }): Promise<MediaItem> => {
    const { file } = data
    const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
    const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 60) || 'file'
    const d = new Date()
    const key = `uploads/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${base}-${crypto.randomUUID().slice(0, 8)}.${ext}`
    await env.MEDIA.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' },
    })
    const row: MediaRow = {
      key,
      filename: file.name,
      content_type: file.type || 'application/octet-stream',
      size: file.size,
      width: data.width,
      height: data.height,
      alt: data.alt,
      created_at: Date.now(),
    }
    await env.DB.prepare(
      'INSERT INTO media (key, filename, content_type, size, width, height, alt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(row.key, row.filename, row.content_type, row.size, row.width, row.height, row.alt, row.created_at)
      .run()
    return toMedia(row)
  })

export const adminUpdateMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ key: z.string(), alt: z.string().max(500).nullable() }))
  .handler(async ({ data }) => {
    await env.DB.prepare('UPDATE media SET alt = ? WHERE key = ?').bind(data.alt, data.key).run()
    return { ok: true }
  })

export const adminDeleteMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ key: z.string() }))
  .handler(async ({ data }) => {
    await Promise.all([env.MEDIA.delete(data.key), env.DB.prepare('DELETE FROM media WHERE key = ?').bind(data.key).run()])
    return { ok: true }
  })

// ───────────────────────────── dashboard ─────────────────────────────

export const adminDashboard = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async (): Promise<DashboardStats> => {
    const [counts, top] = await env.DB.batch([
      env.DB.prepare(`SELECT
        (SELECT COUNT(*) FROM posts WHERE status = 'published') AS published,
        (SELECT COUNT(*) FROM posts WHERE status = 'draft') AS draft,
        (SELECT COUNT(*) FROM pages) AS pages,
        (SELECT COUNT(*) FROM projects) AS projects,
        (SELECT COUNT(*) FROM media) AS media,
        (SELECT COALESCE(SUM(count), 0) FROM likes) AS likes,
        (SELECT COALESCE(SUM(count), 0) FROM views) AS views`),
      env.DB.prepare(`SELECT p.slug, p.title, COALESCE(v.count, 0) AS views, COALESCE(l.count, 0) AS likes
        FROM posts p LEFT JOIN views v ON v.slug = p.slug LEFT JOIN likes l ON l.slug = p.slug
        WHERE p.status = 'published' ORDER BY views DESC, likes DESC LIMIT 6`),
    ])
    const c = counts.results[0] as Record<string, number>
    return {
      posts: { published: c.published, draft: c.draft },
      pages: c.pages,
      projects: c.projects,
      media: c.media,
      likes: c.likes,
      views: c.views,
      topPosts: top.results as DashboardStats['topPosts'],
    }
  })

// Raw page (markdown body) for the admin editor.
export const adminGetPage = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }): Promise<Page> => {
    const row = await env.DB.prepare('SELECT * FROM pages WHERE slug = ?').bind(data.slug).first<PageRow>()
    if (!row) throw notFound()
    return toPage(row)
  })
