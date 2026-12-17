import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { activityQuery, nowPlayingQuery, postsQuery, projectsQuery, settingsQuery } from '#/lib/queries'
import { HeroCollage } from '#/components/site/hero-collage'
import { buttonVariants } from '#/components/ui/button'
import { cn, formatDate } from '#/lib/utils'
import type { PostSummary } from '#/lib/types'

export const Route = createFileRoute('/_site/')({
  loader: ({ context: { queryClient } }) => {
    // Non-critical: start these now, don't block the first paint on them.
    void queryClient.prefetchQuery(projectsQuery())
    void queryClient.prefetchQuery(activityQuery())
    return queryClient.ensureQueryData(postsQuery())
  },
  component: Home,
})

/** Renders the hero title with one word lifted into a tilted sticker. */
function StickerHeadline({ text }: { text: string }) {
  const words = text.trim().split(/\s+/)
  const pick = words.findIndex((w) => /^boring/i.test(w))
  const i = pick >= 0 ? pick : words.length - 2
  return (
    <>
      {words.map((w, idx) => (
        <span key={idx}>
          {idx === i ? <em className="sticker mx-[0.06em] not-italic">{w}</em> : w}
          {idx < words.length - 1 ? ' ' : ''}
        </span>
      ))}
      <span className="ml-1 inline-block h-[0.8em] w-[0.42em] translate-y-[0.08em] animate-blink bg-accent align-baseline" />
    </>
  )
}

function Home() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const { data: posts } = useSuspenseQuery(postsQuery())

  return (
    <>
      <section className="relative isolate mt-6 mb-14 overflow-hidden rounded-[20px] border-[3px] border-line bg-hero text-ink shadow-[6px_6px_0_var(--shadow)] dark:text-paper">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 [--pat-ink:var(--hero-dots)] halftone [mask-image:linear-gradient(to_right,black,transparent)]" />
        <div className="relative grid items-center gap-4 px-6 pt-8 pb-10 sm:px-10 lg:grid-cols-[1.25fr_1fr] lg:gap-2 lg:py-12 lg:pr-6">
          <div className="order-2 flex flex-col gap-6 lg:order-1">
            <h1 className="text-[clamp(2.2rem,1.1rem+3.4vw,3.5rem)] leading-[1.1] tracking-[-0.02em]">
              <StickerHeadline text={s.heroTitle} />
            </h1>
            <p className="max-w-[34rem] text-[1.0625rem] leading-relaxed font-bold text-[color:var(--hero-text-2)]">
              {s.heroBody}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/blog" className={buttonVariants({ variant: 'ink', size: 'lg' })}>
                Read the blog
              </Link>
              <Link to="/projects" className={buttonVariants({ size: 'lg' })}>
                See what I've built
              </Link>
            </div>
            <NowPlaying />
          </div>
          <div className="order-1 lg:order-2">
            <HeroCollage />
          </div>
        </div>
      </section>

      <LatestWriting posts={posts} />
      <ProjectsStrip />
      <Activity />
    </>
  )
}

function NowPlaying() {
  const { data } = useQuery(nowPlayingQuery())
  if (!data) return null
  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer"
      className="pressable group inline-flex max-w-full items-center gap-3 self-start rounded-full border-2 border-ink bg-paper py-1.5 pr-4 pl-1.5 text-sm text-ink no-underline shadow-[3px_3px_0_var(--ink)]"
    >
      {data.image ? (
        <img src={data.image} alt="" width={32} height={32} className="size-8 rounded-full border-2 border-ink" />
      ) : null}
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[0, 1, 2].map((b) => (
          <span
            key={b}
            className={cn('w-[3px] rounded-sm bg-accent', data.isPlaying ? 'animate-[eq_0.9s_ease-in-out_infinite]' : 'h-1')}
            style={{ height: data.isPlaying ? undefined : 4, animationDelay: `${b * 0.15}s` }}
          />
        ))}
      </span>
      <span className="truncate">
        <span className="font-black">{data.isPlaying ? 'Listening to' : 'Last played'}</span>{' '}
        <span className="font-bold">{data.title}</span>
        <span className="text-[color:var(--plum-600)]"> · {data.artist}</span>
      </span>
    </a>
  )
}

function SectionHead({ title, sticker, to, cta }: { title: string; sticker: string; to: string; cta: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h2 className="flex items-center gap-3 font-display text-[clamp(1.9rem,1.2rem+2.4vw,2.8rem)] leading-none font-normal">
        {title}
        <span className="tile-sm rotate-[-4deg] rounded-md bg-yellow px-2 py-0.5 font-mono text-base font-bold">
          {sticker}
        </span>
      </h2>
      <Link to={to} className="ink-link text-sm">
        {cta}
      </Link>
    </div>
  )
}

const TAG_TONES = ['bg-pink', 'bg-cyan', 'bg-lime', 'bg-violet', 'bg-yellow', 'bg-green']
const tone = (s: string) => TAG_TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TAG_TONES.length]

function LatestWriting({ posts }: { posts: PostSummary[] }) {
  const list = [...posts.filter((p) => p.featured), ...posts.filter((p) => !p.featured)].slice(0, 6)
  return (
    <section className="mb-20">
      <SectionHead title="Writing" sticker={String(posts.length).padStart(2, '0')} to="/blog" cta="All posts" />
      <ul className="overflow-hidden rounded-[14px] border-[3px] border-line bg-surface shadow-[5px_5px_0_var(--shadow)]">
        {list.map((p, i) => (
          <li key={p.id} className={cn(i > 0 && 'border-t-2 border-line')}>
            <Link
              to="/blog/$slug"
              params={{ slug: p.slug }}
              className="group relative flex items-start gap-4 px-5 py-5 no-underline transition-colors hover:bg-accent-soft sm:items-center sm:px-6"
            >
              <span
                className={cn(
                  'tile-sm grid size-12 shrink-0 place-items-center rounded-lg font-display text-xl transition-transform duration-200 ease-pop group-hover:-rotate-6',
                  tone(p.slug),
                )}
                aria-hidden
              >
                {p.title.replace(/[^A-Za-z0-9]/g, '').charAt(0)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-snug font-black text-balance group-hover:underline group-hover:decoration-accent group-hover:decoration-[3px] group-hover:underline-offset-4">
                  {p.title}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text-2">
                  <time className="font-mono">{formatDate(p.publishedAt)}</time>
                  <span>{p.readingMinutes} min read</span>
                  {p.featured && (
                    <span className="tile-sm rounded-full bg-accent px-2 text-xs font-black !shadow-none">featured</span>
                  )}
                  {p.tags.slice(0, 2).map((t) => (
                    <span key={t.slug} className="hidden rounded-full border-2 border-line px-2 text-xs font-black sm:inline">
                      {t.name}
                    </span>
                  ))}
                </span>
              </span>
              {p.coverUrl ? (
                <img
                  src={p.coverUrl}
                  alt=""
                  loading="lazy"
                  className="pointer-events-none absolute top-1/2 right-6 hidden h-24 w-36 -translate-y-1/2 rotate-3 rounded-lg border-2 border-ink object-cover opacity-0 shadow-[4px_4px_0_var(--ink)] transition-all duration-200 ease-pop group-hover:rotate-[-3deg] group-hover:opacity-100 lg:block"
                />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProjectsStrip() {
  const { data } = useQuery(projectsQuery())
  const featured = (data ?? []).filter((p) => p.featured).slice(0, 3)
  if (!featured.length) return null
  const tilts = ['-rotate-1', 'rotate-[0.6deg]', '-rotate-[0.6deg]']
  return (
    <section className="mb-20">
      <SectionHead title="Things I've built" sticker="★" to="/projects" cta="All projects" />
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {featured.map((p, i) => (
          <li key={p.id}>
            <a
              href={p.url ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'tile pressable flex h-full flex-col gap-3 rounded-[14px] p-5 no-underline transition-transform hover:rotate-0',
                PROJECT_TONES[i % PROJECT_TONES.length],
                tilts[i % 3],
              )}
            >
              <span className="font-display text-2xl leading-tight">{p.name}</span>
              <span className="flex-1 text-sm leading-relaxed font-bold">{p.description ?? 'No description yet.'}</span>
              <span className="flex items-center gap-3 font-mono text-xs font-bold">
                {p.language && <span className="rounded-full border-2 border-ink bg-paper px-2 py-0.5">{p.language}</span>}
                {typeof p.stars === 'number' && <span>★ {p.stars}</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

const PROJECT_TONES = ['bg-pink', 'bg-yellow', 'bg-cyan', 'bg-lime', 'bg-violet']
const LEVELS = ['bg-sunken border-border', 'bg-[#ffd9b8] border-line', 'bg-[#ffbf85] border-line', 'bg-accent border-line', 'bg-[#e8772a] border-line']
function Activity() {
  const { data } = useQuery(activityQuery())
  if (!data) return null
  const days = data.days
  const max = Math.max(1, ...days.map((d) => d.count))
  const weeks: (typeof days)[] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  const total = data.languages.reduce((a, l) => a + l.size, 0)
  return (
    <section className="panel !border-[3px] p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-3xl font-normal">Shipping log</h2>
        <p className="text-sm text-text-2">
          <span className="tile-sm inline-block rotate-[-3deg] rounded-md bg-yellow px-2 py-0.5 font-mono font-bold">
            {data.total.toLocaleString()}
          </span>{' '}
          contributions this year
        </p>
      </div>
      <div className="flex gap-[3px] overflow-x-auto pb-2 sm:gap-1">
        {weeks.map((w, wi) => (
          <div key={wi} className="flex min-w-2.5 flex-1 flex-col gap-[3px] sm:gap-1">
            {w.map((d) => (
              <span
                key={d.date}
                title={`${d.count} on ${d.date}`}
                className={cn(
                  'aspect-square w-full rounded-[3px] border-[1.5px]',
                  LEVELS[d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4))],
                )}
              />
            ))}
          </div>
        ))}
      </div>
      {total > 0 && (
        <div className="mt-6">
          <div className="flex h-5 overflow-hidden rounded-full border-2 border-line">
            {data.languages.map((l) => (
              <span
                key={l.name}
                title={l.name}
                className="h-full border-r-2 border-line last:border-r-0"
                style={{ width: `${(l.size / total) * 100}%`, background: l.color ?? 'var(--violet)' }}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {data.languages.slice(0, 6).map((l) => (
              <li key={l.name} className="flex items-center gap-1.5 font-bold">
                <span className="size-2.5 rounded-full border border-line" style={{ background: l.color ?? 'var(--violet)' }} />
                {l.name}
                <span className="font-mono text-text-3">{Math.round((l.size / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
