import { Combobox as Base } from '@base-ui/react/combobox'
import { Check, ChevronsUpDown, Loader2, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn } from '#/lib/utils'

/** A select with a search box. Anything typed that is not in the list can be used as is. */
export function Combobox({
  id,
  value,
  onValueChange,
  options,
  loading = false,
  message,
  placeholder = 'Choose one',
  searchPlaceholder = 'Search or type a name',
  renderNote,
  className,
}: {
  id?: string
  value: string
  onValueChange: (value: string) => void
  options: string[]
  loading?: boolean
  /** Shown under the search box, such as why the list could not load. */
  message?: ReactNode
  placeholder?: string
  searchPlaceholder?: string
  renderNote?: (option: string) => ReactNode
  className?: string
}) {
  const [query, setQuery] = useState('')
  const typed = query.trim()
  const items = useMemo(() => {
    const known = value && !options.includes(value) ? [value, ...options] : options
    return typed && !known.includes(typed) ? [...known, typed] : known
  }, [options, value, typed])

  return (
    <Base.Root<string>
      items={items}
      value={value || null}
      onValueChange={(next) => next && onValueChange(next)}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={() => setQuery('')}
      autoHighlight
    >
      <Base.Trigger
        id={id}
        className={cn(
          'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm text-foreground hover:bg-panel focus-visible:border-ring data-[popup-open]:border-ring touch:h-11 touch:text-base',
          className,
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !value && 'text-muted-foreground')}>{value || placeholder}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={6} className="z-[95] outline-hidden">
          <Base.Popup className="flex max-h-[min(20rem,var(--available-height))] w-[var(--anchor-width)] max-w-[var(--available-width)] origin-[var(--transform-origin)] flex-col overflow-hidden rounded-xl border border-border bg-card text-[13px] text-foreground shadow-[var(--shadow-float)] transition-[opacity,scale] duration-[180ms] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <div className="flex h-11 shrink-0 items-center gap-2.5 border-b border-border px-3.5">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <Base.Input
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                spellCheck={false}
                maxLength={200}
                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground touch:text-base"
              />
              {loading ? <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden /> : null}
            </div>
            {message ? <p className="border-b border-border px-3.5 py-2.5 text-muted-foreground">{message}</p> : null}
            <Base.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-py-1.5 p-1.5 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] data-[empty]:p-0">
              {(item: string) => (
                <Base.Item
                  key={item}
                  value={item}
                  className="grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-2 rounded-[10px] px-2 py-2 outline-hidden select-none data-[highlighted]:bg-muted touch:min-h-11 touch:text-sm"
                >
                  <Base.ItemIndicator className="col-start-1 flex">
                    <Check className="size-4" />
                  </Base.ItemIndicator>
                  <span className="col-start-2 truncate">{item === typed && !options.includes(item) && item !== value ? `Use “${item}”` : item}</span>
                  <span className="col-start-3 text-xs text-muted-foreground">{renderNote?.(item)}</span>
                </Base.Item>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
