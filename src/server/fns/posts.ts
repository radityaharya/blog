import { createServerFn } from '@tanstack/react-start'
import { notFound } from '@tanstack/react-router'
import { z } from 'zod'
import { env } from '../env'
import { adminOnly } from '../auth'
import { renderMarkdown, slugify } from '../markdown'
import { mediaUrl } from '../media-url'
import type { PostDetail, PostEditable, PostRevision, PostSummary, Tag } from '#/lib/types'

interface PostRow {
  id: string
  slug: string
  title: string
  excerpt: string | null
  body: string
  cover_key: string | null
  status: 'draft' | 'published'
  featured: number
  reading_minutes: number
  seo_title: string | null
  seo_description: string | null
  published_at: number | null
  created_at: number
  updated_at: number
}

const SUMMARY_COLS =
  'p.id, p.slug, p.title, p.excerpt, p.cover_key, p.status, p.featured, p.reading_minutes, p.published_at, p.updated_at'

async function tagsFor(ids: string[]): Promise<Map<string, Tag[]>> {
  const map = new Map<string, Tag[]>()
  if (!ids.length) return map
  const { results } = await env.DB.prepare(
    `SELECT pt.post_id, t.slug, t.name FROM post_tags pt JOIN tags t ON t.slug = pt.tag_slug
     WHERE pt.post_id IN (${ids.map(() => '?').join(',')}) ORDER BY t.name`,
  )
    .bind(...ids)
    .all<{ post_id: string; slug: string; name: string }>()
  for (const r of results) {
    const list = map.get(r.post_id) ?? []
    list.push({ slug: r.slug, name: r.name })
    map.set(r.post_id, list)
  }
  return map
}

function toSummary(r: Omit<PostRow, 'body' | 'seo_title' | 'seo_description' | 'created_at'>, tags: Tag[]): PostSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    coverUrl: mediaUrl(r.cover_key),
    status: r.status,
    featured: !!r.featured,
    readingMinutes: r.reading_minutes,
    publishedAt: r.published_at,
    updatedAt: r.updated_at,
    tags,
  }
}

async function summaries(sql: string, ...binds: unknown[]): Promise<PostSummary[]> {
  const { results } = await env.DB.prepare(sql)
    .bind(...binds)
    .all<PostRow>()
  const tags = await tagsFor(results.map((r) => r.id))
  return results.map((r) => toSummary(r, tags.get(r.id) ?? []))
}

// ───────────────────────────── public ─────────────────────────────

export const listPosts = createServerFn({ method: 'GET' })
  .validator(z.object({ tag: z.string().optional(), q: z.string().optional() }).optional())
  .handler(async ({ data }) => {
    const where = ["p.status = 'published'"]
    const binds: unknown[] = []
    if (data?.tag) {
      where.push('EXISTS (SELECT 1 FROM post_tags pt WHERE pt.post_id = p.id AND pt.tag_slug = ?)')
      binds.push(data.tag)
    }
    if (data?.q) {
      where.push('(p.title LIKE ? OR p.excerpt LIKE ?)')
      binds.push(`%${data.q}%`, `%${data.q}%`)
    }
    return summaries(`SELECT ${SUMMARY_COLS} FROM posts p WHERE ${where.join(' AND ')} ORDER BY p.published_at DESC`, ...binds)
  })

export const listTags = createServerFn({ method: 'GET' }).handler(async (): Promise<Tag[]> => {
  const { results } = await env.DB.prepare(
    `SELECT t.slug, t.name, COUNT(p.id) AS count FROM tags t
     JOIN post_tags pt ON pt.tag_slug = t.slug
     JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
     GROUP BY t.slug ORDER BY count DESC, t.name`,
  ).all<Tag>()
  return results
})

export const getPost = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string(), preview: z.boolean().optional() }))
  .handler(async ({ data }): Promise<PostDetail> => {
    const row = await env.DB.prepare('SELECT * FROM posts WHERE slug = ?').bind(data.slug).first<PostRow>()
    if (!row || (row.status !== 'published' && !data.preview)) throw notFound()
    if (row.status !== 'published') {
      const { readSession } = await import('../session')
      if (!(await readSession())) throw notFound()
    }
    const [tags, rendered, likes, views, prev, next] = await Promise.all([
      tagsFor([row.id]),
      renderMarkdown(row.body),
      env.DB.prepare('SELECT count FROM likes WHERE slug = ?').bind(row.slug).first<number>('count'),
      env.DB.prepare('SELECT count FROM views WHERE slug = ?').bind(row.slug).first<number>('count'),
      env.DB.prepare(
        "SELECT slug, title FROM posts WHERE status = 'published' AND published_at < ? ORDER BY published_at DESC LIMIT 1",
      )
        .bind(row.published_at ?? 0)
        .first<{ slug: string; title: string }>(),
      env.DB.prepare(
        "SELECT slug, title FROM posts WHERE status = 'published' AND published_at > ? ORDER BY published_at ASC LIMIT 1",
      )
        .bind(row.published_at ?? 0)
        .first<{ slug: string; title: string }>(),
    ])
    return {
      ...toSummary(row, tags.get(row.id) ?? []),
      html: rendered.html,
      toc: rendered.toc,
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
      likes: likes ?? 0,
      views: views ?? 0,
      prev: prev ?? null,
      next: next ?? null,
    }
  })

export const likePost = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string().max(200) }))
  .handler(async ({ data }) => {
    const exists = await env.DB.prepare("SELECT 1 FROM posts WHERE slug = ? AND status = 'published'")
      .bind(data.slug)
      .first()
    if (!exists) throw notFound()
    const likes = await env.DB.prepare(
      `INSERT INTO likes (slug, count) VALUES (?, 1)
       ON CONFLICT (slug) DO UPDATE SET count = count + 1 RETURNING count`,
    )
      .bind(data.slug)
      .first<number>('count')
    return { slug: data.slug, likes: likes ?? 0 }
  })

export const recordView = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string().max(200) }))
  .handler(async ({ data }) => {
    const views = await env.DB.prepare(
      `INSERT INTO views (slug, count) SELECT ?, 1 WHERE EXISTS (SELECT 1 FROM posts WHERE slug = ? AND status = 'published')
       ON CONFLICT (slug) DO UPDATE SET count = count + 1 RETURNING count`,
    )
      .bind(data.slug, data.slug)
      .first<number>('count')
    return { slug: data.slug, views: views ?? 0 }
  })

// ───────────────────────────── admin ─────────────────────────────

export const listAllPosts = () =>
  summaries(`SELECT ${SUMMARY_COLS} FROM posts p ORDER BY COALESCE(p.published_at, p.updated_at) DESC`)

export const adminListPosts = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(listAllPosts)

export async function getPostEditable(id: string): Promise<PostEditable> {
  const row = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<PostRow>()
  if (!row) throw notFound()
  const tags = await tagsFor([row.id])
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body,
    coverKey: row.cover_key,
    status: row.status,
    featured: !!row.featured,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tags: (tags.get(row.id) ?? []).map((t) => t.name),
  }
}

export async function postIdForSlug(slug: string): Promise<string | null> {
  return (await env.DB.prepare('SELECT id FROM posts WHERE slug = ?').bind(slug).first<string>('id')) ?? null
}

export const adminGetPost = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) => getPostEditable(data.id))

export const postInput = z.object({
  id: z.string().optional().describe('Post id. Omit to create a new post; pass an existing id to overwrite that post.'),
  slug: z
    .string()
    .max(200)
    .optional()
    .describe('URL slug, e.g. "my-first-post" (lowercased and cleaned automatically). Defaults to a slug made from the title. Must be unique.'),
  title: z.string().min(1).max(300).describe('Post title, shown as the page heading and in lists.'),
  excerpt: z.string().max(500).nullable().optional().describe('One or two sentence summary shown in lists and link previews. Null clears it.'),
  body: z.string().max(500_000).describe('Post content as markdown. Fenced code blocks are syntax-highlighted. "## " headings build the table of contents.'),
  coverKey: z
    .string()
    .nullable()
    .optional()
    .describe('Media `key` of the cover image (from list_media or upload_media), e.g. "uploads/2026/12/cover-ab12cd34.png". Null removes the cover.'),
  status: z.enum(['draft', 'published']).describe('"draft" is hidden from the public site; "published" is live. Publishing sets the publish date if none exists.'),
  featured: z.boolean().default(false).describe('Pin the post as featured.'),
  seoTitle: z.string().max(200).nullable().optional().describe('Overrides the <title> tag. Null falls back to the post title.'),
  seoDescription: z.string().max(300).nullable().optional().describe('Meta description for search results. Null falls back to the excerpt.'),
  publishedAt: z.number().nullable().optional().describe('Publish date as a Unix timestamp in milliseconds. Leave unset to keep the current date or use now on first publish.'),
  tags: z.array(z.string().min(1).max(60)).max(30).default([]).describe('Tag names, e.g. ["Cloudflare", "Docker"]. Replaces the full tag list. New tags are created automatically.'),
})
export type PostInput = z.input<typeof postInput>

export async function savePost(data: z.output<typeof postInput>) {
  const now = Date.now()
  const id = data.id ?? crypto.randomUUID()
  const slug = slugify(data.slug?.trim() || data.title) || id
  const existing = data.id
    ? await env.DB.prepare('SELECT title, body, published_at FROM posts WHERE id = ?')
        .bind(id)
        .first<{ title: string; body: string; published_at: number | null }>()
    : null
  const clash = await env.DB.prepare('SELECT id FROM posts WHERE slug = ? AND id != ?').bind(slug, id).first()
  if (clash) throw new Error(`Slug "${slug}" is already used by another post`)

  const publishedAt =
    data.publishedAt ?? existing?.published_at ?? (data.status === 'published' ? now : null)
  const { readingMinutes } = await renderMarkdown(data.body)
  const tagRows = [...new Map(data.tags.map((n) => [slugify(n), n.trim()])).entries()].filter(([s]) => s)

  const stmts: D1PreparedStatement[] = []
  if (existing && (existing.body !== data.body || existing.title !== data.title)) {
    stmts.push(
      env.DB.prepare('INSERT INTO post_revisions (post_id, title, body, created_at) VALUES (?, ?, ?, ?)').bind(
        id,
        existing.title,
        existing.body,
        now,
      ),
    )
  }
  stmts.push(
    env.DB.prepare(
      `INSERT INTO posts (id, slug, title, excerpt, body, cover_key, status, featured, reading_minutes, seo_title, seo_description, published_at, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
       ON CONFLICT (id) DO UPDATE SET slug = ?2, title = ?3, excerpt = ?4, body = ?5, cover_key = ?6, status = ?7,
         featured = ?8, reading_minutes = ?9, seo_title = ?10, seo_description = ?11, published_at = ?12, updated_at = ?13`,
    ).bind(
      id,
      slug,
      data.title,
      data.excerpt ?? null,
      data.body,
      data.coverKey ?? null,
      data.status,
      data.featured ? 1 : 0,
      readingMinutes,
      data.seoTitle ?? null,
      data.seoDescription ?? null,
      publishedAt,
      now,
    ),
    env.DB.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(id),
    ...tagRows.flatMap(([s, name]) => [
      env.DB.prepare('INSERT INTO tags (slug, name) VALUES (?, ?) ON CONFLICT (slug) DO NOTHING').bind(s, name),
      env.DB.prepare('INSERT INTO post_tags (post_id, tag_slug) VALUES (?, ?)').bind(id, s),
    ]),
    env.DB.prepare(
      'DELETE FROM post_revisions WHERE post_id = ? AND id NOT IN (SELECT id FROM post_revisions WHERE post_id = ? ORDER BY created_at DESC LIMIT 30)',
    ).bind(id, id),
  )
  await env.DB.batch(stmts)
  return { id, slug, updatedAt: now }
}

export const adminSavePost = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(postInput)
  .handler(({ data }) => savePost(data))

export async function deletePost(id: string) {
  await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id).run()
  return { ok: true }
}

export const adminDeletePost = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) => deletePost(data.id))

export async function listRevisions(postId: string): Promise<PostRevision[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, title, created_at, substr(body, 1, 160) AS preview FROM post_revisions WHERE post_id = ? ORDER BY created_at DESC',
  )
    .bind(postId)
    .all<{ id: number; title: string; created_at: number; preview: string }>()
  return results.map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at, bodyPreview: r.preview }))
}

export async function getRevision(id: number) {
  const row = await env.DB.prepare('SELECT title, body FROM post_revisions WHERE id = ?')
    .bind(id)
    .first<{ title: string; body: string }>()
  if (!row) throw notFound()
  return row
}

export const adminListRevisions = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ postId: z.string() }))
  .handler(({ data }) => listRevisions(data.postId))

export const adminGetRevision = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.number() }))
  .handler(({ data }) => getRevision(data.id))

/** Live preview for the editor. */
export const adminRenderMarkdown = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ body: z.string().max(500_000), editor: z.boolean().optional() }))
  .handler(async ({ data }) => renderMarkdown(data.body, { editor: data.editor }))
