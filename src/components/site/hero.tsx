import type { ReactNode } from 'react'

/** The one lime panel per site. Ink disc bleeding off the corner, nothing else inside. */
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
    <section className="relative mt-6 overflow-hidden rounded-3xl bg-brand px-6 py-14 text-brand-foreground sm:mt-8 sm:px-12 sm:py-24">
      <span aria-hidden className="hero-disc -top-24 -right-24 size-80 sm:-top-32 sm:-right-28 sm:size-[28rem]" />
      <div className="relative max-w-3xl">
        {badge ? (
          <span className="inline-flex h-[22px] items-center rounded-xs bg-primary px-2 text-[11.5px] font-semibold text-primary-foreground">
            {badge}
          </span>
        ) : null}
        <h1 className="mt-5 font-display text-[clamp(2.5rem,1.2rem+5.6vw,4.5rem)] leading-none font-bold tracking-[-0.035em] text-balance">
          {title}
        </h1>
        {body ? <p className="mt-6 max-w-xl text-lg leading-7 text-[#2e3a10]">{body}</p> : null}
        {children ? <div className="mt-8 flex flex-wrap gap-2.5">{children}</div> : null}
      </div>
    </section>
  )
}
