import { createFileRoute } from '@tanstack/react-router'
import { env } from '#/server/env'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response(`User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${env.SITE_URL}/sitemap.xml\n`, {
          headers: { 'content-type': 'text/plain', 'cache-control': 'public, max-age=86400' },
        }),
    },
  },
})
