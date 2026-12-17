import type { ReactNode } from 'react'
import { Sticker, type StickerName } from '#/components/sticker'

export function EmptyState({
  title,
  children,
  sticker = 'mascot-confused',
}: {
  title: string
  children?: ReactNode
  sticker?: StickerName
}) {
  return (
    <section className="rounded-[18px] border-[3px] border-line bg-surface px-6 py-12 text-center shadow-[5px_5px_0_var(--shadow)] sm:py-16">
      <Sticker name={sticker} size={200} className="mx-auto w-32 animate-pop-in sm:w-40" />
      <h2 className="mt-4 font-display text-2xl leading-tight font-normal sm:text-3xl">{title}</h2>
      {children ? <div className="mx-auto mt-4 max-w-md font-bold text-text-2">{children}</div> : null}
    </section>
  )
}
