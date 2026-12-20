import { Link } from '@tanstack/react-router'
import type { PostSummary } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'

/** One writing row: title, date and reading time. Renders an <li> for a bordered <ul>. */
export function PostRow({
  post,
  className,
  showExcerpt = false,
}: {
  post: PostSummary
  className?: string
  showExcerpt?: boolean
}) {
  return (
    <li className={cn('border-border', className)}>
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group flex items-baseline gap-4 px-5 py-4 no-underline transition-colors hover:bg-panel"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg leading-snug font-bold tracking-[-0.01em] text-balance">
            {post.title}
          </span>
          {showExcerpt && post.excerpt ? (
            <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{post.excerpt}</span>
          ) : null}
        </span>
        <span className="hidden shrink-0 gap-3 text-[13px] text-muted-foreground sm:flex">
          <span>{post.readingMinutes} min</span>
          <time className="font-mono text-xs leading-5">{formatDate(post.publishedAt)}</time>
        </span>
      </Link>
    </li>
  )
}

export default PostRow
