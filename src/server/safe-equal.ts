import { env } from './env'

const enc = new TextEncoder()

async function hmac(value: string) {
  const secret = env.SESSION_SECRET ?? env.ADMIN_PASSWORD ?? 'dev-insecure-secret'
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(value)))
}

/** Constant-time compare via HMAC of both sides. */
export async function safeEqual(a: string, b: string) {
  const [x, y] = await Promise.all([hmac(a), hmac(b)])
  let r = x.length ^ y.length
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i]
  return r === 0
}
