import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { requireBlog } from '#/lib/blog-gate'
import { createFileRoute } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { z } from 'zod'
import { postsQuery, tagsQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { Button } from '#/components/ui/button'
import { fieldClass } from '#/components/ui/input'
import { EmptyState } from '#/components/site/empty-state'
import { PageHeader } from '#/components/site/page-header'
import { PostList } from '#/components/site/post-list'
import { BlogPending } from '#/components/site/pending'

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
  beforeLoad: requireBlog,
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
        title="Writing"
        description="Notes on web development, self-hosting, Cloudflare and whatever I have been tinkering with lately."
      >
        <div className="mt-8">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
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
              placeholder="Search posts"
              aria-label="Search posts"
              autoComplete="off"
              spellCheck={false}
              className={cn(fieldClass, 'h-11 pr-10 pl-10')}
            />
            <kbd
              className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 items-center rounded-xs bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground sm:inline-flex"
              aria-hidden
            >
              /
            </kbd>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Filter by tag">
            <TagChip active={!activeTag} onClick={() => updateSearch({ tag: undefined })}>
              All
            </TagChip>
            {visibleTags.map((tag) => {
              const active = activeTag === tag.slug
              return (
                <TagChip key={tag.slug} active={active} onClick={() => updateSearch({ tag: active ? undefined : tag.slug })}>
                  {tag.name}
                  {typeof tag.count === 'number' ? <span className="font-mono text-[11px] opacity-60">{tag.count}</span> : null}
                </TagChip>
              )
            })}
            {tags.length > TAG_PREVIEW_COUNT ? (
              <TagChip active={false} onClick={() => setShowAllTags((current) => !current)} aria-expanded={showAllTags}>
                {showAllTags ? 'Fewer' : `+${tags.length - TAG_PREVIEW_COUNT} more`}
              </TagChip>
            ) : null}
          </div>
        </div>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? 'post' : 'posts'}
          {activeTagName ? <> tagged <span className="font-semibold text-foreground">{activeTagName}</span></> : null}
          {q.trim() ? <> matching <span className="font-semibold text-foreground">“{q.trim()}”</span></> : null}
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
              <Button type="button" variant="ink" onClick={clearFilters}>
                Clear filters
              </Button>
            </div>
          </EmptyState>
        )}
      </div>
    </>
  )
}

function TagChip({
  active,
  className,
  ...props
}: React.ComponentProps<'button'> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-[13px] font-medium transition-colors',
        active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}
