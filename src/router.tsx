import { QueryClient } from '@tanstack/react-query'
import { createRouter, defaultStringifySearch } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { routeTree } from './routeTree.gen'
import { NotFound } from './components/not-found'
import { ErrorView } from './components/error-view'
import { subdomainFromHost } from './lib/subdomain'

/**
 * An MCP app's authorization request reaches the sign-in and consent pages as a signed query that repeats `ba_param`.
 * The router would rewrite the repeats as one JSON array, which breaks the signature, so they are written back as they came.
 */
function stringifySearch(search: Record<string, unknown>) {
  const names = search.ba_param
  const out = defaultStringifySearch(search)
  if (!Array.isArray(names)) return out
  return out.replace(/([?&])ba_param=[^&]*/, (_, sep) => sep + names.map((n) => `ba_param=${encodeURIComponent(String(n))}`).join('&'))
}

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Content changes rarely: serve from cache instantly, revalidate quietly.
        staleTime: 60_000,
        gcTime: 30 * 60_000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  })

  // Someone who starts scrolling before the scripts are ready must not be thrown back to the top when they are. The
  // browser has already handled reloads and #anchors by then, so the first render leaves a moved page alone.
  let first = true
  const keepEarlyScroll = () => {
    const moved = first && window.scrollY > 0
    first = false
    return !moved
  }

  const router = createRouter({
    routeTree,
    stringifySearch,
    context: { queryClient },
    scrollRestoration: keepEarlyScroll,
    defaultPreload: 'intent',
    // Let TanStack Query own freshness; router preloads just warm the cache.
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 400,
    defaultPendingMinMs: 200,
    defaultViewTransition: true,
    // `<label>.radityaharya.com/` serves the CMS page that owns that subdomain.
    rewrite: {
      input: ({ url }) => {
        const label = subdomainFromHost(url.hostname)
        if (label && url.pathname === '/') url.pathname = `/sub/${label}`
        return url
      },
      output: ({ url }) => {
        const label = subdomainFromHost(url.hostname)
        if (label && url.pathname === `/sub/${label}`) url.pathname = '/'
        return url
      },
    },
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ErrorView,
  })

  setupRouterSsrQueryIntegration({ router, queryClient })
  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
