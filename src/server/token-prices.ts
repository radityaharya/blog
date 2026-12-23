// Server-only. What tokens would cost at public API list prices. cliproxy has its own estimate, but its price table is years behind.
// USD per million tokens: new input, output, cache read, cache write. Checked 23 Dec 2026 against models.dev and the DeepSeek and Cursor
// pricing pages. Base rates: long-context and peak-hour surcharges are left out, since the totals don't say which requests had them.
type Price = [input: number, output: number, cacheRead: number, cacheWrite?: number]

/** By the start of the model id, longest match first. The short ones catch new versions of a family until they get their own line. */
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

/** `input` includes cache writes. A model without a known price counts as nothing rather than a guess. */
export function listPrice(model: string, t: { input: number; output: number; cached: number; cacheWrite: number }) {
  const id = model.toLowerCase().replace(/^.*\//, '')
  const prefix = PREFIXES.find((p) => id.startsWith(p))
  if (!prefix) return 0
  const [input, output, read, write = input] = PRICES[prefix]!
  const written = Math.min(t.cacheWrite, t.input)
  return ((t.input - written) * input + written * write + t.output * output + t.cached * read) / 1e6
}
