// Server-only. Top models by tokens, read from the owner's cliproxy management API.
// The management key controls the whole proxy, so it is stored encrypted and never returned to the browser.
import type { AiUsage, AiUsageState, TokenCounts } from '#/lib/types'
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'

const KEY = 'ai-usage'
const TTL = 15 * 60

interface Stored {
  url: string
  /** AES-GCM: base64 of a 12-byte IV followed by the ciphertext. */
  secret: string
  shown: boolean
}

interface InsightRow {
  key: string
  tokens: number
  output_tokens: number
  reasoning_tokens: number
  cache_read_tokens: number
}

/** Providers disagree on whether input_tokens includes cache reads, so new input is what the total leaves over. */
const counts = (r: InsightRow): TokenCounts => ({
  total: r.tokens,
  input: Math.max(0, r.tokens - r.output_tokens - r.cache_read_tokens),
  cached: r.cache_read_tokens,
  output: r.output_tokens,
  reasoning: r.reasoning_tokens,
})

async function cipherKey() {
  const secret = env.SESSION_SECRET ?? env.ADMIN_PASSWORD
  if (!secret) throw new Error('Set the SESSION_SECRET secret first. It encrypts the management key.')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ai-usage:${secret}`))
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function encrypt(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipherKey(), new TextEncoder().encode(text)))
  return btoa(String.fromCharCode(...iv, ...data))
}

async function decrypt(value: string) {
  const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await cipherKey(), bytes.slice(12)))
  } catch {
    throw new Error('The saved key can no longer be read. Enter it again.')
  }
}

async function read(): Promise<Stored | null> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(KEY).first<string>('value')
  return row ? (JSON.parse(row) as Stored) : null
}

const write = (value: Stored) =>
  env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(KEY, JSON.stringify(value))
    .run()

/** Accepts the address however it was copied: with /v1, or with the management path. */
function baseUrl(input: string) {
  const url = new URL(input)
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('The endpoint must start with https://')
  return url.origin + url.pathname.replace(/\/+$/, '').replace(/\/v\d+(\/management)?$/, '')
}

const BRANDS: Record<string, string> = { gpt: 'GPT', glm: 'GLM', deepseek: 'DeepSeek' }

/** claude-opus-5-5 -> Claude Opus 5.5 */
export function modelName(id: string) {
  return id
    .replace(/^.*\//, '')
    .replace(/-20\d{6}$/, '')
    .replace(/-free$/, '')
    .replace(/-(\d{1,2})-(\d{1,2})(?=-|$)/, '-$1.$2')
    .split('-')
    .map((part) => BRANDS[part] ?? part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** The last 7 full days in the proxy's own calendar. Days without usage count as zero. */
function recentPace(days: { day: string; tokens: number }[], timeZone = 'UTC') {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())
  const from = new Date(Date.parse(today) - 7 * 86_400_000).toISOString().slice(0, 10)
  return Math.round(days.reduce((n, d) => (d.day >= from && d.day < today ? n + d.tokens : n), 0) / 7)
}

async function fetchUsage(url: string, key: string): Promise<AiUsage> {
  let res: Response
  try {
    res = await fetch(`${url}/v8/management/observability/insights?days=0`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'User-Agent': 'radityaharya.com' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    })
  } catch {
    throw new Error('Could not reach that endpoint.')
  }
  if (res.status === 401) throw new Error('The proxy rejected that management key.')
  if (res.status === 403) throw new Error('The proxy refused the request. Remote management may be off, or too many wrong keys were tried.')
  if (!res.ok) throw new Error(`The proxy answered with ${res.status}.`)
  const body = (await res.json().catch(() => null)) as {
    available?: boolean
    totals?: InsightRow
    by_model?: InsightRow[]
    daily?: { day: string; tokens: number }[]
    first_seen?: string
    timezone?: string
  } | null
  if (!body?.available || !body.totals || !body.by_model) throw new Error('That proxy has no usage history to show.')

  const models = new Map<string, TokenCounts>()
  for (const row of body.by_model) {
    if (row.key === 'unknown' || row.tokens <= 0) continue
    const name = modelName(row.key)
    const add = counts(row)
    const sum = models.get(name)
    if (sum) for (const k of Object.keys(add) as (keyof TokenCounts)[]) sum[k] += add[k]
    else models.set(name, add)
  }
  const days = (body.daily ?? []).filter((d) => d.tokens > 0)
  return {
    totals: counts(body.totals),
    at: Date.now(),
    perDay: recentPace(days, body.timezone || undefined),
    activeDays: days.length,
    busiest: days.reduce<AiUsage['busiest']>((top, d) => (d.tokens > (top?.tokens ?? 0) ? { day: d.day, tokens: d.tokens } : top), null),
    since: body.first_seen ?? null,
    models: [...models].map(([name, c]) => ({ name, ...c })).sort((a, b) => b.total - a.total).slice(0, 5),
  }
}

/** While the proxy is down the last numbers stay up, and it is asked again once per cache period instead of on every visit. */
const cachedUsage = (s: Stored) =>
  cached<AiUsage | null>(CACHE_KEYS.aiUsage, TTL, async () => {
    try {
      return await fetchUsage(s.url, await decrypt(s.secret))
    } catch (err) {
      console.warn('ai usage failed:', err instanceof Error ? err.message : err)
      return (await env.BLOG_KV.get<{ data: AiUsage | null }>(CACHE_KEYS.aiUsage, 'json'))?.data ?? null
    }
  })

export async function publicAiUsage(): Promise<AiUsage | null> {
  const s = await read()
  return s?.shown ? cachedUsage(s) : null
}

export async function aiUsageState(): Promise<AiUsageState> {
  const s = await read()
  return s ? { connected: true, url: s.url, shown: s.shown } : { connected: false, url: '', shown: false }
}

/** Checks the proxy answers before saving anything. An empty key keeps the saved one, but only for the same endpoint. */
export async function connectAiUsage(input: { url: string; key: string }) {
  const url = baseUrl(input.url)
  const prev = await read()
  if (!input.key && prev?.url !== url) throw new Error('Enter the management key for this endpoint.')
  const key = input.key || (await decrypt(prev!.secret))
  const usage = await fetchUsage(url, key)
  await write({ url, secret: await encrypt(key), shown: prev?.shown ?? true })
  await env.BLOG_KV.put(CACHE_KEYS.aiUsage, JSON.stringify({ at: Date.now(), data: usage }), { expirationTtl: 60 * 60 * 24 * 7 })
}

export async function showAiUsage(shown: boolean) {
  const s = await read()
  if (s) await write({ ...s, shown })
}

export async function disconnectAiUsage() {
  await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(KEY).run()
  await env.BLOG_KV.delete(CACHE_KEYS.aiUsage)
}
