// Server-only. Reads on/off switches from the site settings, cached briefly so hot paths do not hit D1 each time.
import { env } from './env'

let at = 0
let site: Record<string, unknown> = {}

export async function siteFlag(name: 'cursorsEnabled' | 'trackingEnabled'): Promise<boolean> {
  if (Date.now() - at > 20_000) {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
    try {
      site = row ? JSON.parse(row) : {}
    } catch {
      site = {}
    }
    at = Date.now()
  }
  return site[name] === true
}

/** Forget the cached settings, so a switch flipped in the admin applies at once on this instance. */
export function forgetFlags() {
  at = 0
}
