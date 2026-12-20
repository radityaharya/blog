// Server-only session primitives. Import ONLY from inside server fn handlers /
// middleware `.server()` bodies so the client bundle tree-shakes it away.
import { getCookie } from '@tanstack/react-start/server'
import { env } from './env'

export const SESSION_COOKIE = 'rh_session'
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30

const enc = new TextEncoder()

export async function hmac(value: string) {
  const secret = env.SESSION_SECRET ?? env.ADMIN_PASSWORD ?? 'dev-insecure-secret'
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value))
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** Constant-time compare via HMAC of both sides. */
export async function safeEqual(a: string, b: string) {
  const [x, y] = await Promise.all([hmac(a), hmac(b)])
  if (x.length !== y.length) return false
  let r = 0
  for (let i = 0; i < x.length; i++) r |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return r === 0
}

async function verifySessionCookie(raw: string | undefined): Promise<boolean> {
  if (!raw) return false
  const [id, sig] = raw.split('.')
  if (!id || !sig || (await hmac(id)) !== sig) return false
  const row = await env.DB.prepare('SELECT expires_at FROM sessions WHERE id = ?').bind(id).first<{ expires_at: number }>()
  return !!row && row.expires_at > Date.now()
}

export const readSession = () => verifySessionCookie(getCookie(SESSION_COOKIE))

/** For raw request handlers (OAuth callbacks) that don't go through server fn context. */
export function readSessionFromRequest(request: Request): Promise<boolean> {
  const cookie = request.headers.get('cookie') ?? ''
  const raw = cookie
    .split(/;\s*/)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1)
  return verifySessionCookie(raw)
}
