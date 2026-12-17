import { Link } from '@tanstack/react-router'
import type { PostSummary } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { titleLetter, toneFor } from './pastel'

/**
 * One writing row, in the loker job-board style: pastel letter tile, bold
 * title, mono date + reading time, chips, and a tilted cover peek on hover.
 * Renders an <li> so it drops straight into a bordered <ul>.
 */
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
    <li className={cn('border-line', className)}>
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group relative flex items-start gap-4 px-5 py-5 no-underline transition-colors hover:bg-accent-soft sm:items-center sm:px-6"
      >
        <span
          className={cn(
            'tile-sm grid size-12 shrink-0 place-items-center rounded-lg font-display text-xl transition-transform duration-200 ease-pop group-hover:-rotate-6',
            toneFor(post.slug),
          )}
          aria-hidden
        >
          {titleLetter(post.title)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-snug font-black text-balance group-hover:underline group-hover:decoration-accent group-hover:decoration-[3px] group-hover:underline-offset-4">
            {post.title}
          </span>
          {showExcerpt && post.excerpt ? (
            <span className="mt-1 block text-sm leading-relaxed text-text-2">{post.excerpt}</span>
          ) : null}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text-2">
            <time className="font-mono">{formatDate(post.publishedAt)}</time>
            <span>{post.readingMinutes} min read</span>
            {post.featured && (
              <span className="tile-sm rounded-full bg-accent px-2 text-xs font-black !shadow-none">featured</span>
            )}
            {post.tags.slice(0, 2).map((tag) => (
              <span
                key={tag.slug}
                className="hidden rounded-full border-2 border-line px-2 text-xs font-black sm:inline"
              >
                {tag.name}
              </span>
            ))}
          </span>
        </span>
        {post.coverUrl ? (
          <img
            src={post.coverUrl}
            alt=""
            loading="lazy"
            className="pointer-events-none absolute top-1/2 right-6 hidden h-24 w-36 -translate-y-1/2 rotate-3 rounded-lg border-2 border-ink object-cover opacity-0 shadow-[4px_4px_0_var(--ink)] transition-all duration-200 ease-pop group-hover:rotate-[-3deg] group-hover:opacity-100 lg:block"
          />
        ) : null}
      </Link>
    </li>
  )
}

export default PostRow
