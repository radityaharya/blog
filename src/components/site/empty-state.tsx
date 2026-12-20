import type { ReactNode } from 'react'

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card px-6 py-12 text-center sm:py-16">
      <h2 className="font-display text-2xl leading-tight font-bold tracking-[-0.01em]">{title}</h2>
      {children ? <div className="mx-auto mt-3 max-w-md text-muted-foreground">{children}</div> : null}
    </section>
  )
}
