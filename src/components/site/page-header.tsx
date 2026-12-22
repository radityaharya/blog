import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'
import { Eyebrow } from './layout'

/** Space between the site header and a page's first line. Shared by every page without the lime hero. */
export const pageTop = 'pt-12 md:pt-20'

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
    <header className={cn('seq mb-12 md:mb-16', pageTop, className)}>
      {badge ? <Eyebrow className="mb-6">{badge}</Eyebrow> : null}
      <h1 className="type-page">{title}</h1>
      {description ? <p className="type-lead mt-5 max-w-[36rem] text-muted-foreground">{description}</p> : null}
      {children}
    </header>
  )
}
