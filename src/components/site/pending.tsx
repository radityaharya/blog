import { cn } from '#/lib/utils'
import { Container } from './layout'
import { pageTop } from './page-header'

const bar = 'animate-pulse rounded-lg bg-muted'

function Title() {
  return (
    <div className="mb-12 md:mb-16">
      <div className={cn(bar, 'h-(--size-page) w-2/3 max-w-md')} />
      <div className={cn(bar, 'mt-6 h-6 w-full max-w-lg')} />
    </div>
  )
}

/** Title and a block of text, shown while a page loads. */
export function PagePending({ className }: { className?: string }) {
  return (
    <Container className={cn(pageTop, className)}>
      <div aria-hidden>
        <Title />
        <div className={cn(bar, 'aspect-video w-full rounded-2xl')} />
      </div>
    </Container>
  )
}

/** Same shape as the work page: one lead card, then a pair. */
export function ProjectsPending() {
  return (
    <Container className={pageTop}>
      <div aria-hidden>
        <Title />
        <div className="grid gap-5 md:grid-cols-2 md:gap-6">
          <div className={cn(bar, 'h-[25rem] rounded-2xl md:col-span-2')} />
          <div className={cn(bar, 'h-[30rem] rounded-2xl')} />
          <div className={cn(bar, 'h-[30rem] rounded-2xl')} />
        </div>
      </div>
    </Container>
  )
}

export const BlogPending = PagePending
export const PostPending = PagePending
