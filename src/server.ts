import handler from '@tanstack/react-start/server-entry'
import { handleCursors } from './server/cursors'
import { handleTerminal } from './server/terminal'
import { handleVisit } from './server/visits'
import { MAIL_IDENTITIES } from './lib/mail'
import { ROOT_DOMAIN } from './lib/subdomain'

// Durable Object classes must be exported from the Worker entry.
export { Cursors } from './server/cursors'

export default {
  async fetch(request: Request, opts?: Parameters<typeof handler.fetch>[1]) {
    // These skip the framework: a WebSocket upgrade and a fire-and-forget beacon, neither of which render a page.
    const url = new URL(request.url)
    const { pathname } = url
    // www is an alias: one canonical host keeps sessions, OAuth and search results on the apex.
    if (url.hostname === `www.${ROOT_DOMAIN}`) return Response.redirect(`https://${ROOT_DOMAIN}${pathname}${url.search}`, 301)
    // The old site's addresses ended in a slash and search engines still list them. The router's own redirect is a temporary 307, which keeps them listed.
    if (/.\/$/.test(pathname) && !pathname.startsWith('/api/') && (request.method === 'GET' || request.method === 'HEAD')) {
      url.pathname = pathname.replace(/\/+$/, '')
      return Response.redirect(url.href, 301)
    }
    // Where the old site kept its sitemap.
    if (pathname === '/sitemap-index.xml') return Response.redirect(`https://${ROOT_DOMAIN}/sitemap.xml`, 301)
    if (pathname === '/api/cursors') return handleCursors(request)
    if (pathname === '/api/visit') return handleVisit(request)
    if (pathname === '/api/ask') return (await import('./server/ask')).handleAsk(request)
    // `curl radityaharya.com` gets a plain-text summary instead of the HTML page (see terminal.ts).
    if (pathname === '/') {
      const summary = await handleTerminal(request)
      if (summary) return summary
    }
    return handler.fetch(request, opts)
  },

  // Cron (see `triggers` in wrangler.jsonc): log Spotify plays so listening time can be summed, and refresh AI usage.
  async scheduled() {
    const { refreshAiUsage } = await import('./server/ai-usage')
    await refreshAiUsage().catch((err) => console.warn('ai usage refresh failed:', err instanceof Error ? err.message : err))
    const { logRecentPlays } = await import('./server/spotify-plays')
    try {
      await logRecentPlays()
    } catch (err) {
      // A rate limit or an expired token is not worth a retry: the next run picks up from the same cursor.
      console.warn('spotify log failed:', err instanceof Error ? err.message : err)
    }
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
