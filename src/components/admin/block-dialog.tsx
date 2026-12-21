import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { serializeBlock, type BlockDef, type BlockValues, type FieldDef } from '#/lib/blocks'

const clone = (v: BlockValues): BlockValues => ({
  attrs: { ...v.attrs },
  body: v.body,
  items: v.items.map((i) => ({ attrs: { ...i.attrs }, body: i.body })),
})

function Field({ field, value, onChange }: { field: FieldDef; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  const id = useId()
  const label = (
    <label htmlFor={id} className="text-xs font-semibold text-text-2">
      {field.label}
    </label>
  )
  const help = field.help ? <p className="text-xs text-text-3">{field.help}</p> : null

  if (field.type === 'toggle') {
    return (
      <div className="flex items-center justify-between gap-3">
        {label}
        <Switch id={id} checked={value === true} onCheckedChange={(v) => onChange(v)} />
      </div>
    )
  }
  if (field.type === 'select') {
    const options = field.options ?? []
    const current = String(value ?? '')
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-text-2">{field.label}</span>
        <SelectRoot value={current} onValueChange={(v) => onChange((v as string) ?? '')} items={Object.fromEntries(options.map((o) => [o.value, o.label]))}>
          <SelectTrigger aria-label={field.label}>
            <SelectValue>{(v) => options.find((o) => o.value === v)?.label ?? ''}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </SelectRoot>
        {help}
      </div>
    )
  }
  if (field.type === 'textarea') {
    return (
      <div className="flex flex-col gap-1.5">
        {label}
        <Textarea id={id} rows={3} value={String(value ?? '')} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
        {help}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1.5">
      {label}
      <Input
        id={id}
        type={field.type === 'number' ? 'number' : 'text'}
        min={field.min}
        max={field.max}
        value={String(value ?? '')}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {help}
    </div>
  )
}

export interface BlockDialogProps {
  def: BlockDef | null
  /** Starting values: the sample when inserting, the parsed block when editing. */
  initial: BlockValues | null
  mode: 'insert' | 'edit'
  onOpenChange: (open: boolean) => void
  onSubmit: (source: string) => void
  onDelete?: () => void
}

export function BlockDialog({ def, initial, mode, onOpenChange, onSubmit, onDelete }: BlockDialogProps) {
  const [values, setValues] = useState<BlockValues | null>(null)

  useEffect(() => {
    setValues(def && initial ? clone(initial) : null)
  }, [def, initial])

  const open = !!def && !!values
  const setAttr = (key: string, v: string | boolean) => setValues((s) => (s ? { ...s, attrs: { ...s.attrs, [key]: v } } : s))
  const setItem = (index: number, patch: (i: BlockValues['items'][number]) => BlockValues['items'][number]) =>
    setValues((s) => (s ? { ...s, items: s.items.map((it, n) => (n === index ? patch(it) : it)) } : s))
  const moveItem = (index: number, by: number) =>
    setValues((s) => {
      if (!s) return s
      const items = [...s.items]
      const to = index + by
      if (to < 0 || to >= items.length) return s
      ;[items[index], items[to]] = [items[to]!, items[index]!]
      return { ...s, items }
    })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (def && values) onSubmit(serializeBlock(def, values))
  }

  const itemLabel = def?.itemLabel ?? 'Item'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {def && values ? (
        <DialogContent size="lg" title={`${mode === 'edit' ? 'Edit' : 'Insert'} ${def.label.toLowerCase()}`} description={def.description}>
          <form onSubmit={submit}>
            <div className="flex max-h-[65dvh] flex-col gap-4 overflow-y-auto p-4 sm:p-5">
              {def.fields.map((f) => (
                <Field key={f.key} field={f} value={values.attrs[f.key]} onChange={(v) => setAttr(f.key, v)} />
              ))}

              {def.body === 'markdown' ? (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-text-2" htmlFor="block-body">
                    {def.name === 'gallery' ? 'Images' : 'Content'}
                  </label>
                  <Textarea
                    id="block-body"
                    rows={def.name === 'gallery' ? 6 : 5}
                    className="font-mono text-[13px]"
                    value={values.body}
                    onChange={(e) => setValues({ ...values, body: e.target.value })}
                  />
                  <p className="text-xs text-text-3">Markdown works here.</p>
                </div>
              ) : null}

              {def.body === 'items' ? (
                <div className="flex flex-col gap-3">
                  {values.items.map((item, n) => (
                    <div key={n} className="rounded-lg border border-border bg-panel p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="font-mono text-xs font-semibold text-text-2">
                          {itemLabel} {n + 1}
                        </p>
                        <div className="flex items-center gap-0.5">
                          <Button type="button" size="icon" variant="ghost" aria-label={`Move ${itemLabel.toLowerCase()} up`} disabled={n === 0} onClick={() => moveItem(n, -1)}>
                            <ArrowUp />
                          </Button>
                          <Button type="button" size="icon" variant="ghost" aria-label={`Move ${itemLabel.toLowerCase()} down`} disabled={n === values.items.length - 1} onClick={() => moveItem(n, 1)}>
                            <ArrowDown />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove ${itemLabel.toLowerCase()}`}
                            onClick={() => setValues({ ...values, items: values.items.filter((_, i) => i !== n) })}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-3">
                        {(def.itemFields ?? []).map((f) => (
                          <Field key={f.key} field={f} value={item.attrs[f.key]} onChange={(v) => setItem(n, (i) => ({ ...i, attrs: { ...i.attrs, [f.key]: v } }))} />
                        ))}
                        {def.itemBody ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-text-2">Content</span>
                            <Textarea
                              rows={3}
                              aria-label={`${itemLabel} ${n + 1} content`}
                              className="font-mono text-[13px]"
                              value={item.body}
                              onChange={(e) => setItem(n, (i) => ({ ...i, body: e.target.value }))}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="default"
                    className="self-start"
                    disabled={values.items.length >= 12}
                    onClick={() =>
                      setValues({
                        ...values,
                        items: [
                          ...values.items,
                          {
                            attrs: Object.fromEntries((def.itemFields ?? []).map((f) => [f.key, f.default ?? ''])),
                            body: '',
                          },
                        ],
                      })
                    }
                  >
                    <Plus /> Add {itemLabel.toLowerCase()}
                  </Button>
                </div>
              ) : null}

              {def.body === 'none' && !def.fields.length ? (
                <p className="text-sm text-text-2">Nothing to set up. It fills in with live data on the published page.</p>
              ) : null}
            </div>
            <DialogFooter className="justify-between">
              {onDelete ? (
                <Button type="button" variant="ghost" onClick={onDelete}>
                  <Trash2 /> Remove block
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="default" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {mode === 'edit' ? 'Save block' : 'Insert block'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
