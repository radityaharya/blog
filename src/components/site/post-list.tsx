import type { ReactNode } from 'react'
import type { PostSummary } from '#/lib/types'
import { cn } from '#/lib/utils'
import { PostRow } from './post-row'

export function groupPostsByYear(posts: PostSummary[]) {
  const groups = new Map<string, PostSummary[]>()
  for (const post of posts) {
    const year = post.publishedAt ? String(new Date(post.publishedAt).getUTCFullYear()) : 'Undated'
    const list = groups.get(year) ?? []
    list.push(post)
    groups.set(year, list)
  }
  return [...groups.entries()]
}

/** Bordered rows grouped by year, with a display-year heading per group. */
export function PostList({ posts, empty }: { posts: PostSummary[]; empty?: ReactNode }) {
  if (!posts.length) return <>{empty}</>
  return (
    <div className="space-y-12">
      {groupPostsByYear(posts).map(([year, list]) => (
        <section key={year} aria-label={year}>
          <div className="mb-4 flex items-center gap-3">
            <h2 className="font-display text-2xl leading-none font-normal">{year}</h2>
            <span className="h-0 flex-1 border-t-[3px] border-dashed border-line opacity-25" aria-hidden />
            <span className="font-mono text-xs font-bold text-text-3">
              {list.length} {list.length === 1 ? 'post' : 'posts'}
            </span>
          </div>
          <ul className="overflow-hidden rounded-[14px] border-[3px] border-line bg-surface shadow-[5px_5px_0_var(--shadow)]">
            {list.map((post, i) => (
              <PostRow key={post.id} post={post} className={cn(i > 0 && 'border-t-2 border-line')} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
