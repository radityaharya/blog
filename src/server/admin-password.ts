// Server-only. The owner's password: the ADMIN_PASSWORD secret until it is changed in Settings, then a salted hash in D1.
// Locked out? Delete the row and the secret works again: DELETE FROM settings WHERE key = 'admin-password'
import { env } from './env'
import { safeEqual } from './safe-equal'

const KEY = 'admin-password'
// The most Workers allows for PBKDF2.
const ITERATIONS = 100_000

interface Stored {
  salt: string
  hash: string
  iterations: number
}

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)))
}

async function read(): Promise<Stored | null> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(KEY).first<string>('value')
  return row ? (JSON.parse(row) as Stored) : null
}

export const passwordConfigured = async () => !!env.ADMIN_PASSWORD || !!(await read())

/** Once a password has been set here, the secret no longer signs in. */
export async function checkPassword(password: string) {
  const stored = await read()
  if (stored) return safeEqual(await derive(password, fromHex(stored.salt), stored.iterations), stored.hash)
  return !!env.ADMIN_PASSWORD && safeEqual(password, env.ADMIN_PASSWORD)
}

/** Saves the new password and signs out every session except `keepToken`, in one transaction. */
export async function changePassword(password: string, keepToken: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const value: Stored = { salt: toHex(salt), hash: await derive(password, salt, ITERATIONS), iterations: ITERATIONS }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(value)),
    env.DB.prepare('DELETE FROM session WHERE token != ?').bind(keepToken),
  ])
}
