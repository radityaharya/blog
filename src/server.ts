import handler from '@tanstack/react-start/server-entry'
import { handleCursors } from './server/cursors'

// Durable Object classes must be exported from the Worker entry.
export { Cursors } from './server/cursors'

export default {
  fetch(request: Request, opts?: Parameters<typeof handler.fetch>[1]) {
    // WebSocket upgrades skip the framework, which only deals in ordinary responses.
    if (new URL(request.url).pathname === '/api/cursors') return handleCursors(request)
    return handler.fetch(request, opts)
  },
}
