import { createFileRoute } from '@tanstack/react-router'
import { renderOgImage } from '#/server/og'

// GET /og/<slug>.png — sticker-press social card for a post or page.
export const Route = createFileRoute('/og/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const splat = params._splat ?? ''
        if (!splat.endsWith('.png')) return new Response('Not found', { status: 404 })

        const result = await renderOgImage(splat, new URL(request.url).origin)
        if (!result) return new Response('Not found', { status: 404 })

        const headers = new Headers({
          'content-type': 'image/png',
          'cache-control': result.cacheControl,
          'x-content-type-options': 'nosniff'
        })
        headers.set('etag', result.etag)
        if (request.headers.get('if-none-match') === result.etag) {
          return new Response(null, { status: 304, headers })
        }
        return new Response(result.png, { status: 200, headers })
      }
    }
  }
})
