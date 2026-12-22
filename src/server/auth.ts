import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { z } from 'zod'
import { env } from './env'

// NOTE: this module must only export server fns / middleware. Server-only imports are
// dynamic so the client build can drop them.

/** Function middleware: rejects unauthenticated calls to admin server fns. */
export const adminOnly = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { readSession } = await import('./session')
  if (!(await readSession())) throw new Error('UNAUTHORIZED')
  return next()
})

export const getAuthState = createServerFn({ method: 'GET' }).handler(async () => {
  const { readSession } = await import('./session')
  const { passwordConfigured } = await import('./admin-password')
  return {
    authenticated: await readSession(),
    configured: await passwordConfigured(),
    github: !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    passkey: !!(await env.DB.prepare('SELECT 1 FROM passkey LIMIT 1').first()),
  }
})

/** Asks for the current password even though you are signed in, so a borrowed session can't take the account over. */
export const adminChangePassword = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ current: z.string().min(1).max(500), next: z.string().min(10).max(500) }))
  .handler(async ({ data }) => {
    const { getAuth } = await import('./better-auth')
    const { changePassword, checkPassword } = await import('./admin-password')
    const session = await getAuth().api.getSession({ headers: getRequestHeaders() })
    if (!session) throw new Error('UNAUTHORIZED')
    if (!(await checkPassword(data.current))) {
      await new Promise((r) => setTimeout(r, 400))
      return { ok: false }
    }
    await changePassword(data.next, session.session.token)
    return { ok: true }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const { getAuth } = await import('./better-auth')
  await getAuth().api.signOut({ headers: getRequestHeaders() })
  return { ok: true }
})
