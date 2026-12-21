// Server-only. Records one row per page view from the site's own beacon, with what Cloudflare knows about the request.
import { waitUntil } from 'cloudflare:workers'
import { env } from './env'
import { siteFlag } from './flags'

const RETENTION_DAYS = 90
export const VISIT_RETENTION_DAYS = RETENTION_DAYS

export function parseUA(ua: string): { browser: string; os: string; device: string; bot: boolean } {
  const bot = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|axios|node-fetch|go-http|monitor|uptime/i.test(ua)
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\/|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Other'
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Other'
  const device = /iPad|Tablet/.test(ua) ? 'tablet' : /Mobi|iPhone|Android.*Mobile/.test(ua) ? 'mobile' : 'desktop'
  return { browser, os, device, bot }
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(+v) ? +v : null)

async function limiterKey(ip: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`visit:${ip}:${env.SESSION_SECRET ?? ''}`))
  return [...new Uint8Array(bytes).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** POST /api/visit  { path, ref } from this site's own pages. Always answers 204: the beacon never needs to know. */
export async function handleVisit(request: Request): Promise<Response> {
  const none = () => new Response(null, { status: 204 })
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const url = new URL(request.url)

  let sameSite = request.headers.get('sec-fetch-site') === 'same-origin'
  try {
    sameSite ||= new URL(request.headers.get('origin') ?? '').host === url.host
  } catch {
    // no Origin
  }
  if (!sameSite) return new Response('Forbidden', { status: 403 })
  if (!(await siteFlag('trackingEnabled'))) return none()

  // Visitors who ask not to be tracked (Do Not Track, Global Privacy Control) are not recorded.
  if (request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return none()

  // Your own signed-in visits are not traffic.
  if (/better-auth\.session_token=/.test(request.headers.get('cookie') ?? '')) return none()

  const ip = request.headers.get('cf-connecting-ip') ?? ''
  const { success } = await env.VISIT_LIMIT.limit({ key: await limiterKey(ip || 'local') })
  if (!success) return none()

  let body: { path?: unknown; ref?: unknown }
  try {
    const raw = await request.text()
    if (raw.length > 600) return none()
    body = JSON.parse(raw)
  } catch {
    return none()
  }
  const path = typeof body.path === 'string' ? body.path.split(/[?#]/)[0]! : ''
  if (!/^\/[\x21-\x7e]{0,199}$/.test(path) && path !== '/') return none()
  if (/^\/(admin|api|oauth|mcp|og|media|sub)(\/|$)/.test(path)) return none()

  let referrer: string | null = null
  try {
    const host = typeof body.ref === 'string' && body.ref ? new URL(body.ref).hostname : ''
    if (host && host !== url.hostname && !host.endsWith('.radityaharya.com')) referrer = host.slice(0, 100)
  } catch {
    // not a URL
  }

  const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {}
  const ua = parseUA(request.headers.get('user-agent') ?? '')
  const now = Date.now()

  waitUntil(
    (async () => {
      try {
        await env.DB.prepare(
          `INSERT INTO visits (at, host, path, referrer, ip, country, region, city, lat, lon, tz, asn, org, colo, lang, browser, os, device, bot)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
          .bind(
            now,
            url.hostname,
            path,
            referrer,
            ip || null,
            text(cf.country, 2),
            text(cf.region, 80),
            text(cf.city, 80),
            num(cf.latitude),
            num(cf.longitude),
            text(cf.timezone, 60),
            num(cf.asn),
            text(cf.asOrganization, 100),
            text(cf.colo, 8),
            text(request.headers.get('accept-language')?.split(',')[0], 12),
            ua.browser,
            ua.os,
            ua.device,
            ua.bot ? 1 : 0,
          )
          .run()
        // Housekeeping: now and then drop rows past the retention window.
        if (Math.random() < 0.02) {
          await env.DB.prepare('DELETE FROM visits WHERE at < ?').bind(now - RETENTION_DAYS * 86_400_000).run()
        }
      } catch (err) {
        console.error('visit not recorded', err)
      }
    })(),
  )
  return none()
}
