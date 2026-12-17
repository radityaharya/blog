import { createFileRoute } from '@tanstack/react-router'
import { env } from '#/server/env'

// Streams R2 objects with immutable caching, ETag revalidation and range support.
export const Route = createFileRoute('/media/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const key = params._splat
        if (!key) return new Response('Not found', { status: 404 })
        const obj = await env.MEDIA.get(key, { onlyIf: request.headers, range: request.headers })
        if (!obj) return new Response('Not found', { status: 404 })
        const headers = new Headers()
        obj.writeHttpMetadata(headers)
        headers.set('etag', obj.httpEtag)
        headers.set('cache-control', 'public, max-age=31536000, immutable')
        headers.set('accept-ranges', 'bytes')
        if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers })
        const range = obj.range as { offset?: number; length?: number } | undefined
        if (request.headers.has('range') && range) {
          const start = range.offset ?? 0
          const end = start + (range.length ?? obj.size - start) - 1
          headers.set('content-range', `bytes ${start}-${end}/${obj.size}`)
          return new Response(obj.body, { status: 206, headers })
        }
        return new Response(obj.body, { headers })
      },
    },
  },
})
