// Server-only. What tokens would cost at public API list prices. cliproxy has its own estimate, but its price table is out of date.
// Prices come from models.dev, one small file per model: its full list is 7 MB, too much to parse on a free Worker.
// Base rates only: the totals don't say which requests were long, off-peak or in fast mode.
import { env } from './env'

/** USD per million tokens. */
type Price = [input: number, output: number, cacheRead: number, cacheWrite?: number]

/** For when models.dev has no file or cannot be reached. By the start of the model id, longest match first. Checked 23 Dec 2026. */
const PRICES: Record<string, Price> = {
  'claude-fable': [8, 40, 0.2, 10],
  'claude-opus': [4, 20, 0.2, 5],
  'claude-sonnet': [2, 10, 0.1, 2.5],
  'claude-haiku': [0.1, 0.5, 0.01, 0.125],
  'composer-2.5': [0.5, 2.5, 0.2],
  'deepseek-v4-pro': [0.66, 1.98, 0.022],
  'deepseek-v4-flash': [0.15, 0.6, 0.003],
  'deepseek-v4.1-flash': [0.15, 0.6, 0.003],
  'gemini-3.5-flash-lite': [0.3, 2.5, 0.03],
  'gemini-3.8-flash': [1.5, 7.5, 0.15],
  'gemini-4-argon': [4, 20, 0.2],
  'gemini-4-carbon': [4, 20, 0.2],
  'gemini-4-hydrogen': [1.5, 7.5, 0.075],
  'gemini-4-neon': [3, 15, 0.15],
  'gemini-helium': [1.5, 7.5, 0.075],
  'glm-5': [1.4, 4.4, 0.26],
  'glm-5.3-flash': [0.15, 0.5, 0.03],
  'gpt-5.6-luna': [0.2, 1.2, 0.02, 0.25],
  'gpt-6-astra': [10, 50, 1, 12.5],
  'gpt-6-luna': [0.1, 0.5, 0.01, 0.125],
  'gpt-6-sol': [2, 10, 0.2, 2.5],
  'gpt-6.1-sol': [2, 10, 0.1, 2.5],
  'gpt-6.1-terra': [1, 5, 0.05, 1.25],
  'gpt-6.2-astra': [8, 40, 0.4, 10],
  'gpt-6.2-sol': [2, 10, 0.1, 2.5],
  'gpt-6.3-astra': [8, 40, 0.4, 10],
  'minimax-m4': [0.8, 3.1, 0.05],
  'muse-spark-1.3': [1.25, 4.25, 0.15],
}
const PREFIXES = Object.keys(PRICES).sort((a, b) => b.length - a.length)

const SOURCE = 'https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers'
const CACHE_KEY = 'v4:token-prices:1'
const FRESH = 24 * 60 * 60 * 1000
/** Files fetched at a time. The rest wait for the next refresh, 20 minutes later. */
const BATCH = 10

const VENDORS: [prefix: string, vendor: string][] = [
  ['claude-', 'anthropic'],
  ['gpt-', 'openai'],
  ['gemini-', 'google'],
  ['deepseek-', 'deepseek'],
  ['glm-', 'zai'],
  ['muse-', 'meta'],
  ['minimax-', 'minimax'],
]

const bare = (model: string) => model.toLowerCase().replace(/^.*\//, '')

/** claude-opus-5-5-medium -> anthropic/claude-opus-5-5. Null for a maker models.dev has no price list from. */
export function priceFile(model: string) {
  const id = bare(model)
  const vendor = VENDORS.find(([prefix]) => id.startsWith(prefix))?.[1]
  if (!vendor) return null
  // DeepSeek sells whichever Flash is newest under one name.
  if (/^deepseek-v4(\.1)?-flash/.test(id)) return 'deepseek/deepseek-flash'
  const name = id.replace(/-20\d{6}$/, '').replace(/(-(minimal|low|medium|high|xhigh|max|fast|ultrafast|free|tiered|contributor))+$/, '')
  if (!/^[a-z0-9.-]+$/.test(name)) return null
  return `${vendor}/${vendor === 'minimax' ? name.replace(/^minimax-m/, 'MiniMax-M') : name}`
}

/** Reads the base text rates out of a models.dev file. Null when they are not where they are expected. */
export function parsePrice(toml: string): Price | null {
  const section = (name: string) => toml.split(`\n[${name}]\n`)[1]?.split(/\n\[/)[0] ?? ''
  const num = (text: string, pattern: RegExp) => {
    const found = pattern.exec(text)?.[1]
    return found === undefined ? undefined : Number(found.replaceAll('_', ''))
  }
  const text = section('cost.text.input')
  const input = num(text, /^price\s*=\s*([\d._]+)/m)
  const output = num(section('cost.text.output'), /^price\s*=\s*([\d._]+)/m)
  if (!input || !output) return null
  const read = num(text, /\bread\s*=\s*([\d._]+)/) ?? input
  // The shortest-lived cache is listed first.
  const write = num(text, /\bwrite\s*=\s*(?:\{\s*"?\w+"?\s*=\s*)?([\d._]+)/)
  return write ? [input, output, read, write] : [input, output, read]
}

export type PriceList = Record<string, { at: number; price: Price | null }>

/** Prices for these models, most used first. Refreshed daily; an old price stays when models.dev cannot be reached. */
export async function loadPrices(models: string[]): Promise<PriceList> {
  const saved = (await env.BLOG_KV.get<PriceList>(CACHE_KEY, 'json')) ?? {}
  const files = [...new Set(models.map(priceFile).filter((f) => f !== null))]
  const due = files.filter((f) => Date.now() - (saved[f]?.at ?? 0) > FRESH).slice(0, BATCH)
  if (!due.length) return saved
  const next = { ...saved }
  await Promise.all(
    due.map(async (file) => {
      try {
        const res = await fetch(`${SOURCE}/${file.replace('/', '/models/')}.toml`, { signal: AbortSignal.timeout(5000) })
        if (!res.ok && res.status !== 404) return
        if (!res.ok) console.warn(`token prices: models.dev has no ${file}`)
        const price = res.ok ? parsePrice(await res.text()) : null
        if (res.ok && !price) console.warn(`token prices: could not read ${file}`)
        next[file] = { at: Date.now(), price: price ?? saved[file]?.price ?? null }
      } catch (err) {
        console.warn(`token prices: ${file} failed:`, err instanceof Error ? err.message : err)
      }
    }),
  )
  await env.BLOG_KV.put(CACHE_KEY, JSON.stringify(next))
  return next
}

/** `input` includes cache writes. A model without a known price counts as nothing rather than a guess. */
export function listPrice(prices: PriceList, model: string, t: { input: number; output: number; cached: number; cacheWrite: number }) {
  const file = priceFile(model)
  const prefix = PREFIXES.find((p) => bare(model).startsWith(p))
  const price = (file && prices[file]?.price) || (prefix && PRICES[prefix])
  if (!price) return 0
  const [input, output, read, write = input] = price
  const written = Math.min(t.cacheWrite, t.input)
  return ((t.input - written) * input + written * write + t.output * output + t.cached * read) / 1e6
}
