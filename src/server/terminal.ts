// Server-only. Plain-text and JSON summary for `curl radityaharya.com`: the site's front door for
// terminals and agents. Skips the framework entirely (see `src/server.ts`).
import { env } from './env'
import type { SiteSettings } from '#/lib/types'

const ART = [
  '        .---------.',
  '        |  .-----. |',
  '        |  | o o | |',
  "        |  '-----' |",
  '        |  .---.   |',
  "        '--|___|--'",
  '      ____|     |____',
  "     '---------------'",
]

/** Left column width for the mascot + the gap before the text beside it. */
const GUTTER = 24
const BIO_WIDTH = 36
const LISTENING_WINDOW = 24 * 60 * 60 * 1000

type Site = Pick<SiteSettings, 'name' | 'tagline' | 'heroTitle' | 'heroBody' | 'location' | 'email' | 'socials' | 'blogEnabled'>

// Mirrors DEFAULT_SETTINGS in fns/site.ts, kept local so the Worker entry does not pull the CMS module in.
const FALLBACK: Site = {
  name: 'Raditya Harya',
  tagline: 'Software engineer',
  heroTitle: 'I build things for the web and automate the boring parts.',
  heroBody: "I'm Raditya, a software engineer from Indonesia.",
  location: 'Indonesia',
  email: 'contact@radityaharya.com',
  socials: [
    { label: 'GitHub', href: 'https://github.com/radityaharya' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/radityaharya' },
    { label: 'Bluesky', href: 'https://bsky.app/profile/radityaharya.com' },
  ],
  blogEnabled: false,
}

interface TailRow {
  title: string
  artists: string
  played_at: number
}
interface PostRow {
  slug: string
  title: string
  published_at: number
  reading_minutes: number
}
interface ProjectRow {
  name: string
  description: string | null
  repo: string | null
}

const TERMINAL_UA = /^(?:curl|wget|httpie|xh|python-requests|libwww-perl|lwp-request)\//i

function wantsJson(request: Request, url: URL): boolean {
  if (url.searchParams.has('json')) return true
  if (url.searchParams.get('format') === 'json') return true
  return (request.headers.get('accept') ?? '').toLowerCase().includes('application/json')
}

function wantsText(request: Request, url: URL): boolean {
  if (url.searchParams.has('plain') || url.searchParams.has('text')) return true
  if (url.searchParams.get('format') === 'plain') return true
  if ((request.headers.get('accept') ?? '').toLowerCase().includes('text/plain')) return true
  return TERMINAL_UA.test(request.headers.get('user-agent') ?? '')
}

/** One line, no control characters: content can never break the terminal layout. */
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
const trunc = (s: string, max: number) => {
  const t = clean(s)
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t
}

function wrap(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of clean(text).split(' ')) {
    if (!line) line = word
    else if (line.length + 1 + word.length <= width) line += ` ${word}`
    else {
      out.push(line)
      line = word
    }
  }
  if (line) out.push(line)
  return out.slice(0, 4)
}

function parseSite(row: string | null): Site {
  if (!row) return FALLBACK
  try {
    const v = JSON.parse(row) as Partial<Site>
    const str = (x: unknown, fallback: string) => (typeof x === 'string' && x.trim() ? x.trim() : fallback)
    return {
      name: str(v.name, FALLBACK.name),
      tagline: str(v.tagline, FALLBACK.tagline),
      heroTitle: str(v.heroTitle, FALLBACK.heroTitle),
      heroBody: str(v.heroBody, FALLBACK.heroBody),
      location: str(v.location, FALLBACK.location),
      email: str(v.email, FALLBACK.email),
      socials: Array.isArray(v.socials)
        ? v.socials.filter((s): s is { label: string; href: string } => !!s && typeof s.label === 'string' && typeof s.href === 'string')
        : FALLBACK.socials,
      blogEnabled: v.blogEnabled === true,
    }
  } catch {
    return FALLBACK
  }
}

const host = () => {
  try {
    return new URL(env.SITE_URL).host.replace(/^www\./, '')
  } catch {
    return 'radityaharya.com'
  }
}

/** `https://www.example.com/x/` → `example.com/x`, so links fit a terminal line. */
const pretty = (href: string) => href.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function ago(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

export async function handleTerminal(request: Request): Promise<Response | null> {
  // HEAD stays on the normal path so uptime and header probes are unaffected.
  if (request.method !== 'GET') return null
  const url = new URL(request.url)
  if (url.pathname !== '/') return null
  const json = wantsJson(request, url)
  if (!json && !wantsText(request, url)) return null

  const [siteRow, lastPlay, posts, projects] = await Promise.all([
    env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value'),
    env.DB.prepare('SELECT title, artists, played_at FROM spotify_plays ORDER BY played_at DESC LIMIT 1').first<TailRow>(),
    env.DB.prepare(
      "SELECT slug, title, published_at, reading_minutes FROM posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 3",
    ).all<PostRow>(),
    env.DB.prepare(
      'SELECT name, description, repo FROM projects WHERE featured = 1 AND hidden = 0 ORDER BY sort_order ASC, updated_at DESC LIMIT 3',
    ).all<ProjectRow>(),
  ])

  const site = parseSite(siteRow)
  const now = Date.now()
  const writing = site.blogEnabled ? posts.results : []
  const featured = projects.results
  const listening = lastPlay && lastPlay.played_at && now - lastPlay.played_at < LISTENING_WINDOW ? lastPlay : null
  const base = env.SITE_URL.replace(/\/$/, '')
  const origin = host()

  if (json) {
    const payload = {
      name: site.name,
      tagline: site.tagline,
      bio: site.heroTitle,
      location: site.location,
      localTime: CLOCK.format(new Date(now)),
      timeZone: 'Asia/Jakarta',
      email: site.email,
      url: base,
      links: {
        projects: `${base}/projects`,
        about: `${base}/about`,
        contact: `${base}/contact`,
        ...Object.fromEntries(site.socials.map((s) => [s.label.toLowerCase(), s.href])),
      },
      listening: listening ? { title: listening.title, artists: listening.artists, playedAt: new Date(listening.played_at).toISOString() } : null,
      writing: writing.map((p) => ({
        title: p.title,
        url: `${base}/blog/${p.slug}`,
        publishedAt: new Date(p.published_at).toISOString(),
        readingMinutes: p.reading_minutes,
      })),
      featured: featured.map((p) => ({ name: p.name, description: p.description, repo: p.repo })),
    }
    return new Response(`${JSON.stringify(payload, null, 2)}\n`, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'private, max-age=60',
        vary: 'accept, user-agent',
        'x-content-type-options': 'nosniff',
      },
    })
  }

  // ── text layout ──
  const right: string[] = [
    `${site.name} · ${site.tagline}`,
    `${site.location} · ${CLOCK.format(new Date(now))} WIB`,
    ...wrap(site.heroTitle, BIO_WIDTH),
  ]
  if (listening) {
    const track = trunc(`${listening.title} — ${listening.artists}`, 40)
    right[Math.max(ART.length - 1, right.length)] = `listening  ${track} · ${ago(listening.played_at, now)}`
  }

  const lines: string[] = []
  const rows = Math.max(ART.length, right.length)
  for (let i = 0; i < rows; i++) {
    const left = (ART[i] ?? '').padEnd(GUTTER)
    lines.push(`${left}${right[i] ?? ''}`.trimEnd())
  }

  const link = (label: string, value: string) => lines.push(`  ${label.padEnd(10)}${value}`)

  lines.push('')
  link('work', `${origin}/projects`)
  link('about', `${origin}/about`)
  link('contact', `${origin}/contact`)
  for (const s of site.socials) link(s.label.toLowerCase(), pretty(s.href))
  if (site.email) link('mail', site.email)

  if (site.blogEnabled) {
    lines.push('')
    link('writing', `${origin}/blog  ·  rss /rss.xml`)
    for (const p of writing) {
      const date = DAY.format(new Date(p.published_at))
      const title = trunc(p.title, 48).padEnd(48)
      lines.push(`    ${date}  ${title}  ${p.reading_minutes} min`)
    }
  }

  if (featured.length) {
    lines.push('')
    lines.push('  featured')
    for (const p of featured) {
      const name = trunc(p.name, 18).padEnd(18)
      const desc = trunc(p.description ?? p.repo ?? '', 46)
      lines.push(`    ${name}  ${desc}`.trimEnd())
    }
  }

  lines.push('')
  lines.push(`  ${base}`)
  link('json', `curl -s -H 'Accept: application/json' ${base}`)
  lines.push('')

  return new Response(lines.join('\n'), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'private, max-age=60',
      vary: 'accept, user-agent',
      'x-content-type-options': 'nosniff',
    },
  })
}
