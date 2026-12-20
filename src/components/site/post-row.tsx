import { Link } from '@tanstack/react-router'
import type { PostSummary } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { Arrow, TagBadge, monoMeta } from './layout'

/** One writing row: date, title, first tag, arrow. Rows are separated by a top border. */
export function PostRow({ post, className }: { post: PostSummary; className?: string }) {
  const tag = post.tags[0]
  return (
    <li className={cn('border-t border-border', className)}>
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-1 py-5 no-underline transition-[padding] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:pl-3 md:grid-cols-[150px_1fr_auto_24px] md:py-[22px]"
      >
        <time className={cn(monoMeta, 'col-span-2 md:col-span-1')}>{formatDate(post.publishedAt)}</time>
        <span className="font-display text-[clamp(1.125rem,1rem+0.5vw,1.375rem)] leading-tight font-bold tracking-[-0.01em] text-balance">
          {post.title}
        </span>
        {tag ? <TagBadge name={tag.name} /> : <span />}
        <Arrow className="hidden text-muted-foreground transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5 md:block" />
      </Link>
    </li>
  )
}

export default PostRow
