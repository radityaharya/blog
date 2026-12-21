import handler from '@tanstack/react-start/server-entry'
import { handleCursors } from './server/cursors'
import { handleVisit } from './server/visits'
import { MAIL_IDENTITIES } from './lib/mail'

// Durable Object classes must be exported from the Worker entry.
export { Cursors } from './server/cursors'

export default {
  fetch(request: Request, opts?: Parameters<typeof handler.fetch>[1]) {
    // These skip the framework: a WebSocket upgrade and a fire-and-forget beacon, neither of which render a page.
    const { pathname } = new URL(request.url)
    if (pathname === '/api/cursors') return handleCursors(request)
    if (pathname === '/api/visit') return handleVisit(request)
    return handler.fetch(request, opts)
  },

  // Mail for the addresses routed to this Worker (Email Routing rules on mail.radityaharya.com).
  async email(message: ForwardableEmailMessage) {
    if (!MAIL_IDENTITIES.includes(message.to.toLowerCase())) {
      message.setReject('No such mailbox.')
      return
    }
    // A failure here propagates on purpose: the sender gets a temporary error and retries.
    const { receiveMail } = await import('./server/mail')
    await receiveMail(message)
  },
}
