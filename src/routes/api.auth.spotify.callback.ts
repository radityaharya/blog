import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/auth/spotify/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { oauthCallback } = await import('#/server/oauth')
        return oauthCallback(request, 'spotify')
      },
    },
  },
})
