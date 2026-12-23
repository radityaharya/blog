import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminAskQuery, qk } from '#/lib/queries'
import { ASK_CF_MODEL, type AskState } from '#/lib/types'
import { adminSaveAsk, adminSetAskEnabled } from '#/server/fns/ask'
import { FilterChips, FormField, Section, Status, ToggleRow } from './kit'
import { errorMessage } from './utils'

// Run on the Workers Free plan. Others can be typed in.
const CF_MODELS = [ASK_CF_MODEL, '@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/openai/gpt-oss-120b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-4-26b-a4b-it']

/** The model behind the Ask box, and what it may spend. */
export function AskPanel() {
  const { data, error } = useQuery(adminAskQuery())
  return (
    <Section
      id="ask"
      title="Ask"
      description="Lets visitors ask about you and your work, from ⌘K and a line on the main pages. It reads your public pages, projects and posts."
      action={data ? <Status tone={data.enabled ? 'on' : 'off'}>{data.enabled ? 'On' : 'Off'}</Status> : null}
    >
      {data ? (
        <AskForm state={data} />
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          {error ? `Could not load this. ${errorMessage(error)}` : 'Loading…'}
        </p>
      )}
    </Section>
  )
}

function AskForm({ state }: { state: AskState }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState({
    provider: state.provider,
    cfModel: state.cfModel,
    url: state.url,
    model: state.model,
    key: '',
    notes: state.notes,
    dailyLimit: String(state.dailyLimit),
  })
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: qk.admin }), queryClient.invalidateQueries({ queryKey: qk.content })])

  const save = useMutation({
    mutationFn: () => adminSaveAsk({ data: { ...form, url: form.url.trim(), dailyLimit: Number(form.dailyLimit) } }),
    onSuccess: () => {
      set({ key: '' })
      toast.success('Saved', 'The model answered a test message.')
      return refresh()
    },
  })
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => adminSetAskEnabled({ data: { enabled } }),
    onSuccess: refresh,
    onError: (e) => toast.error('Could not update', errorMessage(e)),
  })

  const openai = form.provider === 'openai'
  const limit = Number(form.dailyLimit)
  const ready = Number.isInteger(limit) && limit >= 1 && limit <= 5000 && (!openai || (URL.canParse(form.url.trim()) && !!form.model.trim()))
  return (
    <>
      <ToggleRow
        id="ask-enabled"
        title="Show it on the site"
        description={`${state.askedToday} of ${state.dailyLimit} questions used today.`}
        checked={toggle.isPending ? toggle.variables : state.enabled}
        onCheckedChange={(on) => toggle.mutate(on)}
      />
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready && !save.isPending) save.mutate()
        }}
      >
        <FormField label="AI provider">
          <FilterChips
            label="AI provider"
            value={form.provider}
            onChange={(provider) => set({ provider })}
            options={[
              { value: 'cloudflare', label: 'Cloudflare' },
              { value: 'openai', label: 'OpenAI compatible' },
            ]}
          />
        </FormField>
        {openai ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Endpoint" htmlFor="ask-url" hint="Usually ends in /v1.">
                <Input id="ask-url" type="url" inputMode="url" autoComplete="off" maxLength={300} placeholder="https://api.example.com/v1" value={form.url} onChange={(e) => set({ url: e.target.value })} />
              </FormField>
              <FormField label="Model" htmlFor="ask-model">
                <Input id="ask-model" autoComplete="off" spellCheck={false} maxLength={200} value={form.model} onChange={(e) => set({ model: e.target.value })} />
              </FormField>
            </div>
            <FormField label="API key" htmlFor="ask-key" hint="Stored encrypted and never shown again.">
              <Input
                id="ask-key"
                type="password"
                autoComplete="new-password"
                maxLength={500}
                placeholder={state.hasKey ? 'Saved. Enter a new one to replace it.' : undefined}
                value={form.key}
                onChange={(e) => set({ key: e.target.value })}
              />
            </FormField>
          </>
        ) : (
          <FormField label="Model" htmlFor="ask-cf-model" hint="Runs on Workers AI, no key needed. The free plan has a daily allowance.">
            <Input id="ask-cf-model" list="ask-cf-models" autoComplete="off" spellCheck={false} maxLength={200} placeholder={ASK_CF_MODEL} value={form.cfModel} onChange={(e) => set({ cfModel: e.target.value })} />
            <datalist id="ask-cf-models">
              {CF_MODELS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </FormField>
        )}
        <FormField label="Extra facts" htmlFor="ask-notes" optional count={[form.notes.length, 5000]} hint="Things it should know that no page says. Visitors can get it to repeat anything here.">
          <Textarea id="ask-notes" rows={4} maxLength={5000} placeholder="Open to freelance work. Prefers email over calls." value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </FormField>
        <FormField label="Questions a day" htmlFor="ask-limit" hint="Across all visitors. Each visitor also gets at most 30.">
          <Input id="ask-limit" type="number" min={1} max={5000} className="sm:max-w-40" value={form.dailyLimit} onChange={(e) => set({ dailyLimit: e.target.value })} />
        </FormField>
        {save.isError ? (
          <p role="alert" className="text-sm font-medium text-destructive-text">
            {errorMessage(save.error)}
          </p>
        ) : null}
        <Button type="submit" className="self-start" disabled={!ready || save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : null}
          Test and save
        </Button>
      </form>
    </>
  )
}
