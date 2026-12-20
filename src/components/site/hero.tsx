import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

/** Dot pattern bleeding in from the right: the hero's one decoration. */
function Dots() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 360 360"
      className="dots pointer-events-none absolute top-14 right-14 hidden size-[360px] lg:block"
    >
      <g fill="#16140F" opacity=".9">
        <circle cx="60" cy="60" r="36" />
        <circle cx="180" cy="60" r="36" />
        <circle cx="300" cy="60" r="36" />
        <circle cx="60" cy="180" r="36" />
        <rect x="144" y="144" width="192" height="72" rx="36" />
        <circle cx="60" cy="300" r="36" />
        <circle cx="180" cy="300" r="36" />
      </g>
      <circle className="dot-ring" cx="300" cy="300" r="36" fill="none" stroke="#16140F" strokeWidth="3" />
    </svg>
  )
}

/** The one lime panel on the site. Ink badge, display headline, one line of body, two buttons. */
export function Hero({
  badge,
  title,
  body,
  children,
}: {
  badge?: string
  title: string
  body?: string
  children?: ReactNode
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand px-6 pt-14 pb-12 text-brand-foreground md:px-16 md:pt-[72px] md:pb-16">
      <Dots />
      <div className="hero-seq relative">
        {badge ? (
          <span className="inline-flex h-[22px] items-center rounded-xs bg-[#16140F] px-2 text-[11.5px] font-semibold text-[#F5F3EE]">
            {badge}
          </span>
        ) : null}
        <h1
          className={cn(
            'mt-6 mb-5 font-display leading-[0.95] font-bold tracking-[-0.035em] text-balance',
            // The design's two-line headline runs at 96px; longer copy steps down to stay at three lines.
            title.length > 36
              ? 'max-w-[760px] text-[clamp(2.5rem,1.2rem+5vw,4.5rem)]'
              : 'max-w-[680px] text-[clamp(2.75rem,1.2rem+6.4vw,6rem)]',
          )}
        >
          {title}
        </h1>
        {body ? <p className="max-w-[540px] text-[19px] leading-[30px] text-[#2e3a10]">{body}</p> : null}
        {children ? <div className="mt-8 flex flex-wrap gap-2.5">{children}</div> : null}
      </div>
    </section>
  )
}
