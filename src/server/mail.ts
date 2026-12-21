// Server-only. The mailbox on mail.radityaharya.com: inbound through the Worker `email()` handler, outbound
// through the `EMAIL` send binding. Message bodies live in D1; raw .eml files and attachments live in R2 under mail/.
import PostalMime, { type Address, type Email } from 'postal-mime'
import { env } from './env'
import { isEmail } from './notify'
import { MAIL_IDENTITIES, MAIL_NAME, type MailAttachment, type MailFolder, type MailSendInput, type MailSettings } from '#/lib/mail'

const MAX_HTML = 900_000
const MAX_INLINE_IMAGE = 150_000
const MAX_INLINE_TOTAL = 400_000
const MAX_SEND_BYTES = 18 * 1024 * 1024
const MAX_RECIPIENTS = 20

// ───────────────────────────── helpers ─────────────────────────────

const bare = (id: string | null | undefined) => (id ?? '').trim().replace(/^<|>$/g, '').toLowerCase()

/** "Re: Fwd: Hello" -> "hello", so replies without usable headers still land in the same thread. */
export function subjectKey(subject: string) {
  let s = subject.trim().toLowerCase()
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/^(re|fwd?|aw|sv|vs|antw)\s*:\s*/, '')
    if (next === s) break
    s = next
  }
  return s.replace(/\s+/g, ' ').slice(0, 200)
}

const oneLine = (v: string, max: number) => v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)

function flat(list: Address[] | undefined): { name: string; address: string }[] {
  const out: { name: string; address: string }[] = []
  for (const a of list ?? []) {
    if (a.group) for (const m of a.group) out.push({ name: m.name, address: m.address })
    else if (a.address) out.push({ name: a.name, address: a.address })
  }
  return out.filter((a) => isEmail(a.address)).map((a) => ({ ...a, address: a.address.toLowerCase() }))
}

const toText = (html: string) =>
  html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const safeName = (name: string) => name.replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'file'

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Cloudflare's own verdict, taken from the first Authentication-Results header only (see the Email Routing docs). */
function authOf(email: Email | null): { summary: string | null; fail: boolean } {
  const h = email?.headers.find((x) => x.key === 'authentication-results')
  if (!h || !/^\s*mx\.cloudflare\.net\b/i.test(h.value)) return { summary: null, fail: false }
  const pick = (k: string) => h.value.match(new RegExp(`\\b${k}=(\\w+)`, 'i'))?.[1]?.toLowerCase()
  const parts = ['spf', 'dkim', 'dmarc'].map((k) => [k, pick(k)] as const).filter(([, v]) => v)
  return { summary: parts.map(([k, v]) => `${k}=${v}`).join(' ') || null, fail: pick('dmarc') === 'fail' }
}

// ───────────────────────────── settings ─────────────────────────────

export async function readMailSettings(): Promise<MailSettings> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'mail'").first<string>('value')
  try {
    const v = row ? (JSON.parse(row) as Partial<MailSettings>) : {}
    return { forwardTo: typeof v.forwardTo === 'string' && isEmail(v.forwardTo) ? v.forwardTo : '' }
  } catch {
    return { forwardTo: '' }
  }
}

export async function writeMailSettings(value: MailSettings) {
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('mail', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify(value))
    .run()
}

// ───────────────────────────── threads ─────────────────────────────

async function findThread(opts: { inReplyTo?: string; refs?: string; subject: string; party: string }): Promise<string | null> {
  const ids = [opts.inReplyTo, ...(opts.refs ?? '').split(/\s+/)].map(bare).filter(Boolean).slice(-10)
  if (ids.length) {
    const marks = ids.map(() => '?').join(',')
    const hit = await env.DB.prepare(`SELECT thread_id FROM mail_messages WHERE message_id IN (${marks}) LIMIT 1`).bind(...ids).first<string>('thread_id')
    if (hit) return hit
  }
  const key = subjectKey(opts.subject)
  if (!key || !opts.party) return null
  const since = Date.now() - 45 * 86_400_000
  return env.DB.prepare(
    `SELECT thread_id FROM mail_messages
     WHERE subject_key = ?1 AND created_at > ?2 AND (from_addr = ?3 OR to_addrs LIKE ?4)
     ORDER BY created_at DESC LIMIT 1`,
  )
    .bind(key, since, opts.party, `%"${opts.party}"%`)
    .first<string>('thread_id')
}

// ───────────────────────────── inbound ─────────────────────────────

interface Insert {
  id: string
  threadId: string
  folder: MailFolder
  direction: 'in' | 'out'
  messageId: string | null
  inReplyTo: string | null
  refs: string | null
  fromAddr: string
  fromName: string | null
  to: string[]
  cc: string[]
  rcpt: string | null
  subject: string
  text: string | null
  html: string | null
  attachments: MailAttachment[]
  rawKey: string | null
  read: boolean
  auth: string | null
  at: number
}

async function insert(m: Insert) {
  const snippet = oneLine((m.text ?? (m.html ? toText(m.html) : '')) || '', 180)
  await env.DB.prepare(
    `INSERT INTO mail_messages (id, thread_id, folder, direction, message_id, in_reply_to, refs, from_addr, from_name, to_addrs, cc_addrs, rcpt,
       subject, subject_key, snippet, body_text, body_html, attachments, raw_key, read, starred, auth, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`,
  )
    .bind(
      m.id,
      m.threadId,
      m.folder,
      m.direction,
      m.messageId,
      m.inReplyTo,
      m.refs,
      m.fromAddr,
      m.fromName,
      JSON.stringify(m.to),
      JSON.stringify(m.cc),
      m.rcpt,
      m.subject,
      subjectKey(m.subject),
      snippet,
      m.text,
      m.html,
      JSON.stringify(m.attachments),
      m.rawKey,
      m.read ? 1 : 0,
      m.auth,
      m.at,
    )
    .run()
}

/** Called from the Worker `email()` handler. Throws only when the message could not be kept, so the sender retries. */
export async function receiveMail(message: ForwardableEmailMessage) {
  const id = crypto.randomUUID()
  const raw = new Uint8Array(await new Response(message.raw).arrayBuffer())
  const rawKey = `mail/raw/${id}.eml`
  // The original goes to R2 first: whatever happens while parsing, nothing is lost and it can be re-read later.
  await env.MEDIA.put(rawKey, raw, { httpMetadata: { contentType: 'message/rfc822' } })

  let email: Email | null = null
  try {
    email = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' })
  } catch (err) {
    console.error('mail parse failed', err)
  }

  const sender = email?.from && !email.from.group && email.from.address ? email.from : null
  const fromAddr = (sender?.address || message.from || '').toLowerCase()
  const subject = oneLine(email?.subject ?? message.headers.get('subject') ?? '', 300)
  const to = flat(email?.to).map((a) => a.address)
  const cc = flat(email?.cc).map((a) => a.address)
  const auth = authOf(email)

  let html = email?.html ?? null
  const attachments: MailAttachment[] = []
  let inlineBytes = 0
  const files = email?.attachments ?? []
  for (let i = 0; i < files.length; i++) {
    const f = files[i]!
    const content = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content
    const bytes = content instanceof Uint8Array ? content : new Uint8Array(content)
    const filename = f.filename || `attachment-${i + 1}`
    const cid = f.contentId?.replace(/^<|>$/g, '')
    // Pictures the HTML points at by cid: are folded in as small data URIs so they show without any outside request.
    if (html && cid && f.mimeType.startsWith('image/') && bytes.length <= MAX_INLINE_IMAGE && inlineBytes + bytes.length <= MAX_INLINE_TOTAL) {
      html = html.split(`cid:${cid}`).join(`data:${f.mimeType};base64,${b64(bytes)}`)
      inlineBytes += bytes.length
      if (f.related) continue
    }
    await env.MEDIA.put(`mail/att/${id}/${i}-${safeName(filename)}`, bytes, { httpMetadata: { contentType: f.mimeType || 'application/octet-stream' } })
    attachments.push({ n: i, filename, type: f.mimeType || 'application/octet-stream', size: bytes.length })
  }
  if (html && html.length > MAX_HTML) html = html.slice(0, MAX_HTML)

  const threadId =
    (await findThread({ inReplyTo: email?.inReplyTo, refs: email?.references, subject, party: fromAddr })) ?? id

  await insert({
    id,
    threadId,
    folder: auth.fail ? 'spam' : 'inbox',
    direction: 'in',
    messageId: bare(email?.messageId ?? message.headers.get('message-id')) || null,
    inReplyTo: bare(email?.inReplyTo) || null,
    refs: email?.references?.slice(-1500) ?? null,
    fromAddr,
    fromName: sender?.name || null,
    to: to.length ? to : [message.to.toLowerCase()],
    cc,
    rcpt: message.to.toLowerCase(),
    subject,
    text: email?.text ?? null,
    html,
    attachments,
    rawKey,
    read: false,
    auth: auth.summary,
    at: Date.now(),
  })

  if (!auth.fail && message.canBeForwarded) {
    try {
      const { forwardTo } = await readMailSettings()
      if (forwardTo) await message.forward(forwardTo)
    } catch (err) {
      console.error('mail forward failed', err)
    }
  }
}

// ───────────────────────────── outbound ─────────────────────────────

const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function friendlyError(err: unknown): Error {
  const code = err instanceof Error && 'code' in err ? String((err as { code: unknown }).code) : ''
  const msg = err instanceof Error ? err.message : String(err)
  const known: Record<string, string> = {
    E_RECIPIENT_PLAN_RESTRICTED: 'Cloudflare only lets the Workers Free plan send to verified addresses. Upgrade to Workers Paid to email anyone.',
    E_RECIPIENT_SUPPRESSED: 'That address is on the suppression list after an earlier bounce or complaint.',
    E_DAILY_LIMIT_EXCEEDED: "Today's sending limit has been reached. It rises as the domain builds a record.",
    E_RATE_LIMIT_EXCEEDED: 'Sending too fast. Wait a moment and try again.',
    E_SENDER_NOT_VERIFIED: 'That From address is not allowed on the send binding.',
    E_CONTENT_TOO_LARGE: 'The message and its attachments are too large (25 MiB at most).',
  }
  return new Error(known[code] ?? msg)
}

export async function sendMail(input: MailSendInput) {
  const from = input.from.toLowerCase()
  if (!MAIL_IDENTITIES.includes(from)) throw new Error('Choose one of your own addresses to send from.')
  const to = [...new Set(input.to.map((a) => a.trim().toLowerCase()).filter(Boolean))]
  const cc = [...new Set(input.cc.map((a) => a.trim().toLowerCase()).filter(Boolean))]
  if (!to.length) throw new Error('Add at least one recipient.')
  if (to.length + cc.length > MAX_RECIPIENTS) throw new Error(`At most ${MAX_RECIPIENTS} recipients.`)
  const bad = [...to, ...cc].find((a) => !isEmail(a))
  if (bad) throw new Error(`"${bad}" is not a valid email address.`)
  const subject = oneLine(input.subject, 300)
  if (!subject) throw new Error('Add a subject.')
  if (!input.text.trim()) throw new Error('Write a message.')
  const size = input.attachments.reduce((n, a) => n + Math.ceil((a.base64.length * 3) / 4), 0)
  if (size > MAX_SEND_BYTES) throw new Error('Attachments are too large (18 MB at most in total).')

  let parent: { id: string; thread_id: string; message_id: string | null; refs: string | null } | null = null
  if (input.replyTo) {
    parent = await env.DB.prepare('SELECT id, thread_id, message_id, refs FROM mail_messages WHERE id = ?').bind(input.replyTo).first()
  }
  const refs = parent
    ? [...(parent.refs ?? '').split(/\s+/), bare(parent.message_id)].map(bare).filter(Boolean).slice(-8)
    : []
  const headers: Record<string, string> = {}
  if (parent?.message_id) {
    headers['In-Reply-To'] = `<${bare(parent.message_id)}>`
    headers.References = refs.map((r) => `<${r}>`).join(' ')
  }

  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#16140f;white-space:pre-wrap">${escapeHtml(input.text)}</div>`
  let sent: { messageId: string }
  try {
    sent = await env.EMAIL.send({
      from: { email: from, name: MAIL_NAME },
      to,
      ...(cc.length ? { cc } : {}),
      subject,
      text: input.text,
      html,
      ...(Object.keys(headers).length ? { headers } : {}),
      ...(input.attachments.length
        ? {
            attachments: input.attachments.map((a) => ({
              content: a.base64,
              filename: oneLine(a.filename, 120) || 'file',
              type: a.type || 'application/octet-stream',
              disposition: 'attachment' as const,
            })),
          }
        : {}),
    })
  } catch (err) {
    throw friendlyError(err)
  }

  const id = crypto.randomUUID()
  const stored: MailAttachment[] = []
  for (let i = 0; i < input.attachments.length; i++) {
    const a = input.attachments[i]!
    const bytes = Uint8Array.from(atob(a.base64), (c) => c.charCodeAt(0))
    const filename = oneLine(a.filename, 120) || 'file'
    await env.MEDIA.put(`mail/att/${id}/${i}-${safeName(filename)}`, bytes, { httpMetadata: { contentType: a.type || 'application/octet-stream' } })
    stored.push({ n: i, filename, type: a.type || 'application/octet-stream', size: bytes.length })
  }
  await insert({
    id,
    threadId: parent?.thread_id ?? id,
    folder: 'sent',
    direction: 'out',
    messageId: bare(sent.messageId) || null,
    inReplyTo: parent?.message_id ?? null,
    refs: refs.join(' ') || null,
    fromAddr: from,
    fromName: MAIL_NAME,
    to,
    cc,
    rcpt: null,
    subject,
    text: input.text,
    html: null,
    attachments: stored,
    rawKey: null,
    read: true,
    auth: null,
    at: Date.now(),
  })
  return { id, threadId: parent?.thread_id ?? id }
}

// ───────────────────────────── removal ─────────────────────────────

export async function purgeMessages(ids: string[]) {
  for (const id of ids) {
    const listed = await env.MEDIA.list({ prefix: `mail/att/${id}/` })
    const keys = [`mail/raw/${id}.eml`, ...listed.objects.map((o) => o.key)]
    await env.MEDIA.delete(keys)
  }
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50)
    await env.DB.prepare(`DELETE FROM mail_messages WHERE id IN (${batch.map(() => '?').join(',')})`).bind(...batch).run()
  }
}
