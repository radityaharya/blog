import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { z } from 'zod'
import { postsQuery, tagsQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { Button } from '#/components/ui/button'
import { EmptyState } from '#/components/site/empty-state'
import { PageHeader, StickerTitle } from '#/components/site/page-header'
import { PostList } from '#/components/site/post-list'
import { toneFor } from '#/components/site/pastel'
import { BlogPending } from '#/components/site/skeletons'

const searchSchema = z.object({
  q: z.string().max(120).optional(),
  tag: z.string().max(80).optional(),
})

type BlogSearch = { q?: string; tag?: string }

const TAG_PREVIEW_COUNT = 10

function validateSearch(search: Record<string, unknown>): BlogSearch {
  const parsed = searchSchema.safeParse(search)
  return parsed.success ? parsed.data : {}
}

export const Route = createFileRoute('/_site/blog/')({
  validateSearch,
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(postsQuery()), queryClient.ensureQueryData(tagsQuery())]),
  pendingComponent: BlogPending,
  head: () => ({
    meta: [
      { title: 'Writing — Raditya Harya' },
      {
        name: 'description',
        content: 'Notes on web development, self-hosting, Cloudflare and whatever I am tinkering with lately.',
      },
      { property: 'og:title', content: 'Writing — Raditya Harya' },
    ],
  }),
  component: BlogIndex,
})

function BlogIndex() {
  const { data: posts } = useSuspenseQuery(postsQuery())
  const { data: tags } = useSuspenseQuery(tagsQuery())
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  const q = search.q ?? ''
  const activeTag = search.tag
  const deferredQ = useDeferredValue(q)
  const [showAllTags, setShowAllTags] = useState(false)
  const previewTags = showAllTags ? tags : tags.slice(0, TAG_PREVIEW_COUNT)
  const visibleTags =
    activeTag && !previewTags.some((tag) => tag.slug === activeTag)
      ? [...tags.filter((tag) => tag.slug === activeTag), ...previewTags]
      : previewTags

  const updateSearch = (patch: { q?: string | undefined; tag?: string | undefined }) => {
    void navigate({
      search: (prev) => {
        const next: BlogSearch = { ...prev, ...patch }
        if (!next.q) delete next.q
        if (!next.tag) delete next.tag
        return next
      },
      replace: true,
      resetScroll: false,
    })
  }

  // "/" focuses the search box, loker-style.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const activeTagName = activeTag
    ? (tags.find((tag) => tag.slug === activeTag)?.name ?? activeTag.replace(/-/g, ' '))
    : null

  const filtered = useMemo(() => {
    const needle = deferredQ.trim().toLowerCase()
    return posts.filter((post) => {
      if (activeTag && !post.tags.some((tag) => tag.slug === activeTag)) return false
      if (!needle) return true
      const haystack = [post.title, post.excerpt ?? '', ...post.tags.map((tag) => tag.name)].join(' ').toLowerCase()
      return haystack.includes(needle)
    })
  }, [posts, activeTag, deferredQ])

  const clearFilters = () => updateSearch({ q: undefined, tag: undefined })
  const filtering = q !== deferredQ

  return (
    <>
      <PageHeader
        title={<StickerTitle text="Things I've written down" word="down" tone="pink" />}
        description="Long-form notes on web development, self-hosting, Cloudflare and whatever I've been tinkering with lately."
        sticker="mascot-reading"
      >
        <div className="mt-8">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text-3"
              aria-hidden
            />
            <input
              ref={inputRef}
              type="text"
              enterKeyHint="search"
              value={q}
              onChange={(event) => updateSearch({ q: event.target.value || undefined })}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && q) {
                  event.preventDefault()
                  updateSearch({ q: undefined })
                }
              }}
              placeholder="Search posts by title, excerpt or tag…"
              aria-label="Search posts"
              autoComplete="off"
              spellCheck={false}
              className="h-14 w-full rounded-lg border-[3px] border-line bg-surface pr-14 pl-12 text-base font-bold text-text shadow-pop-2 placeholder:font-medium placeholder:text-text-3 focus:shadow-pop-3"
            />
            <kbd
              className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 items-center rounded-md border-2 border-line bg-surface-2 px-2 py-1 font-mono text-xs font-bold text-text-2 shadow-pop-1 sm:inline-flex"
              aria-hidden
            >
              /
            </kbd>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5" aria-label="Filter by tag">
            <button
              type="button"
              aria-pressed={!activeTag}
              onClick={() => updateSearch({ tag: undefined })}
              className={cn(
                'tile-sm pressable inline-flex cursor-pointer items-center rounded-full px-3.5 py-1.5 text-sm font-black',
                !activeTag ? '-rotate-2 bg-accent' : 'bg-paper',
              )}
            >
              All
            </button>
            {visibleTags.map((tag) => {
              const active = activeTag === tag.slug
              return (
                <button
                  key={tag.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateSearch({ tag: active ? undefined : tag.slug })}
                  className={cn(
                    'tile-sm pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-black',
                    active ? '-rotate-2 bg-accent' : toneFor(tag.slug),
                  )}
                >
                  {tag.name}
                  {typeof tag.count === 'number' ? (
                    <span className="font-mono text-[10px] font-bold opacity-70">{tag.count}</span>
                  ) : null}
                </button>
              )
            })}
            {tags.length > TAG_PREVIEW_COUNT ? (
              <button
                type="button"
                aria-expanded={showAllTags}
                onClick={() => setShowAllTags((current) => !current)}
                className="tile-sm pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-paper px-3.5 py-1.5 font-mono text-xs font-bold"
              >
                {showAllTags ? 'Fewer tags' : 'More tags'}
                {!showAllTags ? (
                  <span className="font-mono text-[10px] opacity-70">+{tags.length - TAG_PREVIEW_COUNT}</span>
                ) : null}
              </button>
            ) : null}
          </div>
        </div>
      </PageHeader>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-2" aria-live="polite">
          <span className="tile-sm inline-block rotate-[-3deg] rounded-md bg-yellow px-2 py-0.5 font-mono text-sm font-bold">
            {filtered.length}
          </span>
          {filtered.length === 1 ? 'post' : 'posts'}
          {activeTagName ? (
            <>
              tagged <span className="font-black text-text">{activeTagName}</span>
            </>
          ) : null}
          {q.trim() ? (
            <>
              matching <span className="font-black text-text">“{q.trim()}”</span>
            </>
          ) : null}
        </p>
        {q || activeTag ? (
          <button type="button" onClick={clearFilters} className="ink-link cursor-pointer text-sm">
            Clear filters
          </button>
        ) : null}
      </div>

      <div className={cn('transition-opacity duration-150', filtering && 'opacity-60')}>
        {filtered.length ? (
          <PostList posts={filtered} />
        ) : (
          <EmptyState title="No posts found">
            <p>
              Nothing matches
              {activeTagName ? ` the ${activeTagName} tag` : ''}
              {q.trim() ? `${activeTagName ? ' and' : ''} “${q.trim()}”` : ''} yet. Try a different word or clear the
              filters.
            </p>
            <div className="mt-5 flex justify-center">
              <Button type="button" variant="primary" onClick={clearFilters}>
                Clear filters
              </Button>
            </div>
          </EmptyState>
        )}
      </div>
    </>
  )
}
