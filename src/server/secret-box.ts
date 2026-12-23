// Server-only. Encrypts keys the owner enters in Settings before they reach D1: AES-GCM, base64 of a 12-byte IV followed by the ciphertext.
import { env } from './env'

async function cipherKey(purpose: string) {
  const secret = env.SESSION_SECRET ?? env.ADMIN_PASSWORD
  if (!secret) throw new Error('Set the SESSION_SECRET secret first. It encrypts the saved key.')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${purpose}:${secret}`))
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encrypt(purpose: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipherKey(purpose), new TextEncoder().encode(text)))
  return btoa(String.fromCharCode(...iv, ...data))
}

export async function decrypt(purpose: string, value: string) {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await cipherKey(purpose), bytes.slice(12)))
  } catch {
    throw new Error('The saved key can no longer be read. Enter it again.')
  }
}
