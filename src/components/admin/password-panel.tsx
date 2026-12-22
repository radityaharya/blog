import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { adminChangePassword } from '#/server/auth'
import { FormField, Section } from './kit'
import { errorMessage } from './utils'

const MIN = 10
const EMPTY = { current: '', next: '', confirm: '' }

/** Change the password that signs in to the admin. */
export function PasswordPanel() {
  const toast = useToast()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<typeof EMPTY>>({})

  const change = useMutation({
    mutationFn: () => adminChangePassword({ data: { current: form.current, next: form.next } }),
    onSuccess: ({ ok }) => {
      if (!ok) return setErrors({ current: 'That is not your current password.' })
      setForm(EMPTY)
      toast.success('Password changed', 'Your other devices were signed out.')
    },
    onError: (e) => toast.error('Password not changed', errorMessage(e)),
  })

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (change.isPending) return
    const found: Partial<typeof EMPTY> = {}
    if (form.next.length < MIN) found.next = `Use at least ${MIN} characters.`
    else if (form.next === form.current) found.next = 'Pick a password you are not using now.'
    if (form.confirm !== form.next) found.confirm = 'The two passwords do not match.'
    setErrors(found)
    if (!Object.keys(found).length) change.mutate()
  }

  const field = (key: keyof typeof EMPTY, label: string, autoComplete: string, hint?: string) => (
    <FormField label={label} htmlFor={`password-${key}`} hint={hint} error={errors[key]}>
      <Input
        id={`password-${key}`}
        type="password"
        autoComplete={autoComplete}
        maxLength={500}
        value={form[key]}
        onChange={(e) => {
          setForm((f) => ({ ...f, [key]: e.target.value }))
          setErrors((all) => ({ ...all, [key]: undefined }))
        }}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `password-${key}-error` : undefined}
        disabled={change.isPending}
      />
    </FormField>
  )

  return (
    <Section id="password" title="Password" description="Changing it signs out your other devices. Passkeys keep working.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {/* Tells password managers which login to update. */}
        <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
        {field('current', 'Current password', 'current-password')}
        <div className="grid gap-4 sm:grid-cols-2">
          {field('next', 'New password', 'new-password', `At least ${MIN} characters.`)}
          {field('confirm', 'Repeat new password', 'new-password')}
        </div>
        <Button type="submit" className="self-start" disabled={change.isPending || !form.current || !form.next || !form.confirm}>
          {change.isPending ? <Loader2 className="animate-spin" /> : null}
          Change password
        </Button>
      </form>
    </Section>
  )
}
