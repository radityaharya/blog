import { cn } from '#/lib/utils'

const bar = 'animate-pulse rounded-md bg-muted'

/** Quiet placeholder shown while a route's data loads. */
export function PagePending({ className }: { className?: string }) {
  return (
    <div className={cn('mt-12 space-y-4 sm:mt-16', className)} aria-hidden>
      <div className={cn(bar, 'h-12 w-2/3 max-w-xl')} />
      <div className={cn(bar, 'h-5 w-1/2 max-w-md')} />
      <div className="space-y-3 pt-8">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={cn(bar, 'h-16 w-full')} />
        ))}
      </div>
    </div>
  )
}

export const BlogPending = PagePending
export const PostPending = PagePending
export const ProjectsPending = PagePending
