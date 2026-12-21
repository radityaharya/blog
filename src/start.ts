import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { ROOT_DOMAIN, subdomainFromHost } from '#/lib/subdomain'

// Sessions and OAuth state belong to the apex host, so page subdomains hand those paths back to it.
const apexOnly = createMiddleware().server(({ next, request }) => {
  const url = new URL(request.url)
  if (subdomainFromHost(url.hostname) && /^\/(admin|oauth)(\/|$)/.test(url.pathname)) {
    return new Response(null, { status: 302, headers: { location: `https://${ROOT_DOMAIN}${url.pathname}${url.search}` } })
  }
  return next()
})

const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf, apexOnly],
}))
