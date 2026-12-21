// Server-only. Emails the owner when a form is submitted, through the Email Service `EMAIL` binding.
import { env } from './env'
import type { FormSubmission } from '#/lib/types'

const KEY = 'notify'
/** Must match `allowed_sender_addresses` on the binding in wrangler.jsonc. */
const FROM = { email: 'contact@mail.radityaharya.com', name: 'radityaharya.com' }
export const MAX_RECIPIENTS = 10

export interface NotifySettings {
  enabled: boolean
  /** Who gets the email. Empty falls back to the public contact email under Settings. */
  to: string[]
}

export const isEmail = (v: string) => v.length <= 200 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v)

export async function readNotify(): Promise<NotifySettings> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(KEY).first<string>('value')
  try {
    const v = row ? (JSON.parse(row) as Partial<NotifySettings>) : {}
    return {
      enabled: v.enabled ?? true,
      to: Array.isArray(v.to) ? v.to.filter((t): t is string => typeof t === 'string' && isEmail(t)) : [],
    }
  } catch {
    return { enabled: true, to: [] }
  }
}

export async function writeNotify(value: NotifySettings) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(KEY, JSON.stringify(value))
    .run()
}

async function recipients(settings: NotifySettings) {
  if (settings.to.length) return settings.to
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
  try {
    const email = row ? (JSON.parse(row) as { email?: string }).email : undefined
    return email && isEmail(email) ? [email] : []
  } catch {
    return []
  }
}

/** One line, no control characters: user text must never be able to add a header. */
const oneLine = (v: string, max: number) => v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

type Reply = Pick<FormSubmission, 'form' | 'page' | 'name' | 'email' | 'message'>

function compose(r: Reply, origin: string) {
  const who = r.name || r.email || 'Someone'
  const where = r.page ? `${origin}/${r.page}` : origin
  const rows: [string, string][] = [
    ['From', [r.name, r.email && `<${r.email}>`].filter(Boolean).join(' ') || 'Anonymous'],
    ['Form', `${r.form}${r.page ? ` on /${r.page}` : ''}`],
  ]
  const text = [...rows.map(([k, v]) => `${k}: ${v}`), '', r.message ?? '(no message)', '', `Inbox: ${origin}/admin/inbox`, where].join('\n')
  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;color:#16140f;max-width:560px">
<p style="margin:0 0 4px;font-size:13px;color:#6b665a">New reply · ${esc(r.form)}${r.page ? ` · /${esc(r.page)}` : ''}</p>
<p style="margin:0 0 16px;font-size:20px;font-weight:700">${esc(who)}${r.name && r.email ? ` <span style="font-weight:400;font-size:14px;color:#6b665a">&lt;${esc(r.email)}&gt;</span>` : ''}</p>
<div style="white-space:pre-wrap;border-left:3px solid #c9f25d;padding:2px 0 2px 14px;margin:0 0 20px">${esc(r.message ?? '(no message)')}</div>
<p style="margin:0;font-size:13px"><a href="${esc(origin)}/admin/inbox" style="color:#486100">Open in the inbox</a>${r.email ? ' · or just reply to this email' : ''}</p>
</div>`
  return { subject: `${oneLine(`New ${r.form} reply from ${who}`, 120)}`, text, html }
}

/** Never throws: a mail problem must not lose or reject the submission, which is already saved. */
export async function notifySubmission(r: Reply) {
  try {
    const settings = await readNotify()
    if (!settings.enabled) return
    const to = (await recipients(settings)).slice(0, MAX_RECIPIENTS)
    if (!to.length) return
    const mail = compose(r, env.SITE_URL)
    await env.EMAIL.send({
      to,
      from: FROM,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      ...(r.email && isEmail(r.email) ? { replyTo: r.email } : {}),
    })
  } catch (err) {
    console.error('form notification failed', (err as { code?: string }).code, (err as Error).message)
  }
}

/** For the admin "Send test" button: reports the real error instead of swallowing it. */
export async function sendTestEmail() {
  const settings = await readNotify()
  const to = (await recipients(settings)).slice(0, MAX_RECIPIENTS)
  if (!to.length) throw new Error('Add a recipient first.')
  const mail = compose({ form: 'test', page: null, name: 'Test message', email: null, message: 'If you can read this, form replies will reach you.' }, env.SITE_URL)
  try {
    await env.EMAIL.send({ to, from: FROM, subject: 'Test: form notifications', text: mail.text, html: mail.html })
  } catch (err) {
    const e = err as { code?: string; message?: string }
    throw new Error(`${e.code ? `${e.code}: ` : ''}${e.message ?? 'Could not send.'}`)
  }
  return { sent: to }
}
