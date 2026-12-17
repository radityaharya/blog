/**
 * Dynamic OG card renderer — "sticker press" style.
 *
 * 1200×630 PNG rendered with satori + resvg-wasm (via workers-og), running on
 * Cloudflare Workers. Fonts and the mascot PNG are pulled once from the static
 * assets binding and cached in isolate memory; finished PNGs are cached in R2
 * under `og/<slug>-<updatedAt>.png` so repeat requests never re-render.
 */
import type { ReactNode } from 'react'
import { ImageResponse } from 'workers-og'
import { env } from './env'

// ───────────────────────────── design tokens ─────────────────────────────
const INK = '#23182f'
const PAPER = '#fffdf7'
const CREAM = '#fff8ee'
const BUTTER = '#ffe48a'
const TANGERINE = '#ffa458'
const PLUM = '#62577a'
const PINK = '#ffadd0'
const CYAN = '#a8dcff'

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
  { name: 'Dela Gothic One', weight: 400, path: '/fonts/dela-gothic-one-400.woff' },
  { name: 'Zen Kaku Gothic New', weight: 700, path: '/fonts/zen-kaku-gothic-new-700.woff' },
  { name: 'Zen Kaku Gothic New', weight: 900, path: '/fonts/zen-kaku-gothic-new-900.woff' },
  { name: 'M PLUS 1 Code', weight: 500, path: '/fonts/m-plus-1-code-500.woff' }
]

async function loadFonts() {
  const fonts = await Promise.all(
    FONT_DEFS.map(async (f) => ({
      name: f.name,
      weight: f.weight,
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

function titleSize(title: string): number {
  const n = title.length
  if (n <= 28) return 78
  if (n <= 48) return 66
  if (n <= 78) return 54
  return 45
}

// ───────────────────────────── card data ─────────────────────────────
export interface OgCard {
  slug: string
  kind: 'post' | 'page' | 'home'
  title: string
  description: string | null
  sticker: string
  date: string | null
  tag: string | null
  updatedAt: number
  mascot: 'mascot-reading' | 'mascot'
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
      description: 'Writing on the web, self-hosting and automation.',
      sticker: tagline,
      date: null,
      tag: null,
      updatedAt: 0,
      mascot: 'mascot'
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
      sticker: `${Math.max(1, post.reading_minutes)} min read`,
      date: formatDate(post.published_at ?? post.updated_at),
      tag: tagRow ?? null,
      updatedAt: post.updated_at,
      mascot: 'mascot-reading'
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
      sticker: formatDate(page.updated_at) ?? 'Page',
      date: null,
      tag: null,
      updatedAt: page.updated_at,
      mascot: 'mascot'
    }
  }
  return null
}

// ───────────────────────────── card tree ─────────────────────────────
// Satori's radial-gradient doesn't tile predictably with backgroundSize, so use
// a tiny SVG tile as the repeating halftone pattern.
function halftone(color: string, gap: number, radius: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${gap}" height="${gap}"><circle cx="${gap / 2}" cy="${gap / 2}" r="${radius}" fill="${color}"/></svg>`
  return `url("data:image/svg+xml;base64,${btoa(svg)}")`
}

const DOT_BG = halftone('#ffcf5c', 22, 2.6)
const CARD_DOTS = halftone('#ffd45e', 20, 2.4)

async function buildCard(card: OgCard): Promise<{ element: ReactNode; fonts: Awaited<ReturnType<typeof loadFonts>> }> {
  const [fonts, mascotBuf] = await Promise.all([loadFonts(), loadAsset(`/og-assets/${card.mascot}.png`)])
  const mascotSrc = `data:image/png;base64,${toBase64(mascotBuf)}`
  const title = truncateTitle(card.title)
  const size = titleSize(title)
  const mascotW = 292
  const mascotH = card.mascot === 'mascot-reading' ? 268 : 246
  const kindLabel = card.kind === 'post' ? 'Writing' : card.kind === 'page' ? 'Page' : 'Home'

  const element = h(
    'div',
    {
      style: {
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        position: 'relative',
        backgroundColor: CREAM,
        backgroundImage: DOT_BG,
        backgroundSize: '22px 22px',
        backgroundRepeat: 'repeat',
        fontFamily: 'Zen Kaku Gothic New',
        color: INK
      }
    },
    h(
      'div',
      {
        style: {
          position: 'absolute',
          top: 32,
          left: 40,
          width: 1100,
          height: 548,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '34px 46px 30px',
          backgroundColor: BUTTER,
          backgroundImage: CARD_DOTS,
          backgroundSize: '20px 20px',
          backgroundRepeat: 'repeat',
          border: `8px solid ${INK}`,
          borderRadius: 26,
          boxShadow: `14px 14px 0 ${INK}`
        }
      },
      // header
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between'
          }
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 } },
          h('div', {
            style: {
              width: 20,
              height: 20,
              borderRadius: 20,
              backgroundColor: TANGERINE,
              border: `4px solid ${INK}`
            }
          }),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontFamily: 'Zen Kaku Gothic New',
                fontWeight: 900,
                fontSize: 27,
                lineHeight: 1,
                color: INK
              }
            },
            'Raditya Harya'
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              padding: '5px 18px',
              backgroundColor: PAPER,
              border: `3px solid ${INK}`,
              borderRadius: 999,
              boxShadow: `3px 3px 0 ${INK}`,
              fontFamily: 'M PLUS 1 Code',
              fontWeight: 500,
              fontSize: 20,
              lineHeight: 1.2,
              color: INK
            }
          },
          kindLabel
        )
      ),
      // main
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flex: 1,
            gap: 18,
            paddingTop: 10,
            paddingBottom: 8
          }
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              flex: 1,
              gap: 22,
              minWidth: 0
            }
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontFamily: 'Dela Gothic One',
                fontWeight: 400,
                fontSize: size,
                lineHeight: 1.14,
                letterSpacing: '-0.015em',
                color: INK
              }
            },
            title
          ),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 } },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '7px 18px',
                  backgroundColor: TANGERINE,
                  border: `4px solid ${INK}`,
                  borderRadius: 10,
                  boxShadow: `5px 5px 0 ${INK}`,
                  transform: 'rotate(-2deg)',
                  fontFamily: 'M PLUS 1 Code',
                  fontWeight: 500,
                  fontSize: 23,
                  lineHeight: 1.2,
                  color: INK
                }
              },
              card.sticker
            ),
            card.date
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontFamily: 'M PLUS 1 Code',
                      fontWeight: 500,
                      fontSize: 21,
                      lineHeight: 1.2,
                      color: PLUM
                    }
                  },
                  card.date
                )
              : null,
            card.tag
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      padding: '4px 14px',
                      backgroundColor: card.kind === 'post' ? PINK : CYAN,
                      border: `3px solid ${INK}`,
                      borderRadius: 999,
                      fontFamily: 'Zen Kaku Gothic New',
                      fontWeight: 900,
                      fontSize: 19,
                      lineHeight: 1.2,
                      color: INK
                    }
                  },
                  `#${card.tag}`
                )
              : null
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: mascotW + 10,
              height: mascotH + 8,
              transform: 'rotate(4deg)',
              flexShrink: 0
            }
          },
          h('img', {
            src: mascotSrc,
            width: mascotW,
            height: mascotH,
            style: { objectFit: 'contain' }
          })
        )
      ),
      // footer
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between'
          }
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              padding: '5px 14px',
              backgroundColor: PAPER,
              border: `3px solid ${INK}`,
              borderRadius: 8,
              boxShadow: `4px 4px 0 ${INK}`,
              fontFamily: 'M PLUS 1 Code',
              fontWeight: 500,
              fontSize: 21,
              lineHeight: 1.2,
              color: INK
            }
          },
          'radityaharya.com'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontFamily: 'Zen Kaku Gothic New',
              fontWeight: 700,
              fontSize: 19,
              lineHeight: 1.2,
              color: PLUM
            }
          },
          card.kind === 'home'
            ? 'Software engineer · Indonesia'
            : card.description
              ? card.description.length > 62
                ? `${card.description.slice(0, 59).trimEnd()}…`
                : card.description
              : 'Writing on the web, self-hosting and automation.'
        )
      )
    )
  )

  return { element: element as unknown as ReactNode, fonts }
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

  const key = card.kind === 'home' ? `og/${slug}-v1.png` : `og/${slug}-${card.updatedAt}.png`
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
  const res = new ImageResponse(element, {
    width: WIDTH,
    height: HEIGHT,
    fonts,
    format: 'png'
  })
  const png = await res.arrayBuffer()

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
