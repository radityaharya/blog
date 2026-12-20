import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

/** Standard page title block: display title, one lede line, optional controls. */
export function PageHeader({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('mt-12 mb-10 sm:mt-16 sm:mb-14', className)}>
      <h1 className="font-display text-[clamp(2.25rem,1.4rem+3.6vw,3rem)] leading-[1.05] font-bold tracking-[-0.03em] text-balance">
        {title}
      </h1>
      {description ? (
        <p className="mt-4 max-w-[38rem] text-lg leading-7 text-muted-foreground">{description}</p>
      ) : null}
      {children}
    </header>
  )
}
