import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/auth/spotify/start')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { oauthStart } = await import('#/server/oauth')
        return oauthStart(request, 'spotify')
      },
    },
  },
})
