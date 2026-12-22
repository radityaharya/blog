import { useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { tagsQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'

/**
 * Chip input for post tags: type + Enter/comma to add, Backspace removes the
 * last chip, suggestions come from tags already used on the site.
 */
export function TagInput({
  value,
  onChange,
  max = 30,
}: {
  value: string[]
  onChange: (tags: string[]) => void
  max?: number
}) {
  const { data: knownTags = [] } = useQuery(tagsQuery())
  const [input, setInput] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const selectedLower = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value])

  const suggestions = useMemo(() => {
    const q = input.trim().toLowerCase()
    return knownTags
      .filter((t) => !selectedLower.has(t.name.toLowerCase()))
      .filter((t) => (q ? t.name.toLowerCase().includes(q) : true))
      .slice(0, 7)
  }, [knownTags, selectedLower, input])

  function addTag(raw: string) {
    const names = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return
    const next = [...value]
    for (const name of names) {
      if (next.length >= max) break
      if (!next.some((v) => v.toLowerCase() === name.toLowerCase())) next.push(name)
    }
    onChange(next)
    setInput('')
    setActiveIndex(-1)
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
        addTag(suggestions[activeIndex].name)
      } else if (input.trim()) {
        addTag(input)
      }
      return
    }
    if (e.key === 'Backspace' && !input && value.length) {
      e.preventDefault()
      removeAt(value.length - 1)
      return
    }
    if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => (i + 1) % suggestions.length)
      return
    }
    if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  const canAdd = input.trim().length > 0 && value.length < max

  return (
    <div className="relative">
      <div
        className="flex min-h-10 flex-wrap items-center gap-1.5 cursor-text rounded-lg border border-input bg-card p-1.5 focus-within:border-ring focus-within:shadow-[0_0_0_3px_rgba(201,242,93,0.55)]"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag, i) => (
          <span
            key={`${tag}-${i}`}
            className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pr-0.5 pl-2.5 text-[13px]"
          >
            {tag}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={(e) => {
                e.stopPropagation()
                removeAt(i)
              }}
              className="grid size-6 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground touch:size-9"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={handleKeyDown}
          placeholder={value.length ? 'Add another' : 'Add tags'}
          aria-label="Add a tag"
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground touch:h-9 touch:text-base"
        />
      </div>

      {open && (suggestions.length > 0 || canAdd) ? (
        <div
          role="listbox"
          aria-label="Tag suggestions"
          className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-float)]"
        >
          {canAdd && activeIndex < 0 ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addTag(input)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-muted touch:min-h-11"
            >
              <Plus className="size-3.5 shrink-0" />
              Add “{input.trim()}”
            </button>
          ) : null}
          {suggestions.map((t, i) => (
            <button
              key={t.slug}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addTag(t.name)}
              className={cn( 'flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-muted touch:min-h-11',
                i === activeIndex && 'bg-muted',
              )}
            >
              <span className="truncate">{t.name}</span>
              {t.count != null ? (
                <span className="font-mono text-xs text-muted-foreground">{t.count}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default TagInput
