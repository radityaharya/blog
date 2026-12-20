import { cn } from '#/lib/utils'
import { Container } from './layout'

const bar = 'animate-pulse rounded-md bg-muted'

/** Quiet placeholder shown while a route's data loads. */
export function PagePending({ className }: { className?: string }) {
  return (
    <Container className={cn('mt-14 space-y-4 md:mt-20', className)}>
      <div aria-hidden className="space-y-4">
        <div className={cn(bar, 'h-14 w-2/3 max-w-xl')} />
        <div className={cn(bar, 'h-5 w-1/2 max-w-md')} />
        <div className="grid gap-5 pt-8 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={cn(bar, 'h-64 rounded-2xl')} />
          ))}
        </div>
      </div>
    </Container>
  )
}

export const BlogPending = PagePending
export const PostPending = PagePending
export const ProjectsPending = PagePending
