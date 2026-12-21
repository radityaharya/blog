/**
 * Dynamic OG card renderer, in the Raditya Harya design system: paper ground,
 * one lime panel (radius-3xl), Bricolage display title in ink, monogram + domain.
 *
 * 1200×630 PNG rendered on Cloudflare Workers with satori (layout, to SVG) and
 * resvg-wasm (SVG to PNG), both initialised once per isolate. Fonts and the
 * monogram are pulled once from the static assets binding and cached in isolate
 * memory; finished PNGs are cached in R2 under `og/<slug>-<updatedAt>.png` so
 * repeat requests never re-render.
 */
import satori, { init as initSatori, type FontWeight } from 'satori/standalone'
import { Resvg, initWasm as initResvg } from '@resvg/resvg-wasm'
import layoutWasm from 'satori/layout.wasm'
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm'
import { env } from './env'

// Resvg refuses a second init, and its state outlives a hot-reloaded copy of this module in dev,
// so an "already initialized" error means the engine is ready.
const initOnce = (init: () => Promise<unknown>) =>
  init().catch((e: unknown) => {
    if (!/already initiali[sz]ed/i.test(e instanceof Error ? e.message : String(e))) throw e
  })

let wasmReady: Promise<unknown> | undefined
function ensureWasm() {
  wasmReady ??= Promise.all([initOnce(() => initSatori(layoutWasm)), initOnce(() => initResvg(resvgWasm))]).catch((e) => {
    wasmReady = undefined
    throw e
  })
  return wasmReady
}

async function renderPng(element: VNode, fonts: Awaited<ReturnType<typeof loadFonts>>): Promise<Uint8Array> {
  await ensureWasm()
  const svg = await satori(element as never, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
    legacyCompatibility: { display: 'flex', boxSizing: 'border-box' }
  })
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } })
  try {
    return resvg.render().asPng()
  } finally {
    resvg.free()
  }
}

// ───────────────────────────── design tokens ─────────────────────────────
const INK = '#16140f'
const PAPER = '#f5f3ee'
const LIME = '#c9f25d'
const OLIVE = '#2e3a10'

const WIDTH = 1200
const HEIGHT = 630
const CACHE_CONTROL = 'public, max-age=86400'

// ───────────────────────────── element helper ─────────────────────────────
export interface VNode {
  type: string
  props: Record<string, unknown>
}

function flattenChildren(input: unknown[]): unknown[] {
  const out: unknown[] = []
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
    } else if (value !== null && value !== undefined && value !== false) {
      out.push(value)
    }
  }
  for (const child of input) walk(child)
  return out
}

function h(type: string, props: Record<string, unknown> = {}, ...children: unknown[]): VNode {
  const { style, ...rest } = props
  const kids = flattenChildren(children)
  const nodeProps: Record<string, unknown> = { ...rest }
  if (style) nodeProps.style = style
  if (kids.length) nodeProps.children = kids
  return { type, props: nodeProps }
}

// ───────────────────────────── asset loading ─────────────────────────────
const assetCache = new Map<string, Promise<ArrayBuffer>>()
let assetOrigin = 'http://localhost'

async function loadAsset(path: string): Promise<ArrayBuffer> {
  const cached = assetCache.get(path)
  if (cached) return cached
  const pending = (async () => {
    // Production exposes the static assets binding (added at deploy time by the
    // Cloudflare Vite plugin, so it's not in the generated Env types); `vite dev`
    // doesn't bind it, so fall back to fetching the same path from the dev server.
    const assets = (env as typeof env & { ASSETS?: { fetch: typeof fetch } }).ASSETS
    const res = assets ? await assets.fetch(new Request(`https://assets.internal${path}`)) : await fetch(new URL(path, assetOrigin))
    if (!res.ok) throw new Error(`OG asset ${path} failed: ${res.status}`)
    return res.arrayBuffer()
  })()
  assetCache.set(path, pending)
  // Don't pin a failed fetch in isolate memory.
  pending.catch(() => assetCache.delete(path))
  return pending
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x4000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

interface FontDef {
  name: string
  weight: number
  path: string
}

const FONT_DEFS: FontDef[] = [
  { name: 'Bricolage Grotesque', weight: 700, path: '/og-assets/bricolage-grotesque-700.woff' },
  { name: 'Instrument Sans', weight: 400, path: '/og-assets/instrument-sans-400.woff' },
  { name: 'Instrument Sans', weight: 600, path: '/og-assets/instrument-sans-600.woff' },
  { name: 'JetBrains Mono', weight: 500, path: '/og-assets/jetbrains-mono-500.woff' }
]

async function loadFonts() {
  const fonts = await Promise.all(
    FONT_DEFS.map(async (f) => ({
      name: f.name,
      weight: f.weight as FontWeight,
      style: 'normal' as const,
      data: await loadAsset(f.path)
    }))
  )
  return fonts
}

// ───────────────────────────── text helpers ─────────────────────────────
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatDate(ms: number | null | undefined): string | null {
  if (!ms) return null
  const d = new Date(ms)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}

function truncateTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim()
  if (clean.length <= 120) return clean
  return `${clean.slice(0, 117).trimEnd()}…`
}

/** Sized for the 560px centre column, so the text survives a square centre-crop (WhatsApp, Telegram, iMessage). */
function titleSize(title: string): number {
  const n = title.length
  if (n <= 16) return 88
  if (n <= 32) return 72
  if (n <= 52) return 60
  if (n <= 80) return 50
  return 42
}

/** Small stable number from text, so a card's cache key changes when its words do. */
function hash(text: string): number {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0
  return h
}

// ───────────────────────────── card data ─────────────────────────────
export interface OgCard {
  slug: string
  kind: 'post' | 'page' | 'home'
  title: string
  description: string | null
  badge: string
  date: string | null
  tag: string | null
  updatedAt: number
}

async function loadCard(slug: string): Promise<OgCard | null> {
  if (slug === 'home') {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
    let heroTitle = 'I build things for the web and automate the boring parts.'
    let tagline = 'Software engineer'
    if (row) {
      try {
        const s = JSON.parse(row) as { heroTitle?: string; tagline?: string }
        if (s.heroTitle) heroTitle = s.heroTitle
        if (s.tagline) tagline = s.tagline
      } catch {
        // fall back to defaults
      }
    }
    return {
      slug,
      kind: 'home',
      title: heroTitle,
      description: null,
      badge: tagline,
      date: null,
      tag: null,
      updatedAt: hash(`${heroTitle}|${tagline}`)
    }
  }

  const post = await env.DB.prepare(
    `SELECT slug, title, excerpt, seo_description, reading_minutes, published_at, updated_at
     FROM posts WHERE slug = ? AND status = 'published'`
  )
    .bind(slug)
    .first<{
      slug: string
      title: string
      excerpt: string | null
      seo_description: string | null
      reading_minutes: number
      published_at: number | null
      updated_at: number
    }>()
  if (post) {
    const tagRow = await env.DB.prepare(
      'SELECT t.name FROM post_tags pt JOIN tags t ON t.slug = pt.tag_slug WHERE pt.post_id = (SELECT id FROM posts WHERE slug = ?) ORDER BY t.name LIMIT 1'
    )
      .bind(slug)
      .first<string>('name')
    return {
      slug,
      kind: 'post',
      title: post.title,
      description: post.excerpt ?? post.seo_description,
      badge: `${Math.max(1, post.reading_minutes)} min read`,
      date: formatDate(post.published_at ?? post.updated_at),
      tag: tagRow ?? null,
      updatedAt: post.updated_at
    }
  }

  const page = await env.DB.prepare('SELECT slug, title, seo_description, updated_at FROM pages WHERE slug = ?')
    .bind(slug)
    .first<{ slug: string; title: string; seo_description: string | null; updated_at: number }>()
  if (page) {
    return {
      slug,
      kind: 'page',
      title: page.title,
      description: page.seo_description,
      badge: formatDate(page.updated_at) ?? 'Page',
      date: null,
      tag: null,
      updatedAt: page.updated_at
    }
  }
  return builtinCard(slug)
}

/** Cards for the app's own routes. Prefixed `site-` so they never collide with a CMS page of the same slug (e.g. the contact subdomain). */
async function builtinCard(slug: string): Promise<OgCard | null> {
  let title: string
  let description: string | null
  if (slug === 'site-about') {
    title = 'About'
    description = null
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'about'").first<string>('value')
    try {
      const a = row ? (JSON.parse(row) as { seoTitle?: string; seoDescription?: string }) : {}
      if (a.seoTitle) title = a.seoTitle.replace(/\s*[·|—-]\s*Raditya Harya$/, '') || title
      description = a.seoDescription || null
    } catch {
      // keep the defaults
    }
  } else if (slug === 'site-work') {
    title = 'Work'
    description = 'Tools, side projects and experiments.'
  } else if (slug === 'site-contact') {
    title = 'Contact'
    description = 'Got a project, a question or a messy problem? Send a note.'
  } else {
    return null
  }
  return { slug, kind: 'page', title, description, badge: '', date: null, tag: null, updatedAt: hash(`${title}|${description}`) }
}

// ───────────────────────────── card tree ─────────────────────────────
async function buildCard(card: OgCard): Promise<{ element: VNode; fonts: Awaited<ReturnType<typeof loadFonts>> }> {
  const [fonts, markBuf] = await Promise.all([loadFonts(), loadAsset('/brand/mark-lime.svg')])
  const markSrc = `data:image/svg+xml;base64,${toBase64(markBuf)}`
  const title = truncateTitle(card.title)
  const size = titleSize(title)
  const meta = [card.badge, card.date, card.tag ? `#${card.tag}` : null].filter(Boolean).join('  ·  ')
  const sub = card.description
    ? card.description.length > 90
      ? `${card.description.slice(0, 87).trimEnd()}…`
      : card.description
    : null

  // Everything that matters sits in a centred 560px column: chat apps crop the card to a square
  // around the middle, and the sides are only decoration.
  const element = h(
    'div',
    {
      style: {
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        flexDirection: 'column',
        padding: 36,
        backgroundColor: PAPER,
        fontFamily: 'Instrument Sans',
        color: INK
      }
    },
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          padding: '0 48px',
          backgroundColor: LIME,
          borderRadius: 28,
          overflow: 'hidden'
        }
      },
      h('div', {
        style: { position: 'absolute', top: -170, right: -150, width: 460, height: 460, borderRadius: 460, backgroundColor: INK, opacity: 0.14 }
      }),
      h('div', {
        style: { position: 'absolute', bottom: -190, left: -170, width: 400, height: 400, borderRadius: 400, backgroundColor: INK, opacity: 0.08 }
      }),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, width: 560, textAlign: 'center' } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              padding: '7px 14px',
              backgroundColor: INK,
              color: PAPER,
              borderRadius: 8,
              fontFamily: 'Instrument Sans',
              fontWeight: 600,
              fontSize: 22,
              lineHeight: 1
            }
          },
          card.kind === 'post' ? 'Writing' : card.kind === 'page' ? 'Page' : 'radityaharya.com'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              justifyContent: 'center',
              textAlign: 'center',
              fontFamily: 'Bricolage Grotesque',
              fontWeight: 700,
              fontSize: size,
              lineHeight: 1.04,
              letterSpacing: '-0.035em',
              color: INK
            }
          },
          title
        ),
        sub ? h('div', { style: { display: 'flex', justifyContent: 'center', textAlign: 'center', fontSize: 25, lineHeight: 1.3, color: OLIVE } }, sub) : null,
        meta ? h('div', { style: { display: 'flex', fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 21, color: OLIVE, opacity: 0.8 } }, meta) : null
      )
    ),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, height: 84 } },
      h('img', { src: markSrc, width: 44, height: 44 }),
      h('div', { style: { display: 'flex', fontFamily: 'Bricolage Grotesque', fontWeight: 700, fontSize: 28, color: INK } }, 'Raditya Harya')
    )
  )

  return { element, fonts }
}

// ───────────────────────────── public renderer ─────────────────────────────
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/

export interface OgResult {
  png: ArrayBuffer
  cacheStatus: 'hit' | 'miss'
  cacheControl: string
  etag: string
}

/**
 * Render (or serve from R2 cache) the OG PNG for a slug.
 * Returns null when the slug doesn't match a published post, page, or `home`.
 */
export async function renderOgImage(rawSlug: string, origin = 'http://localhost'): Promise<OgResult | null> {
  assetOrigin = origin
  const slug = rawSlug.replace(/\.png$/i, '')
  if (!SLUG_RE.test(slug)) return null

  // Look up the card first: we need `updatedAt` for the cache key, and unknown
  // slugs should 404 without touching the renderer.
  const card = await loadCard(slug)
  if (!card) return null

  const key = `og/${slug}-v5-${card.updatedAt}.png`
  const existing = await env.MEDIA.get(key)
  if (existing) {
    const png = await existing.arrayBuffer()
    return {
      png,
      cacheStatus: 'hit',
      cacheControl: CACHE_CONTROL,
      etag: `"${key}-${png.byteLength}"`
    }
  }

  const { element, fonts } = await buildCard(card)
  const bytes = await renderPng(element, fonts)
  const png = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

  await env.MEDIA.put(key, png, {
    httpMetadata: { contentType: 'image/png', cacheControl: CACHE_CONTROL }
  })

  return {
    png,
    cacheStatus: 'miss',
    cacheControl: CACHE_CONTROL,
    etag: `"${key}-${png.byteLength}"`
  }
}
