import handler from '@tanstack/react-start/server-entry'
import { handleCursors } from './server/cursors'
import { handleVisit } from './server/visits'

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
}
