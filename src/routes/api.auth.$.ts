import { createFileRoute } from '@tanstack/react-router'

// Better Auth catch-all. The static /api/auth/{github,spotify}/* connect routes win over this splat.
// Only the OAuth provider endpoints (token, register, revoke, userinfo, jwks) get CORS, and only for
// origins listed under Admin → MCP. Cookies are never allowed cross-origin.
const CORS_PATHS = /^\/api\/auth\/(oauth2\/(token|register|revoke|introspect|userinfo|public-client)|jwks)$/

const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  const res = await getAuth().handler(request)
  if (!CORS_PATHS.test(new URL(request.url).pathname)) return res
  return (await import('#/server/cors')).withCors(request, res)
}

const preflight = async ({ request }: { request: Request }) => {
  if (!CORS_PATHS.test(new URL(request.url).pathname)) return new Response(null, { status: 204 })
  return (await import('#/server/cors')).corsPreflight(request)
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle, OPTIONS: preflight } },
})
