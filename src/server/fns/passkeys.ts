import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { env } from '../env'

/** Every passkey that can sign in, whichever way (password or GitHub) you were signed in when you added it. */
export const adminListPasskeys = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const { results } = await env.DB.prepare('SELECT id, name, createdAt FROM passkey ORDER BY createdAt').all<{
      id: string
      name: string | null
      createdAt: string | number | null
    }>()
    return results.map((r) => ({ id: r.id, name: r.name || 'Passkey', createdAt: r.createdAt ? new Date(r.createdAt).getTime() : null }))
  })

export const adminDeletePasskey = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ data }) => {
    await env.DB.prepare('DELETE FROM passkey WHERE id = ?').bind(data.id).run()
    return { ok: true }
  })
