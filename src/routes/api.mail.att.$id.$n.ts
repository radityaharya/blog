import { createFileRoute } from '@tanstack/react-router'

// Admin only: streams one attachment of a stored message as a download, never rendered inline.
export const Route = createFileRoute('/api/mail/att/$id/$n')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { readSessionFromRequest } = await import('#/server/session')
        if (!(await readSessionFromRequest(request))) return new Response('Unauthorized', { status: 401 })
        const { env } = await import('#/server/env')
        const row = await env.DB.prepare('SELECT attachments FROM mail_messages WHERE id = ?').bind(params.id).first<string>('attachments')
        const n = Number(params.n)
        const file = (JSON.parse(row ?? '[]') as { n: number; filename: string; type: string }[]).find((a) => a.n === n)
        if (!file) return new Response('Not found', { status: 404 })
        const safe = file.filename.replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'file'
        const obj = await env.MEDIA.get(`mail/att/${params.id}/${n}-${safe}`)
        if (!obj) return new Response('Not found', { status: 404 })
        return new Response(obj.body, {
          headers: {
            'content-type': 'application/octet-stream',
            'content-disposition': `attachment; filename="${safe}"`,
            'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'; sandbox",
            'cache-control': 'private, no-store',
          },
        })
      },
    },
  },
})
