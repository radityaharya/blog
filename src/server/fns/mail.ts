import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { env } from '../env'
import { MAIL_FOLDERS, type MailAction, type MailOnly, type MailSort, type MailAttachment, type MailCounts, type MailFolder, type MailMessage, type MailThreadRow } from '#/lib/mail'

interface Row {
  id: string
  thread_id: string
  folder: MailFolder
  direction: 'in' | 'out'
  from_addr: string
  from_name: string | null
  to_addrs: string
  cc_addrs: string
  rcpt: string | null
  subject: string
  snippet: string
  body_text: string | null
  body_html: string | null
  attachments: string
  read: number
  starred: number
  auth: string | null
  created_at: number
}

const list = (v: string): string[] => {
  try {
    const a = JSON.parse(v)
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
const files = (v: string): MailAttachment[] => {
  try {
    const a = JSON.parse(v)
    return Array.isArray(a) ? a : []
  } catch {
    return []
  }
}

const toMessage = (r: Row): MailMessage => ({
  id: r.id,
  threadId: r.thread_id,
  folder: r.folder,
  direction: r.direction,
  fromAddr: r.from_addr,
  fromName: r.from_name,
  to: list(r.to_addrs),
  cc: list(r.cc_addrs),
  rcpt: r.rcpt,
  subject: r.subject,
  text: r.body_text,
  html: r.body_html,
  attachments: files(r.attachments),
  read: !!r.read,
  starred: !!r.starred,
  auth: r.auth,
  createdAt: r.created_at,
})

const PAGE = 40
const folderInput = z.enum(['inbox', 'sent', 'archive', 'spam', 'trash', 'starred'])

export async function listThreads(folder: MailFolder | 'starred', q: string, page: number, sort: MailSort = 'new', only: MailOnly = 'all'): Promise<{ rows: MailThreadRow[]; more: boolean }> {
  const where: string[] = []
  const args: unknown[] = []
  if (folder === 'starred') where.push("starred = 1 AND folder NOT IN ('trash','spam')")
  else {
    where.push('folder = ?')
    args.push(folder)
  }
  if (only === 'unread') where.push("read = 0 AND direction = 'in'")
  if (only === 'files') where.push("attachments != '[]'")
  const term = q.trim().slice(0, 100)
  if (term) {
    const like = `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`
    where.push("(subject LIKE ? ESCAPE '\\' OR from_addr LIKE ? ESCAPE '\\' OR from_name LIKE ? ESCAPE '\\' OR to_addrs LIKE ? ESCAPE '\\' OR snippet LIKE ? ESCAPE '\\')")
    args.push(like, like, like, like, like)
  }
  const cond = where.join(' AND ')
  const order = sort === 'old' ? 'm.created_at ASC' : sort === 'unread' ? '(t.unread > 0) DESC, m.created_at DESC' : 'm.created_at DESC'
  // One row per thread: its newest message in this view, plus counts across the whole thread.
  const { results } = await env.DB.prepare(
    `SELECT m.*, t.n AS n, t.unread AS unread, t.att AS att FROM mail_messages m
     JOIN (SELECT thread_id, MAX(created_at) AS at, COUNT(*) AS n, SUM(CASE WHEN read = 0 AND direction = 'in' THEN 1 ELSE 0 END) AS unread,
                  MAX(CASE WHEN attachments != '[]' THEN 1 ELSE 0 END) AS att
           FROM mail_messages WHERE ${cond} GROUP BY thread_id) t
       ON t.thread_id = m.thread_id AND t.at = m.created_at
     WHERE ${cond.replaceAll(/\b(subject|from_addr|from_name|to_addrs|snippet|folder|starred|read|direction|attachments)\b/g, 'm.$1')}
     GROUP BY m.thread_id ORDER BY ${order} LIMIT ? OFFSET ?`,
  )
    .bind(...args, ...args, PAGE + 1, page * PAGE)
    .all<Row & { n: number; unread: number; att: number }>()
  const rows = results.slice(0, PAGE).map(
    (r): MailThreadRow => ({
      threadId: r.thread_id,
      id: r.id,
      direction: r.direction,
      fromAddr: r.from_addr,
      fromName: r.from_name,
      to: list(r.to_addrs),
      subject: r.subject,
      snippet: r.snippet,
      createdAt: r.created_at,
      starred: !!r.starred,
      count: r.n,
      unread: r.unread ?? 0,
      hasAttachments: !!r.att,
    }),
  )
  return { rows, more: results.length > PAGE }
}

export async function mailCounts(): Promise<MailCounts> {
  const { results } = await env.DB.prepare(
    `SELECT folder, COUNT(*) AS total, SUM(CASE WHEN read = 0 AND direction = 'in' THEN 1 ELSE 0 END) AS unread FROM mail_messages GROUP BY folder`,
  ).all<{ folder: MailFolder; total: number; unread: number | null }>()
  const zero = () => Object.fromEntries(MAIL_FOLDERS.map((f) => [f, 0])) as Record<MailFolder, number>
  const out: MailCounts = { total: zero(), unread: zero() }
  for (const r of results) {
    if (!(r.folder in out.total)) continue
    out.total[r.folder] = r.total
    out.unread[r.folder] = r.unread ?? 0
  }
  return out
}

export async function getThread(threadId: string): Promise<MailMessage[]> {
  const { results } = await env.DB.prepare('SELECT * FROM mail_messages WHERE thread_id = ? ORDER BY created_at ASC LIMIT 200')
    .bind(threadId)
    .all<Row>()
  return results.map(toMessage)
}

export async function applyAction(ids: string[], action: MailAction) {
  if (!ids.length) return { ok: true }
  const marks = ids.map(() => '?').join(',')
  if (action === 'delete') {
    const { purgeMessages } = await import('../mail')
    await purgeMessages(ids)
    return { ok: true }
  }
  const set: Record<Exclude<MailAction, 'delete'>, string> = {
    read: 'read = 1',
    unread: 'read = 0',
    star: 'starred = 1',
    unstar: 'starred = 0',
    archive: "folder = 'archive'",
    inbox: "folder = 'inbox'",
    spam: "folder = 'spam'",
    trash: "folder = 'trash'",
  }
  // Sent messages stay in "sent" unless they are trashed or deleted.
  const guard = action === 'archive' || action === 'inbox' || action === 'spam' ? " AND direction = 'in'" : ''
  await env.DB.prepare(`UPDATE mail_messages SET ${set[action]} WHERE id IN (${marks})${guard}`).bind(...ids).run()
  return { ok: true }
}

const ids = z.array(z.string().max(60)).min(1).max(100).describe('Message ids.')

export const adminMailList = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ folder: folderInput, q: z.string().max(100).default(''), page: z.number().int().min(0).max(500).default(0), sort: z.enum(['new', 'old', 'unread']).default('new'), only: z.enum(['all', 'unread', 'files']).default('all') }))
  .handler(({ data }) => listThreads(data.folder, data.q, data.page, data.sort, data.only))

export const adminMailCounts = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(mailCounts)

export const adminMailThread = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ threadId: z.string().max(60) }))
  .handler(({ data }) => getThread(data.threadId))

export const adminMailAct = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ ids, action: z.enum(['read', 'unread', 'star', 'unstar', 'archive', 'inbox', 'spam', 'trash', 'delete']) }))
  .handler(({ data }) => applyAction(data.ids, data.action))

export const adminMailSend = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(
    z.object({
      from: z.string().max(200),
      to: z.array(z.string().max(200)).max(20),
      cc: z.array(z.string().max(200)).max(20).default([]),
      subject: z.string().max(300),
      text: z.string().max(200_000),
      replyTo: z.string().max(60).optional(),
      attachments: z
        .array(z.object({ filename: z.string().max(200), type: z.string().max(100), base64: z.string().max(26_000_000) }))
        .max(10)
        .default([]),
    }),
  )
  .handler(async ({ data }) => {
    const { sendMail } = await import('../mail')
    return sendMail(data)
  })

export const adminMailSettings = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const { readMailSettings } = await import('../mail')
    return readMailSettings()
  })

export const adminSaveMailSettings = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ forwardTo: z.string().trim().toLowerCase().max(200) }))
  .handler(async ({ data }) => {
    const { writeMailSettings } = await import('../mail')
    const { isEmail } = await import('../notify')
    if (data.forwardTo && !isEmail(data.forwardTo)) throw new Error('Not a valid email address.')
    await writeMailSettings({ forwardTo: data.forwardTo })
    return { forwardTo: data.forwardTo }
  })
