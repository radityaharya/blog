import { useBlocker } from '@tanstack/react-router'
import { Check, CircleAlert, Loader2, Search, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { cn, timeAgo } from '#/lib/utils'
import { ConfirmDialog } from './confirm-dialog'

/*
 * The admin page template. Every route is an <AdminPage> with one <PageHeader>, then <Section> cards.
 * The frame is the same width everywhere so titles never move between pages; narrow content sits inside it.
 */

export function AdminPage({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn('mx-auto w-full px-4 pt-6 pb-10 sm:px-6 sm:pt-8', wide ? 'max-w-[1400px]' : 'max-w-[calc(64rem+3rem)]', className)}>
      {children}
    </div>
  )
}

/** Page title, its main action beside it, and one line about the page. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:gap-x-6">
      <h1 className="type-title">{title}</h1>
      {actions ? <div className="flex flex-wrap items-center justify-end gap-2 sm:row-span-2 sm:self-end">{actions}</div> : null}
      {description ? <p className="col-span-full mt-1.5 max-w-2xl text-sm text-muted-foreground sm:col-span-1 sm:col-start-1">{description}</p> : null}
    </header>
  )
}

/** The one card. `flush` drops the padding for lists that draw their own rows. */
export function Section({
  title,
  description,
  action,
  children,
  flush,
  id,
  className,
  as: Tag = 'section',
}: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  children?: ReactNode
  flush?: boolean
  id?: string
  className?: string
  as?: 'section' | 'div' | 'aside'
}) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <Tag id={id} aria-labelledby={title ? titleId : undefined} className={cn('surface min-w-0 scroll-mt-24 overflow-hidden', className)}>
      {title ? (
        <div className={cn('flex items-start justify-between gap-4 px-4 pt-4 sm:px-5', flush && 'pb-3')}>
          <div className="min-w-0">
            <h2 id={titleId} className="type-sub text-[1.0625rem]">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{description}</p> : null}
          </div>
          {action ? <div className="-my-1 flex min-h-8 shrink-0 items-center gap-2">{action}</div> : null}
        </div>
      ) : null}
      {flush ? children : <div className="flex flex-col gap-4 p-4 sm:p-5">{children}</div>}
    </Tag>
  )
}

export const labelClass = 'text-[13px] font-medium text-foreground'
export const hintClass = 'text-xs leading-relaxed text-muted-foreground'

/** Label, control, then help or an error under it. `count` shows the length against the limit once it gets close. */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  count,
  optional,
  children,
  className,
}: {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  error?: string
  count?: [number, number]
  optional?: boolean
  children: ReactNode
  className?: string
}) {
  const Label = htmlFor ? 'label' : 'span'
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={htmlFor} className={labelClass}>
          {label}
          {optional ? <span className="ml-1.5 font-normal text-muted-foreground">optional</span> : null}
        </Label>
        {count && count[0] > count[1] * 0.7 ? (
          <span className={cn('font-mono text-xs', count[0] > count[1] ? 'text-destructive-text' : 'text-muted-foreground')}>
            {count[0]}/{count[1]}
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs font-medium text-destructive-text">
          {error}
        </p>
      ) : hint ? (
        <p className={hintClass}>{hint}</p>
      ) : null}
    </div>
  )
}

/** An on/off setting: what it does on the left, the switch on the right. The whole text is the switch's label. */
export function ToggleRow({
  id,
  title,
  description,
  className,
  ...props
}: { id: string; title: ReactNode; description?: ReactNode; className?: string } & Omit<ComponentProps<typeof Switch>, 'id' | 'title' | 'className'>) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-medium">
          {title}
        </label>
        {description ? (
          <p id={`${id}-about`} className={cn(hintClass, 'mt-0.5')}>
            {description}
          </p>
        ) : null}
      </div>
      <Switch id={id} aria-describedby={description ? `${id}-about` : undefined} className="mt-0.5" {...props} />
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action, className }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      {Icon ? <Icon className="mb-3 size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden /> : null}
      <p className="type-sub text-base">{title}</p>
      {children ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/** One choice out of a few. Scrolls sideways on narrow phones instead of wrapping. */
export function FilterChips<T extends string | number>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; count?: number }[]
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('-mx-4 flex min-w-0 gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-1 sm:-ml-1 [&::-webkit-scrollbar]:hidden', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={chipClass(value === o.value)}
        >
          {o.label}
          {o.count !== undefined ? <span className={cn('font-mono text-xs', value === o.value ? 'opacity-75' : 'text-muted-foreground')}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export const chipClass = (active: boolean) =>
  cn(
    'pressable inline-flex h-8 touch:h-11 touch:px-4 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium',
    active ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )

export function SearchField({ value, onChange, label, placeholder, className }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; className?: string }) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? 'Search'} aria-label={label} className="h-9 pr-9 pl-9" />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-1 grid size-7 touch:right-0 touch:size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

/** A dot and a word. Quiet enough to repeat on every row; only something to act on gets a filled badge. */
export function Status({ tone, children, className }: { tone: 'on' | 'wait' | 'off'; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap', tone === 'on' ? 'text-foreground' : 'text-muted-foreground', className)}>
      <span
        aria-hidden
        className={cn('size-2 shrink-0 rounded-full', tone === 'on' && 'bg-success', tone === 'wait' && 'bg-warning', tone === 'off' && 'shadow-[inset_0_0_0_1.5px_var(--input)]')}
      />
      {children}
    </span>
  )
}

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

export function SaveStatus({ state, saved = 'Saved', className }: { state: SaveState; saved?: ReactNode; className?: string }) {
  const Icon = state === 'saving' ? Loader2 : state === 'saved' ? Check : CircleAlert
  return (
    <span
      role="status"
      className={cn(
        'inline-flex min-w-0 items-center gap-1.5 text-[13px]',
        state === 'error' ? 'text-destructive-text' : state === 'dirty' ? 'font-medium text-foreground' : 'text-muted-foreground',
        className,
      )}
    >
      <Icon className={cn('size-3.5 shrink-0', state === 'saving' && 'animate-spin')} aria-hidden />
      <span className="truncate">{state === 'saving' ? 'Saving…' : state === 'error' ? 'Save failed' : state === 'dirty' ? 'Unsaved changes' : saved}</span>
    </span>
  )
}

/** Sits at the bottom edge while the form scrolls behind it, and comes to rest under the last section. */
export function SaveBar({ state, saved, children }: { state: SaveState; saved?: ReactNode; children: ReactNode }) {
  return (
    <div data-save-bar className="sticky bottom-0 z-20 -mx-4 mt-6 -mb-10 flex items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
      <SaveStatus state={state} saved={saved} />
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

/** Asks before leaving a form with unsaved changes. */
export function LeaveGuard({ when }: { when: () => boolean }) {
  const blocker = useBlocker({ shouldBlockFn: when, enableBeforeUnload: when, withResolver: true })
  return (
    <ConfirmDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
      title="Leave without saving?"
      description="Your latest changes are not saved yet. Keep editing, or leave and lose them."
      confirmLabel="Leave page"
      cancelLabel="Keep editing"
      danger
      onConfirm={() => blocker.proceed?.()}
    />
  )
}

/** Jump list beside a long form, wide screens only. Marks the section you are reading. */
export function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState<string | undefined>(items[0]?.id)
  const ids = items.map((i) => i.id).join()
  useEffect(() => {
    const list = ids.split(',')
    const pick = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = list.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 140)
      setActive(end ? list.at(-1) : (passed.at(-1) ?? list[0]))
    }
    pick()
    window.addEventListener('scroll', pick, { passive: true })
    return () => window.removeEventListener('scroll', pick)
  }, [ids])
  return (
    <nav aria-label="On this page" className="sticky top-20 hidden w-44 shrink-0 self-start lg:block">
      <ul className="border-l border-border">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault()
                document.getElementById(i.id)?.scrollIntoView({ behavior: 'smooth' })
              }}
              className={cn(
                '-ml-px block border-l-2 py-1.5 pl-4 text-[13px] no-underline transition-colors',
                active === i.id ? 'border-foreground font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

const noop = () => () => {}
/** False on the server and during hydration, true right after. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false)

/** A date in the reader's own time zone. The server does not know it, so the first paint uses UTC and then settles. */
export function LocalTime({ ms, format, className }: { ms: number; format: Intl.DateTimeFormatOptions; className?: string }) {
  const hydrated = useHydrated()
  return (
    <time dateTime={new Date(ms).toISOString()} className={className}>
      {hydrated ? new Date(ms).toLocaleString(undefined, format) : new Date(ms).toLocaleString('en-US', { ...format, timeZone: 'UTC' })}
    </time>
  )
}

/** "3 hours ago", with the exact time on hover. Server and browser can be a minute apart, which is fine. */
export function Ago({ ms, className }: { ms: number; className?: string }) {
  const hydrated = useHydrated()
  return (
    <time
      dateTime={new Date(ms).toISOString()}
      title={hydrated ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : undefined}
      suppressHydrationWarning
      className={cn('whitespace-nowrap', className)}
    >
      {timeAgo(ms)}
    </time>
  )
}

export const dangerItemClass = 'text-destructive-text data-[highlighted]:bg-destructive-soft data-[highlighted]:text-destructive-text'
/** The title link of a list row. Its hit area covers the whole text block, which needs `relative`. */
export const rowTitleClass = 'block after:absolute after:inset-0 text-sm font-medium text-foreground no-underline underline-offset-4 hover:underline'
