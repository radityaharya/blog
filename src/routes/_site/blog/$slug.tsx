import { useEffect, useRef, useState } from 'react'
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Clock, Eye } from 'lucide-react'
import { z } from 'zod'
import { postQuery } from '#/lib/queries'
import type { PostDetail } from '#/lib/types'
import { cn, compact, formatDate } from '#/lib/utils'
import { recordView } from '#/server/fns/posts'
import { Sticker } from '#/components/sticker'
import { LikeButton } from '#/components/site/like-button'
import { toneFor } from '#/components/site/pastel'
import { PostPending } from '#/components/site/skeletons'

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

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-15 z-40 h-1.5"
      >
        <div
          ref={progressRef}
          className="h-full origin-left bg-accent"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      <article>
        <header className="relative mt-8 mb-10">
          <div className="flex flex-col-reverse gap-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-8">
            <div className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {post.status === 'draft' ? (
                  <span className="tile-sm inline-block -rotate-3 rounded-md bg-yellow px-2.5 py-1 font-pixel text-[11px] font-bold">
                    draft preview
                  </span>
                ) : null}
                {post.tags.map((tag) => (
                  <Link
                    key={tag.slug}
                    to="/tags/$tag"
                    params={{ tag: tag.slug }}
                    className={cn(
                      'tile-sm inline-block rounded-full px-3 py-1 text-xs font-black no-underline transition-transform hover:-rotate-3',
                      toneFor(tag.slug),
                    )}
                  >
                    {tag.name}
                  </Link>
                ))}
              </div>
              <h1 className="font-display text-[clamp(2.15rem,1rem+4.6vw,3.8rem)] leading-[1.06] font-normal tracking-[-0.02em] text-balance">
                {post.title}
              </h1>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-sm font-bold text-text-2">
                <time dateTime={post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined}>
                  {post.publishedAt ? formatDate(post.publishedAt) : 'Draft'}
                </time>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4" aria-hidden />
                  {post.readingMinutes} min read
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="size-4" aria-hidden />
                  {compact(post.views)} {post.views === 1 ? 'view' : 'views'}
                </span>
              </div>
            </div>
            <Sticker
              name="mascot-reading"
              size={220}
              priority
              aria-hidden
              className="w-24 shrink-0 rotate-[5deg] self-end sm:w-32 lg:w-40 sm:self-start"
            />
          </div>
          {post.excerpt ? (
            <p className="mt-6 max-w-[44rem] text-lg leading-relaxed font-bold text-text-2">{post.excerpt}</p>
          ) : null}
          {post.coverUrl ? (
            <img
              src={post.coverUrl}
              alt=""
              className="mt-8 aspect-[16/8] w-full rounded-[18px] border-[3px] border-line object-cover shadow-[5px_5px_0_var(--shadow)]"
            />
          ) : null}
        </header>

        <div
          className={cn(
            'grid items-start gap-10 lg:gap-14',
            hasToc && 'lg:grid-cols-[minmax(0,1fr)_17rem]',
          )}
        >
          <div className="min-w-0">
            <div
              ref={articleRef}
              onClick={handleArticleClick}
              className="prose prose-rh rounded-[18px] border-[3px] border-line bg-surface p-5 shadow-[5px_5px_0_var(--shadow)] sm:p-8 lg:p-10"
              dangerouslySetInnerHTML={{ __html: post.html }}
            />

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <p className="max-w-[15rem] text-sm leading-snug font-bold text-text-2">
                Did this help? Leave a clap or two.
              </p>
              <LikeButton slug={post.slug} likes={post.likes} preview={preview} />
            </div>
          </div>

          {hasToc ? (
            <aside className="hidden self-stretch lg:block">
              <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[14px] border-[3px] border-line bg-surface p-4 shadow-[4px_4px_0_var(--shadow)]">
                <p className="px-2 pb-2 font-pixel text-[11px] font-bold text-text-3">contents</p>
                <nav aria-label="Table of contents">
                  <ul className="space-y-1">
                    {post.toc.map((item) => {
                      const active = activeId === item.id
                      return (
                        <li key={item.id} className={cn(item.depth === 3 && 'pl-3')}>
                          <a
                            href={`#${item.id}`}
                            aria-current={active ? 'location' : undefined}
                            className={cn(
                              'block rounded-md border-2 px-2.5 py-1.5 text-sm leading-snug no-underline transition-colors',
                              active
                                ? 'border-line bg-accent font-black text-ink shadow-[2px_2px_0_var(--shadow)]'
                                : 'border-transparent font-bold text-text-2 hover:border-line hover:bg-surface-2 hover:text-text',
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
        </div>

        <PostNav prev={post.prev} next={post.next} />
      </article>
    </>
  )
}

function PostNav({ prev, next }: { prev: PostDetail['prev']; next: PostDetail['next'] }) {
  if (!prev && !next) return null
  return (
    <nav aria-label="More posts" className="mt-16 grid gap-5 sm:grid-cols-2">
      {prev ? (
        <Link
          to="/blog/$slug"
          params={{ slug: prev.slug }}
          className="pressable group flex flex-col gap-2 rounded-[14px] border-[3px] border-line bg-surface p-5 no-underline shadow-[4px_4px_0_var(--shadow)] hover:bg-accent-soft"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-text-3">
            <ArrowLeft className="size-3.5" aria-hidden />
            Previous post
          </span>
          <span className="text-lg leading-snug font-black group-hover:underline group-hover:decoration-accent group-hover:decoration-[3px] group-hover:underline-offset-4">
            {prev.title}
          </span>
        </Link>
      ) : null}
      {next ? (
        <Link
          to="/blog/$slug"
          params={{ slug: next.slug }}
          className={cn(
            'pressable group flex flex-col items-end gap-2 rounded-[14px] border-[3px] border-line bg-surface p-5 text-right no-underline shadow-[4px_4px_0_var(--shadow)] hover:bg-accent-soft',
            !prev && 'sm:col-start-2',
          )}
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-text-3">
            Next post
            <ArrowRight className="size-3.5" aria-hidden />
          </span>
          <span className="text-lg leading-snug font-black group-hover:underline group-hover:decoration-accent group-hover:decoration-[3px] group-hover:underline-offset-4">
            {next.title}
          </span>
        </Link>
      ) : null}
    </nav>
  )
}
