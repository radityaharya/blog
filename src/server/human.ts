// Server-only. Verifies a Cloudflare Turnstile token. Skipped until both keys are set.
import { env } from './env'

export async function humanCheck(token: string | undefined, ip: string | null, action: string) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) return
  const fail = new Error('Could not verify you are human. Reload the page and try again.')
  if (!token || token.length > 2048) throw fail
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    })
    const out = (await res.json()) as { success?: boolean; action?: string }
    if (!out.success || (out.action && out.action !== action)) throw fail
  } catch (err) {
    // Fail closed: an unreachable check is not a pass.
    throw err === fail ? fail : new Error('Could not verify you are human right now. Try again in a moment.')
  }
}
