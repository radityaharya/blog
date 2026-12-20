import { Link } from '@tanstack/react-router'
import { Arrow, Container } from './site/layout'
import { buttonVariants } from './ui/button'

export function NotFound() {
  return (
    <Container className="py-20 text-center md:py-28">
      <div className="relative mx-auto mb-6 flex h-[180px] max-w-[560px] items-center justify-center md:h-[240px]">
        <svg aria-hidden viewBox="0 0 560 240" className="absolute inset-0 size-full">
          <g transform="rotate(-6 280 120)">
            <rect className="pill-in" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} x="50" y="20" width="460" height="200" rx="100" fill="var(--brand)" />
          </g>
        </svg>
        <span className="pop relative font-display [--d:180ms] text-[clamp(6rem,4rem+8vw,9.375rem)] leading-none font-bold tracking-[-0.04em] text-[#16140f]">
          404
        </span>
      </div>
      <h1 className="rise font-display text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)] leading-tight font-bold tracking-[-0.02em] [--d:300ms]">
        This page took a wrong turn.
      </h1>
      <p className="rise mx-auto mt-3 max-w-[420px] text-[17px] text-muted-foreground [--d:380ms]">
        It moved, never existed, or is still a draft.
      </p>
      <div className="rise mt-8 flex flex-wrap justify-center gap-2.5 [--d:460ms]">
        <Link to="/" className={buttonVariants({ variant: 'ink', size: 'lg' })}>
          Go home <Arrow />
        </Link>
        <Link to="/projects" className={buttonVariants({ variant: 'default', size: 'lg' })}>
          See my work
        </Link>
      </div>
    </Container>
  )
}
