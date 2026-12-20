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
  return {
    authenticated: await readSession(),
    configured: !!env.ADMIN_PASSWORD,
    github: !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  }
})

export const login = createServerFn({ method: 'POST' })
  .validator(z.object({ password: z.string().min(1).max(500) }))
  .handler(async ({ data }) => {
    const { getAuth } = await import('./better-auth')
    const res = await getAuth().api.signInAdminPassword({ body: data, headers: getRequestHeaders() })
    return { ok: res.ok }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const { getAuth } = await import('./better-auth')
  await getAuth().api.signOut({ headers: getRequestHeaders() })
  return { ok: true }
})
