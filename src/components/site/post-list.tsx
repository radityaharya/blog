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

/** Bordered rows grouped by year. */
export function PostList({ posts, empty }: { posts: PostSummary[]; empty?: ReactNode }) {
  if (!posts.length) return <>{empty}</>
  return (
    <div className="space-y-10">
      {groupPostsByYear(posts).map(([year, list]) => (
        <section key={year} aria-label={year}>
          <h2 className="mb-3 font-mono text-[13px] font-medium text-muted-foreground">
            {year} <span className="opacity-60">· {list.length}</span>
          </h2>
          <ul className="overflow-hidden rounded-xl border border-border bg-card">
            {list.map((post, i) => (
              <PostRow key={post.id} post={post} className={cn(i > 0 && 'border-t')} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
