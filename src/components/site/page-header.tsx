import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

/** Page title block: optional badge, display title, one lede line, optional controls. */
export function PageHeader({
  title,
  description,
  badge,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  badge?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('seq mt-14 mb-10 md:mt-20 md:mb-14', className)}>
      {badge ? (
        <span className="mb-5 inline-flex h-[22px] items-center rounded-xs bg-brand px-2 text-[11.5px] font-semibold text-brand-foreground">
          {badge}
        </span>
      ) : null}
      <h1 className="font-display text-[clamp(2.75rem,1.6rem+4.6vw,5rem)] leading-none font-bold tracking-[-0.035em] text-balance">
        {title}
      </h1>
      {description ? (
        <p className="mt-5 max-w-[540px] text-[19px] leading-[30px] text-muted-foreground">{description}</p>
      ) : null}
      {children}
    </header>
  )
}
