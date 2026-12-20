import { useEffect, useRef, useState } from 'react'
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { requireBlog } from '#/lib/blog-gate'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { z } from 'zod'
import { postQuery, settingsQuery } from '#/lib/queries'
import type { PostDetail } from '#/lib/types'
import { cn, compact, formatDate } from '#/lib/utils'
import { recordView } from '#/server/fns/posts'
import { LikeButton } from '#/components/site/like-button'
import { PostPending } from '#/components/site/pending'
import { Container, Monogram, StaticChip, monoMeta } from '#/components/site/layout'
import { Button } from '#/components/ui/button'

const SITE_ORIGIN = 'https://radityaharya.com'

const previewSchema = z.object({
  preview: z.union([z.literal('1'), z.literal(1), z.literal(true)]).optional(),
})

type PostSearch = { preview?: true | 1 }

function validateSearch(search: Record<string, unknown>): PostSearch {
  const parsed = previewSchema.safeParse(search)
  if (!parsed.success || parsed.data.preview === undefined) return {}
  // Preserve `?preview=1` as 1 so the router does not redirect to `?preview=true`.
  return { preview: parsed.data.preview === true ? true : 1 }
}

export const Route = createFileRoute('/_site/blog/$slug')({
  beforeLoad: requireBlog,
  validateSearch,
  loaderDeps: ({ search }) => ({ preview: Boolean(search.preview) }),
  loader: ({ params, deps, context: { queryClient } }) =>
    queryClient.ensureQueryData(postQuery(params.slug, deps.preview)),
  pendingComponent: PostPending,
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [] }
    const post = loaderData
    const pageTitle = `${post.seoTitle ?? post.title} — Raditya Harya`
    const description = post.seoDescription ?? post.excerpt ?? undefined
    const canonical = `${SITE_ORIGIN}/blog/${post.slug}`
    const image = post.coverUrl ? new URL(post.coverUrl, SITE_ORIGIN).href : undefined
    return {
      meta: [
        { title: pageTitle },
        ...(description ? [{ name: 'description', content: description }] : []),
        { property: 'og:type', content: 'article' },
        { property: 'og:title', content: post.seoTitle ?? post.title },
        ...(description ? [{ property: 'og:description', content: description }] : []),
        { property: 'og:url', content: canonical },
        ...(image ? [{ property: 'og:image', content: image }] : []),
        { name: 'twitter:title', content: post.seoTitle ?? post.title },
        ...(description ? [{ name: 'twitter:description', content: description }] : []),
        ...(image ? [{ name: 'twitter:image', content: image }] : []),
      ],
      links: [{ rel: 'canonical', href: canonical }],
    }
  },
  component: BlogPost,
})

function BlogPost() {
  const { slug } = Route.useParams()
  const search = Route.useSearch()
  const preview = Boolean(search.preview)
  const { data: post } = useSuspenseQuery(postQuery(slug, preview))

  const queryClient = useQueryClient()
  const articleRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const copyTimers = useRef(new Map<Element, number>())

  const [activeId, setActiveId] = useState<string | null>(post.toc[0]?.id ?? null)
  const tocKey = post.toc.map((item) => item.id).join('|')

  // Record one view per session and push the fresh count into the post cache.
  useEffect(() => {
    if (post.status !== 'published') return
    const key = `viewed:${slug}`
    let alreadyViewed = false
    try {
      alreadyViewed = Boolean(sessionStorage.getItem(key))
      if (!alreadyViewed) sessionStorage.setItem(key, '1')
    } catch {
      /* ignore storage failures and still record the view */
    }
    if (alreadyViewed) return
    void recordView({ data: { slug } })
      .then(({ views }) => {
        queryClient.setQueryData<PostDetail>(postQuery(slug, preview).queryKey, (old) =>
          old ? { ...old, views } : old,
        )
      })
      .catch(() => {})
  }, [slug, preview, post.status, queryClient])

  // Reading progress bar under the sticky topbar.
  useEffect(() => {
    let raf = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const doc = document.documentElement
        const max = doc.scrollHeight - window.innerHeight
        const progress = max <= 0 ? 1 : Math.min(1, Math.max(0, window.scrollY / max))
        if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      cancelAnimationFrame(raf)
    }
  }, [slug])

  // Scrollspy for the sticky table of contents.
  useEffect(() => {
    const ids = tocKey ? tocKey.split('|') : []
    setActiveId(ids[0] ?? null)
    if (!ids.length) return
    const headings = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (!headings.length) return
    // Active = last heading whose top has crossed 120px below the viewport top.
    // Position-based (not IntersectionObserver) so jumps/anchor links stay correct.
    let raf = 0
    const update = () => {
      raf = 0
      let current = headings[0]!.id
      for (const h of headings) {
        if (h.getBoundingClientRect().top - 120 <= 0) current = h.id
        else break
      }
      setActiveId(current)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [tocKey, slug])

  // Clean up pending copy-button timers on unmount.
  useEffect(() => {
    const timers = copyTimers.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const handleArticleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element | null
    const button = target?.closest?.('[data-copy]') as HTMLButtonElement | null
    if (!button) return
    const pre = button.closest('figure.code-block')?.querySelector('pre')
    if (!pre) return
    const text = pre.textContent ?? ''
    const markCopied = () => {
      button.setAttribute('data-copied', 'true')
      button.textContent = 'Copied'
      const previous = copyTimers.current.get(button)
      if (previous) window.clearTimeout(previous)
      const timer = window.setTimeout(() => {
        if (button.isConnected) {
          button.removeAttribute('data-copied')
          button.textContent = 'Copy'
        }
        copyTimers.current.delete(button)
      }, 1500)
      copyTimers.current.set(button, timer)
    }
    const copyWithFallback = async () => {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return
      }
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      if (!ok) throw new Error('copy failed')
    }
    void copyWithFallback().then(markCopied).catch(() => {})
  }

  const hasToc = post.toc.length > 0
  const { data: settings } = useSuspenseQuery(settingsQuery())
  const [linkCopied, setLinkCopied] = useState(false)
  const copyLink = () => {
    void navigator.clipboard
      ?.writeText(window.location.href.split('?')[0]!)
      .then(() => {
        setLinkCopied(true)
        window.setTimeout(() => setLinkCopied(false), 1500)
      })
      .catch(() => {})
  }

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-16 z-40 h-0.5">
        <div ref={progressRef} className="h-full origin-left bg-brand" style={{ transform: 'scaleX(0)' }} />
      </div>

      <Container className="pt-10 md:pt-14">
        <article className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_680px_minmax(0,1fr)]">
          <div className="min-w-0 lg:col-start-2">
            <header className="seq">
              <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
                {post.status === 'draft' ? (
                  <span className="inline-flex h-[22px] items-center rounded-xs bg-warning-soft px-2 text-[11.5px] font-semibold text-warning">
                    Draft preview
                  </span>
                ) : null}
                {post.tags.slice(0, 2).map((tag) => (
                  <Link
                    key={tag.slug}
                    to="/tags/$tag"
                    params={{ tag: tag.slug }}
                    className="inline-flex h-[22px] items-center rounded-xs bg-peach px-2 text-[11.5px] font-semibold text-[#16140f] no-underline"
                  >
                    {tag.name}
                  </Link>
                ))}
                <span className={monoMeta}>
                  {post.publishedAt ? formatDate(post.publishedAt) : 'Draft'} · {post.readingMinutes} min read
                  {post.views ? ` · ${compact(post.views)} ${post.views === 1 ? 'view' : 'views'}` : ''}
                </span>
              </div>
              <h1 className="font-display text-[clamp(2rem,1.3rem+2.8vw,3.25rem)] leading-[1.08] font-bold tracking-[-0.03em] text-balance">
                {post.title}
              </h1>
              {post.excerpt ? (
                <p className="mt-5 text-[clamp(1.125rem,1.05rem+0.4vw,1.3125rem)] leading-[1.5] text-muted-foreground">{post.excerpt}</p>
              ) : null}
              <div className="mt-8 flex items-center gap-3 border-y border-border py-4">
                <Monogram size={40} className="rounded-[9px]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-tight font-semibold">{settings.name}</p>
                  <p className="text-[13px] text-muted-foreground">{settings.tagline}</p>
                </div>
                <Button type="button" size="sm" onClick={copyLink}>
                  {linkCopied ? 'Copied' : 'Copy link'}
                </Button>
              </div>
              {post.coverUrl ? (
                <img src={post.coverUrl} alt="" className="mt-8 aspect-[16/8] w-full rounded-2xl border border-border object-cover" />
              ) : null}
            </header>

            <div
              ref={articleRef}
              onClick={handleArticleClick}
              className="prose prose-rh mt-10"
              dangerouslySetInnerHTML={{ __html: post.html }}
            />

            {post.tags.length ? (
              <div className="reveal mt-12 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-sm text-muted-foreground">Topics</span>
                {post.tags.map((tag) => (
                  <Link key={tag.slug} to="/tags/$tag" params={{ tag: tag.slug }} className="no-underline">
                    <StaticChip className="hover:bg-muted">{tag.name}</StaticChip>
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-border pt-8">
              <p className="text-sm text-muted-foreground">Did this help? Leave a clap or two.</p>
              <LikeButton slug={post.slug} likes={post.likes} preview={preview} />
            </div>

            <PostNav prev={post.prev} next={post.next} />
          </div>

          {hasToc ? (
            <aside className="hidden pl-4 lg:col-start-3 lg:row-start-1 xl:block">
              <div className="sticky top-24 max-h-[calc(100dvh-7rem)] max-w-[220px] overflow-y-auto">
                <p className="pb-2 text-[13px] font-semibold">Contents</p>
                <nav aria-label="Table of contents">
                  <ul className="space-y-0.5 border-l border-border">
                    {post.toc.map((item) => {
                      const active = activeId === item.id
                      return (
                        <li key={item.id}>
                          <a
                            href={`#${item.id}`}
                            aria-current={active ? 'location' : undefined}
                            className={cn(
                              '-ml-px block border-l py-1 text-[13px] leading-snug no-underline transition-colors',
                              item.depth === 3 ? 'pl-6' : 'pl-3',
                              active
                                ? 'border-foreground font-medium text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                          >
                            {item.text}
                          </a>
                        </li>
                      )
                    })}
                  </ul>
                </nav>
              </div>
            </aside>
          ) : null}
        </article>
      </Container>
    </>
  )
}

function PostNav({ prev, next }: { prev: PostDetail['prev']; next: PostDetail['next'] }) {
  if (!prev && !next) return null
  const card =
    'group flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 no-underline transition-[border-color,translate] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:-translate-y-0.5 hover:border-input'
  return (
    <nav aria-label="More posts" className="reveal-stagger mt-12 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link to="/blog/$slug" params={{ slug: prev.slug }} className={card}>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ArrowLeft className="size-3.5 transition-transform duration-[var(--duration-fast)] group-hover:-translate-x-0.5" aria-hidden />
            Previous
          </span>
          <span className="font-display text-lg leading-snug font-bold tracking-[-0.01em]">{prev.title}</span>
        </Link>
      ) : null}
      {next ? (
        <Link
          to="/blog/$slug"
          params={{ slug: next.slug }}
          className={cn(card, 'items-end text-right', !prev && 'sm:col-start-2')}
        >
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            Next
            <ArrowRight className="size-3.5 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5" aria-hidden />
          </span>
          <span className="font-display text-lg leading-snug font-bold tracking-[-0.01em]">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  )
}
