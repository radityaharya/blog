import { createFileRoute } from '@tanstack/react-router'

const handle = async ({ request }: { request: Request }) => {
  const { getAuth } = await import('#/server/better-auth')
  const { oauthProviderOpenIdConfigMetadata } = await import('@better-auth/oauth-provider')
  return oauthProviderOpenIdConfigMetadata(getAuth() as never, { headers: { 'Access-Control-Allow-Origin': '*' } })(request)
}

export const Route = createFileRoute('/.well-known/openid-configuration')({
  server: { handlers: { GET: handle } },
})
