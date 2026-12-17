import { cn } from '#/lib/utils'

/** Ink-outlined pulsing placeholder block. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md border-2 border-line bg-surface-2', className)} />
}

function HeaderSkeleton() {
  return (
    <div className="mt-8 mb-12 flex flex-col-reverse gap-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-8">
      <div className="space-y-4">
        <Skeleton className="h-14 w-[min(100%,28rem)] rounded-lg border-[3px] sm:h-20" />
        <Skeleton className="h-5 w-[min(100%,34rem)]" />
        <Skeleton className="h-5 w-[min(85%,26rem)]" />
      </div>
      <Skeleton className="h-24 w-24 self-end rounded-[18px] border-[3px] sm:h-36 sm:w-36 sm:self-start" />
    </div>
  )
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-4 px-5 py-5 sm:px-6">
      <Skeleton className="size-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <Skeleton className="h-5 w-[min(90%,26rem)]" />
        <Skeleton className="h-4 w-48" />
      </div>
    </div>
  )
}

export function BlogPending() {
  return (
    <div role="status" aria-label="Loading posts">
      <HeaderSkeleton />
      <Skeleton className="mb-6 h-14 w-full rounded-lg border-[3px]" />
      <div className="mb-10 flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-full" />
        ))}
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-20" />
        <div className="overflow-hidden rounded-[14px] border-[3px] border-line bg-surface shadow-[5px_5px_0_var(--shadow)]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={cn(i > 0 && 'border-t-2 border-line')}>
              <RowSkeleton />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function PostPending() {
  return (
    <div role="status" aria-label="Loading post" className="mt-8">
      <div className="mb-10 flex flex-col-reverse gap-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-8">
        <div className="space-y-5">
          <div className="flex gap-2">
            <Skeleton className="h-7 w-20 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <Skeleton className="h-12 w-[min(100%,32rem)] rounded-lg border-[3px] sm:h-16" />
          <Skeleton className="h-12 w-[min(85%,26rem)] rounded-lg border-[3px] sm:h-16" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-24 w-24 self-end rounded-[18px] border-[3px] sm:h-36 sm:w-36 sm:self-start" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
        <div className="space-y-4 rounded-[18px] border-[3px] border-line bg-surface p-6 shadow-[5px_5px_0_var(--shadow)] sm:p-10">
          {['92%', '100%', '84%', '96%', '72%', '88%', '64%'].map((w, i) => (
            <div
              key={i}
              className="h-4 animate-pulse rounded-md border-2 border-line bg-surface-2"
              style={{ width: w }}
            />
          ))}
          <div className="flex flex-wrap gap-2 pt-4">
            {['92%', '100%', '84%'].map((w, i) => (
              <div
                key={i}
                className="h-4 animate-pulse rounded-md border-2 border-line bg-surface-2"
                style={{ width: w }}
              />
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-64 rounded-[14px] border-[3px] lg:block" />
      </div>
    </div>
  )
}

export function ProjectsPending() {
  return (
    <div role="status" aria-label="Loading projects">
      <HeaderSkeleton />
      <div className="columns-1 gap-6 sm:columns-2 lg:columns-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="mb-6 break-inside-avoid rounded-[18px] border-[3px] border-line bg-surface-2 p-6 shadow-[5px_5px_0_var(--shadow)]">
            <Skeleton className="mb-4 h-7 w-2/3" />
            <Skeleton className="mb-2 h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function PagePending() {
  return (
    <div role="status" aria-label="Loading page">
      <HeaderSkeleton />
      <div className="space-y-4 rounded-[18px] border-[3px] border-line bg-surface p-6 shadow-[5px_5px_0_var(--shadow)] sm:p-10">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  )
}
