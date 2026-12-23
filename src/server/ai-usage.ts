// Server-only. Top models by tokens, read from the owner's cliproxy management API.
// The management key controls the whole proxy, so it is stored encrypted and never returned to the browser.
import type { AiUsage, AiUsageState, TokenCounts, UsagePeriod } from '#/lib/types'
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'

const KEY = 'ai-usage'
const MARKS_KEY = 'ai-usage-marks'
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

type Day = { day: string; tokens: number }

interface Insights {
  rows: InsightRow[]
  days: Day[]
  timeZone: string
  since: string | null
}

/**
 * Running totals per model as they stood when the day and the month began. The proxy only reports all time or a
 * rolling window, so "today" and "this month" are the all-time totals minus these.
 */
interface Marks {
  url: string
  day: { start: string; rows: InsightRow[] }
  month: { start: string; rows: InsightRow[] }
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

async function readRow<T>(key: string): Promise<T | null> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<string>('value')
  return row ? (JSON.parse(row) as T) : null
}

const writeRow = (key: string, value: unknown) =>
  env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, JSON.stringify(value))
    .run()

const read = () => readRow<Stored>(KEY)
const write = (value: Stored) => writeRow(KEY, value)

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

const localDay = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())

/** The last 7 full days. Days without usage count as zero. */
function recentPace(days: Day[], today: string) {
  const from = new Date(Date.parse(today) - 7 * 86_400_000).toISOString().slice(0, 10)
  return Math.round(days.reduce((n, d) => (d.day >= from && d.day < today ? n + d.tokens : n), 0) / 7)
}

async function fetchInsights(url: string, key: string): Promise<Insights> {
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
    by_model?: InsightRow[]
    daily?: Day[]
    first_seen?: string
    timezone?: string
  } | null
  if (!body?.available || !body.by_model) throw new Error('That proxy has no usage history to show.')

  return {
    rows: body.by_model.map((r) => ({
      key: r.key,
      tokens: r.tokens,
      output_tokens: r.output_tokens,
      reasoning_tokens: r.reasoning_tokens,
      cache_read_tokens: r.cache_read_tokens,
    })),
    days: (body.daily ?? []).filter((d) => d.tokens > 0),
    timeZone: body.timezone || 'UTC',
    since: body.first_seen ?? null,
  }
}

function addTo(sum: TokenCounts, add: TokenCounts) {
  for (const k of Object.keys(add) as (keyof TokenCounts)[]) sum[k] += add[k]
}

function period(rows: InsightRow[], days: Day[]): UsagePeriod {
  const totals: TokenCounts = { total: 0, input: 0, cached: 0, output: 0, reasoning: 0 }
  const models = new Map<string, TokenCounts>()
  for (const row of rows) {
    const c = counts(row)
    addTo(totals, c)
    if (row.key === 'unknown') continue
    const name = modelName(row.key)
    const sum = models.get(name)
    if (sum) addTo(sum, c)
    else models.set(name, c)
  }
  return {
    totals,
    activeDays: days.length,
    busiest: days.reduce<UsagePeriod['busiest']>((top, d) => (d.tokens > (top?.tokens ?? 0) ? d : top), null),
    models: [...models]
      .map(([name, c]) => ({ name, ...c }))
      // A model that was only pinged is noise on a short period.
      .filter((m) => m.total > totals.total / 1000)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5),
  }
}

/** What was added since `mark`, or null when it disagrees with the proxy's own daily totals: a mark taken late, or history imported since. */
function periodSince(mark: Marks['day'], { rows, days }: Insights) {
  const before = new Map(mark.rows.map((r) => [r.key, r]))
  const added = rows.map((r) => {
    const b = before.get(r.key)
    if (!b) return r
    return {
      key: r.key,
      tokens: Math.max(0, r.tokens - b.tokens),
      output_tokens: Math.max(0, r.output_tokens - b.output_tokens),
      reasoning_tokens: Math.max(0, r.reasoning_tokens - b.reasoning_tokens),
      cache_read_tokens: Math.max(0, r.cache_read_tokens - b.cache_read_tokens),
    }
  })
  const inPeriod = days.filter((d) => d.day >= mark.start)
  const expected = inPeriod.reduce((n, d) => n + d.tokens, 0)
  const result = period(added, inPeriod)
  return Math.abs(result.totals.total - expected) > Math.max(expected * 0.1, 5_000_000) ? null : result
}

async function loadUsage(url: string, key: string): Promise<AiUsage> {
  const data = await fetchInsights(url, key)
  const day = localDay(data.timeZone)
  const month = `${day.slice(0, 7)}-01`
  const saved = await readRow<Marks>(MARKS_KEY)
  const prev = saved?.url === url ? saved : null
  const marks: Marks = {
    url,
    day: prev?.day.start === day ? prev.day : { start: day, rows: data.rows },
    month: prev?.month.start === month ? prev.month : { start: month, rows: data.rows },
  }
  if (marks.day !== prev?.day || marks.month !== prev.month) await writeRow(MARKS_KEY, marks)
  return {
    at: Date.now(),
    day,
    timeZone: data.timeZone,
    perDay: recentPace(data.days, day),
    since: data.since,
    all: period(data.rows, data.days),
    month: periodSince(marks.month, data),
    today: periodSince(marks.day, data),
  }
}

const store = (data: AiUsage) =>
  env.BLOG_KV.put(CACHE_KEYS.aiUsage, JSON.stringify({ at: Date.now(), data }), { expirationTtl: 60 * 60 * 24 * 7 })

/** Cron, every 20 minutes. The run at midnight is what starts a new day. */
export async function refreshAiUsage() {
  const s = await read()
  if (s) await store(await loadUsage(s.url, await decrypt(s.secret)))
}

/** While the proxy is down the last numbers stay up, and it is asked again once per cache period instead of on every visit. */
const cachedUsage = (s: Stored) =>
  cached<AiUsage | null>(CACHE_KEYS.aiUsage, TTL, async () => {
    try {
      return await loadUsage(s.url, await decrypt(s.secret))
    } catch (err) {
      console.warn('ai usage failed:', err instanceof Error ? err.message : err)
      return (await env.BLOG_KV.get<{ data: AiUsage | null }>(CACHE_KEYS.aiUsage, 'json'))?.data ?? null
    }
  })

export async function publicAiUsage(): Promise<AiUsage | null> {
  const s = await read()
  const usage = s?.shown ? await cachedUsage(s) : null
  if (!usage) return null
  // Saved before midnight: yesterday's numbers must not pass for today's.
  const day = localDay(usage.timeZone)
  if (day === usage.day) return usage
  return { ...usage, today: null, month: day.slice(0, 7) === usage.day.slice(0, 7) ? usage.month : null }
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
  const usage = await loadUsage(url, key)
  await write({ url, secret: await encrypt(key), shown: prev?.shown ?? true })
  await store(usage)
}

export async function showAiUsage(shown: boolean) {
  const s = await read()
  if (s) await write({ ...s, shown })
}

export async function disconnectAiUsage() {
  await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(KEY).run()
  await env.BLOG_KV.delete(CACHE_KEYS.aiUsage)
}
