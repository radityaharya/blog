import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { waitUntil } from 'cloudflare:workers'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { env } from '../env'
import type { FormSubmission } from '#/lib/types'

interface SubmissionRow {
  id: string
  form: string
  page: string | null
  name: string | null
  email: string | null
  message: string | null
  read: number
  created_at: number
}

const toSubmission = (r: SubmissionRow): FormSubmission => ({
  id: r.id,
  form: r.form,
  page: r.page,
  name: r.name,
  email: r.email,
  message: r.message,
  read: !!r.read,
  createdAt: r.created_at,
})

const PER_VISITOR = 4 // per hour, per form
const PER_DAY = 200 // across the whole site, so a flood cannot fill the database
const MIN_FILL_MS = 2500 // humans take longer than this to fill in a form

async function sha(text: string) {
  const bytes = new TextEncoder().encode(`${env.SESSION_SECRET ?? env.ADMIN_PASSWORD ?? 'rh'}:${text}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Fixed-window counter in KV. Not atomic, which is fine for a soft limit. Returns false once over the limit. */
async function allow(key: string, limit: number, ttl: number) {
  const seen = Number((await env.BLOG_KV.get(key)) ?? 0)
  if (seen >= limit) return false
  await env.BLOG_KV.put(key, String(seen + 1), { expirationTtl: ttl })
  return true
}

/** Public site key, only when the secret is set too (a half-configured check would lock everyone out). */
export const getTurnstileKey = createServerFn({ method: 'GET' }).handler(async () =>
  env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY ? env.TURNSTILE_SITE_KEY : null,
)

async function humanCheck(token: string | undefined, ip: string) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) return
  const fail = new Error('Could not verify you are human. Reload the page and try again.')
  if (!token || token.length > 2048) throw fail
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, ...(ip !== 'unknown' ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(5000),
    })
    const out = (await res.json()) as { success?: boolean; action?: string }
    if (!out.success || (out.action && out.action !== 'form')) throw fail
  } catch (err) {
    // Fail closed: an unreachable check is not a pass.
    throw err === fail ? fail : new Error('Could not verify you are human right now. Try again in a moment.')
  }
}

export const submitForm = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      form: z.string().regex(/^[a-z0-9-]{1,40}$/),
      page: z.string().max(100).optional(),
      name: z.string().trim().max(100).optional(),
      email: z.string().trim().max(200).optional(),
      message: z.string().trim().max(5000).optional(),
      /** Honeypot: hidden from people, filled by bots. */
      website: z.string().max(200).optional(),
      /** Milliseconds between the form appearing and being sent. */
      took: z.number().max(86_400_000).optional(),
      /** Cloudflare Turnstile token. Required once the keys are set. */
      turnstile: z.string().max(2048).optional(),
    }),
  )
  .handler(async ({ data }) => {
    // Bots get the same answer as people, so there is nothing to probe.
    if (data.website || (data.took ?? 0) < MIN_FILL_MS) return { ok: true }
    if (!data.email && !data.message) throw new Error('Fill in the form first.')
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new Error('That email address does not look right.')

    const ip = getRequestHeaders().get('cf-connecting-ip') ?? 'unknown'
    await humanCheck(data.turnstile, ip)
    const day = new Date().toISOString().slice(0, 10)
    if (!(await allow(`v4:form:day:${day}`, PER_DAY, 90_000))) throw new Error('The form is busy right now. Try again tomorrow.')
    if (!(await allow(`v4:form:${data.form}:${await sha(ip)}`, PER_VISITOR, 3600))) {
      throw new Error('You have sent a few already. Try again in an hour.')
    }

    const row = { form: data.form, page: data.page ?? null, name: data.name || null, email: data.email || null, message: data.message || null }
    await env.DB.prepare(
      'INSERT INTO form_submissions (id, form, page, name, email, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(crypto.randomUUID(), row.form, row.page, row.name, row.email, row.message, Date.now())
      .run()
    // After the response: the visitor never waits on mail, and a mail failure never loses the reply.
    waitUntil(import('../notify').then((m) => m.notifySubmission(row)))
    return { ok: true }
  })

export async function listSubmissions(): Promise<FormSubmission[]> {
  const { results } = await env.DB.prepare('SELECT * FROM form_submissions ORDER BY created_at DESC LIMIT 500').all<SubmissionRow>()
  return results.map(toSubmission)
}

export async function markSubmission(id: string, read: boolean) {
  await env.DB.prepare('UPDATE form_submissions SET read = ? WHERE id = ?').bind(read ? 1 : 0, id).run()
  return { ok: true }
}

export async function deleteSubmission(id: string) {
  await env.DB.prepare('DELETE FROM form_submissions WHERE id = ?').bind(id).run()
  return { ok: true }
}

export const adminListSubmissions = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(listSubmissions)

export const adminMarkSubmission = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string(), read: z.boolean() }))
  .handler(({ data }) => markSubmission(data.id, data.read))

export const adminDeleteSubmission = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) => deleteSubmission(data.id))


const recipient = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v) && v.length <= 200, 'Not a valid email address.')

export const adminNotifyState = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const { readNotify } = await import('../notify')
    return readNotify()
  })

export const adminSaveNotify = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(
    z.object({
      enabled: z.boolean().describe('Email new form replies.'),
      to: z.array(recipient).max(10).describe('Recipients. Empty uses the public contact email from Settings.'),
    }),
  )
  .handler(async ({ data }) => {
    const { writeNotify } = await import('../notify')
    const value = { enabled: data.enabled, to: [...new Set(data.to)] }
    await writeNotify(value)
    return value
  })

export const adminSendTestEmail = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .handler(async () => {
    const { sendTestEmail } = await import('../notify')
    return sendTestEmail()
  })
