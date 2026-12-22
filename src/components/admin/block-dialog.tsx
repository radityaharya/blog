import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, dialogFormClass } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { Textarea } from '#/components/ui/textarea'
import { serializeBlock, type BlockDef, type BlockValues, type FieldDef } from '#/lib/blocks'
import { FormField, ToggleRow } from './kit'

const clone = (v: BlockValues): BlockValues => ({
  attrs: { ...v.attrs },
  body: v.body,
  items: v.items.map((i) => ({ attrs: { ...i.attrs }, body: i.body })),
})

function Field({ field, value, onChange }: { field: FieldDef; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  const id = useId()
  if (field.type === 'toggle') {
    return <ToggleRow id={id} title={field.label} description={field.help} checked={value === true} onCheckedChange={(v) => onChange(v)} />
  }
  const options = field.options ?? []
  return (
    <FormField label={field.label} htmlFor={field.type === 'select' ? undefined : id} hint={field.help}>
      {field.type === 'select' ? (
        <SelectRoot value={String(value ?? '')} onValueChange={(v) => onChange((v as string) ?? '')} items={Object.fromEntries(options.map((o) => [o.value, o.label]))}>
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
      ) : field.type === 'textarea' ? (
        <Textarea id={id} rows={3} value={String(value ?? '')} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          id={id}
          type={field.type === 'number' ? 'number' : 'text'}
          min={field.min}
          max={field.max}
          value={String(value ?? '')}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </FormField>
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
          <form onSubmit={submit} className={dialogFormClass}>
            <DialogBody>
              {def.fields.map((f) => (
                <Field key={f.key} field={f} value={values.attrs[f.key]} onChange={(v) => setAttr(f.key, v)} />
              ))}

              {def.body === 'markdown' ? (
                <FormField label={def.name === 'gallery' ? 'Images' : 'Content'} htmlFor="block-body" hint="Markdown works here.">
                  <Textarea
                    id="block-body"
                    rows={def.name === 'gallery' ? 6 : 5}
                    className="font-mono text-[13px]"
                    value={values.body}
                    onChange={(e) => setValues({ ...values, body: e.target.value })}
                  />
                </FormField>
              ) : null}

              {def.body === 'items' ? (
                <div className="flex flex-col gap-3">
                  {values.items.map((item, n) => (
                    <div key={n} className="rounded-xl border border-border bg-panel p-4">
                      <div className="-mt-1 -mr-2 mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">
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
                          <FormField label="Content">
                            <Textarea
                              rows={3}
                              aria-label={`${itemLabel} ${n + 1} content`}
                              className="font-mono text-[13px]"
                              value={item.body}
                              onChange={(e) => setItem(n, (i) => ({ ...i, body: e.target.value }))}
                            />
                          </FormField>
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
                <p className="text-sm text-muted-foreground">Nothing to set up. It fills in with live data on the published page.</p>
              ) : null}
            </DialogBody>
            <DialogFooter className="justify-between">
              {onDelete ? (
                <Button type="button" variant="ghost" className="text-destructive-text" onClick={onDelete}>
                  <Trash2 /> Remove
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
