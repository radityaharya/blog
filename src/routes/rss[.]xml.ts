import { createFileRoute } from '@tanstack/react-router'
import { env } from '#/server/env'
import { renderMarkdown } from '#/server/markdown'

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)

export const Route = createFileRoute('/rss.xml')({
  server: {
    handlers: {
      GET: async () => {
        const site = env.SITE_URL
        const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
        if (!row || !JSON.parse(row).blogEnabled) return new Response('Not found', { status: 404 })
        const { results } = await env.DB.prepare(
          "SELECT slug, title, excerpt, body, published_at FROM posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 30",
        ).all<{ slug: string; title: string; excerpt: string | null; body: string; published_at: number }>()
        const items = await Promise.all(
          results.map(async (p) => {
            const { html } = await renderMarkdown(p.body, { widgets: false })
            return `<item><title>${esc(p.title)}</title><link>${site}/blog/${p.slug}</link><guid>${site}/blog/${p.slug}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate>${p.excerpt ? `<description>${esc(p.excerpt)}</description>` : ''}<content:encoded><![CDATA[${html.replaceAll(']]>', ']]]]><![CDATA[>')}]]></content:encoded></item>`
          }),
        )
        const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Raditya Harya</title><link>${site}</link><description>Writing on web development, self-hosting and automation.</description><language>en</language><atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml"/>${items.join('')}</channel></rss>`
        return new Response(xml, {
          headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=900' },
        })
      },
    },
  },
})
