import { createFileRoute } from '@tanstack/react-router'
import { env } from '#/server/env'
import { slugify } from '#/server/slug'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const site = env.SITE_URL
        const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
        const blog = !!row && !!JSON.parse(row).blogEnabled
        const [posts, pages, tags, projects] = await env.DB.batch([
          env.DB.prepare("SELECT slug, updated_at FROM posts WHERE status = 'published'"),
          env.DB.prepare('SELECT slug, updated_at FROM pages'),
          env.DB.prepare(
            "SELECT DISTINCT pt.tag_slug AS slug FROM post_tags pt JOIN posts p ON p.id = pt.post_id AND p.status = 'published'",
          ),
          env.DB.prepare('SELECT id, name, updated_at FROM projects WHERE hidden = 0 ORDER BY featured DESC, sort_order, name'),
        ])
        const url = (loc: string, lastmod?: number) =>
          `<url><loc>${site}${loc}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}</url>`
        const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[
          url('/'),
          ...(blog ? [url('/blog')] : []),
          url('/projects'),
          ...(projects.results as { id: string; name: string; updated_at: number }[]).map((p) =>
            url(`/projects/${encodeURIComponent(slugify(p.name) || p.id)}`, p.updated_at),
          ),
          url('/about'),
          ...(blog ? (posts.results as { slug: string; updated_at: number }[]) : []).map((p) => url(`/blog/${p.slug}`, p.updated_at)),
          ...(pages.results as { slug: string; updated_at: number }[]).map((p) => url(`/${p.slug}`, p.updated_at)),
          ...(blog ? (tags.results as { slug: string }[]) : []).map((t) => url(`/tags/${t.slug}`)),
        ].join('')}</urlset>`
        return new Response(xml, {
          headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        })
      },
    },
  },
})
