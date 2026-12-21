// Shared by the Worker and the admin: the mailbox's addresses and shapes.
export const MAIL_DOMAIN = 'mail.radityaharya.com'
export const MAIL_NAME = 'Raditya Harya'

/** Addresses mail can be sent from and received at. Must match `allowed_sender_addresses` in wrangler.jsonc and the routing rules. */
export const MAIL_IDENTITIES = ['contact', 'hello', 'raditya', 'outreach'].map((u) => `${u}@${MAIL_DOMAIN}`)

export type MailFolder = 'inbox' | 'sent' | 'archive' | 'spam' | 'trash'
export const MAIL_FOLDERS: MailFolder[] = ['inbox', 'sent', 'archive', 'spam', 'trash']

export type MailSort = 'new' | 'old' | 'unread'
export type MailOnly = 'all' | 'unread' | 'files'

export type MailAction = 'read' | 'unread' | 'star' | 'unstar' | 'archive' | 'inbox' | 'spam' | 'trash' | 'delete'

export interface MailAttachment {
  n: number
  filename: string
  type: string
  size: number
}

export interface MailThreadRow {
  threadId: string
  /** The latest message in the thread, for this folder. */
  id: string
  direction: 'in' | 'out'
  fromAddr: string
  fromName: string | null
  to: string[]
  subject: string
  snippet: string
  createdAt: number
  starred: boolean
  /** Messages in the thread and how many of them are unread. */
  count: number
  unread: number
  hasAttachments: boolean
}

export interface MailMessage {
  id: string
  threadId: string
  folder: MailFolder
  direction: 'in' | 'out'
  fromAddr: string
  fromName: string | null
  to: string[]
  cc: string[]
  rcpt: string | null
  subject: string
  text: string | null
  html: string | null
  attachments: MailAttachment[]
  read: boolean
  starred: boolean
  auth: string | null
  createdAt: number
}

export interface MailCounts {
  unread: Record<MailFolder, number>
  total: Record<MailFolder, number>
}

export interface MailSettings {
  /** Send a copy of each new message to this (verified) address. */
  forwardTo: string
}

export interface MailSendInput {
  from: string
  to: string[]
  cc: string[]
  subject: string
  text: string
  /** Message id (our row) being replied to. */
  replyTo?: string
  attachments: { filename: string; type: string; base64: string }[]
}
