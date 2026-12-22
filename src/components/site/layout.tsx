import type { ComponentProps, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'

/** Page gutters: 20 / 32 / 48px, content stops at 1280. */
export function Container({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mx-auto w-full max-w-[1280px] px-5 md:px-8 lg:px-12', className)} {...props} />
}

/** Vertical rhythm between page sections (80px on a phone, up to 144px on a desktop). */
export const sectionGap = 'mt-(--rhythm-section)'

/** Every section opens on the same ruled line, with an optional action on the heading's baseline. */
export function SectionHead({ title, id, children }: { title: string; id?: string; children?: ReactNode }) {
  return (
    <div className="reveal section-rule mb-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-border pt-6 md:mb-10 md:pt-8">
      <h2 id={id} className="type-section min-w-0">
        {title}
      </h2>
      {children}
    </div>
  )
}

/** Heading in a narrow left column that stays put while its content scrolls past. One column below 1024px. */
export function SplitSection({ title, id, className, children }: { title: string | null; id?: string; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={title ? id : undefined} className={cn('grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-6 lg:grid-cols-12', className)}>
      <div className="lg:col-span-4">
        {title ? (
          <h2 id={id} className="reveal type-title lg:sticky lg:top-28 lg:max-w-[16ch]">
            {title}
          </h2>
        ) : null}
      </div>
      <div className="min-w-0 lg:col-span-8">{children}</div>
    </section>
  )
}

/** Heading for a block inside a section. */
export function SubHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h3 className="type-sub">{title}</h3>
      {children}
    </div>
  )
}

export function Arrow({ className }: { className?: string }) {
  return (
    <ArrowRight
      className={cn('size-4 transition-transform duration-(--duration-base) ease-(--ease-out) group-hover/btn:translate-x-0.5', className)}
      aria-hidden
    />
  )
}

/** Mono caption used for dates and facts. */
export const monoMeta = 'type-meta'

/** Small filled label above a page title. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 w-fit items-center rounded-xs bg-brand px-2 text-xs font-semibold text-brand-foreground', className)}>
      {children}
    </span>
  )
}

/** Closing invitation, shared by every page that leads to a conversation. */
export function ContactBand() {
  return (
    <section className={sectionGap} aria-labelledby="contact-band">
      <div className="reveal flex flex-col gap-10 rounded-3xl bg-[#16140F] px-6 py-12 text-[#F5F3EE] md:flex-row md:items-end md:justify-between md:px-14 md:py-16 dark:bg-[#1C1A16]">
        <div className="min-w-0">
          <h2 id="contact-band" className="type-section">
            Got a messy problem?
          </h2>
          <p className="type-lead mt-4 text-[#B9B4A7]">Tell me what&rsquo;s breaking. I&rsquo;ll get back to you soon.</p>
        </div>
        <Link to="/contact" className={buttonVariants({ variant: 'primary', size: 'xl', className: 'w-full sm:w-fit' })}>
          Get in touch
          <Arrow />
        </Link>
      </div>
    </section>
  )
}

/** Cycles the secondary fills (peach, aqua, lilac) so tags stay stable per name. */
const TAG_TONES = ['bg-peach text-[#16140f]', 'bg-aqua text-[#16140f]', 'bg-lilac text-[#16140f]', 'bg-muted text-muted-foreground']
export function tagTone(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TAG_TONES[h % TAG_TONES.length]!
}

export function TagBadge({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-xs px-2 text-xs font-semibold whitespace-nowrap', tagTone(name), className)}>
      {name}
    </span>
  )
}

export function Chip({ className, active, ...props }: ComponentProps<'button'> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'pressable inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm active:scale-[0.97] md:h-9 md:px-3.5 md:text-[13px]',
        active ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-input font-medium hover:bg-muted',
        className,
      )}
      {...props}
    />
  )
}

export function StaticChip({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('inline-flex h-9 items-center rounded-full border border-input px-3.5 text-sm font-medium', className)} {...props} />
}

export function Monogram({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/brand/mark-lime.svg"
      alt=""
      width={size}
      height={size}
      className={cn('shrink-0 rounded-[7px]', className)}
      style={{ width: size, height: size }}
    />
  )
}
