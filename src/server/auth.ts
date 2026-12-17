import { createMiddleware, createServerFn } from '@tanstack/react-start'
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { z } from 'zod'
import { env } from './env'
import { SESSION_COOKIE, SESSION_TTL_MS, hmac, readSession, safeEqual } from './session'

// NOTE: this module must only export server fns / middleware. Plain helpers live in
// ./session so the client build can drop every server-only import.

/** Function middleware: rejects unauthenticated calls to admin server fns. */
export const adminOnly = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  if (!(await readSession())) throw new Error('UNAUTHORIZED')
  return next()
})

export const getAuthState = createServerFn({ method: 'GET' }).handler(async () => ({
  authenticated: await readSession(),
  configured: !!env.ADMIN_PASSWORD,
}))

export const login = createServerFn({ method: 'POST' })
  .validator(z.object({ password: z.string().min(1).max(500) }))
  .handler(async ({ data }) => {
    const expected = env.ADMIN_PASSWORD
    if (!expected) throw new Error('ADMIN_PASSWORD is not configured')
    if (!(await safeEqual(data.password, expected))) {
      await new Promise((r) => setTimeout(r, 400))
      return { ok: false as const }
    }
    const id = crypto.randomUUID()
    const now = Date.now()
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
      env.DB.prepare('INSERT INTO sessions (id, expires_at, created_at) VALUES (?, ?, ?)').bind(id, now + SESSION_TTL_MS, now),
    ])
    setCookie(SESSION_COOKIE, `${id}.${await hmac(id)}`, {
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_TTL_MS / 1000,
    })
    return { ok: true as const }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const id = getCookie(SESSION_COOKIE)?.split('.')[0]
  if (id) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
  deleteCookie(SESSION_COOKIE, { path: '/' })
  return { ok: true }
})
