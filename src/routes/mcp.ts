import { createFileRoute } from '@tanstack/react-router'

const methodNotAllowed = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })

async function handle(request: Request) {
  const [{ createMcpProtectedRequestHandler }, { getLocalJwksSource }, { createDpopReplayStore }, { getAuth, MCP_ISSUER, MCP_RESOURCE }, { serveMcp, MCP_SCOPE_READ }, { withCors }] =
    await Promise.all([
      import('@better-auth/mcp'),
      import('@better-auth/oauth-provider/internal'),
      import('better-auth/oauth2'),
      import('#/server/better-auth'),
      import('#/server/mcp'),
      import('#/server/cors'),
    ])
  const auth = getAuth()
  const context = await auth.$context
  const protectedHandler = createMcpProtectedRequestHandler(
    {
      issuer: MCP_ISSUER,
      audience: MCP_RESOURCE,
      requiredScopes: [MCP_SCOPE_READ],
      jwtVerifyOptions: { requiredClaims: ['azp'] },
      dpop: { replayStore: createDpopReplayStore(context as never) },
      ...getLocalJwksSource(context as never, request),
    } as Parameters<typeof createMcpProtectedRequestHandler>[0],
    (req, claims) => serveMcp(req, claims),
  )
  return withCors(request, await protectedHandler(request))
}

const preflight = async ({ request }: { request: Request }) => (await import('#/server/cors')).corsPreflight(request)

export const Route = createFileRoute('/mcp')({
  server: {
    handlers: {
      POST: ({ request }) => handle(request),
      OPTIONS: preflight,
      GET: methodNotAllowed,
      DELETE: methodNotAllowed,
    },
  },
})
