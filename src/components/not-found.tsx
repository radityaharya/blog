import { Link } from '@tanstack/react-router'
import { Arrow, Container } from './site/layout'
import { buttonVariants } from './ui/button'

/** 404 with the site's dot rolled in as the zero. */
export function NotFound() {
  return (
    <Container className="flex min-h-[calc(100svh-16rem)] flex-col justify-center py-16 md:py-24">
      <p aria-hidden className="flex items-center gap-[0.07em] font-display text-[clamp(8.5rem,34vw,24rem)] leading-[0.8] font-bold select-none">
        <span className="rise">4</span>
        <span className="pop mt-[0.03em] block h-[0.66em] w-[0.5em] rounded-full bg-brand [--d:120ms] [rotate:-6deg]" />
        <span className="rise [--d:60ms]">4</span>
      </p>
      <div className="mt-14 flex flex-col gap-8 md:mt-20 md:flex-row md:items-end md:justify-between">
        <div className="seq min-w-0">
          <h1 className="type-section">This page took a wrong turn.</h1>
          <p className="type-lead mt-3 text-muted-foreground">It moved, never existed, or is still a draft.</p>
        </div>
        <div className="rise flex flex-col gap-2.5 [--d:180ms] sm:flex-row">
          <Link to="/" className={buttonVariants({ variant: 'ink', size: 'xl' })}>
            Go home <Arrow />
          </Link>
          <Link to="/projects" className={buttonVariants({ variant: 'default', size: 'xl' })}>
            See my work
          </Link>
        </div>
      </div>
    </Container>
  )
}
