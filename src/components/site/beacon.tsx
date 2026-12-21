import { useQuery } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { settingsQuery } from '#/lib/queries'

/** Reports each page view to /api/visit when tracking is on. Sends nothing for Do Not Track, and the server drops those too. */
export function Beacon() {
  const { data: settings } = useQuery(settingsQuery())
  // Re-run on navigation. The browser's own path is what gets reported: on a page subdomain the router's is internal.
  const nav = useRouterState({ select: (s) => s.location.href })
  const last = useRef<string | null>(null)
  const on = !!settings?.trackingEnabled

  useEffect(() => {
    const path = window.location.pathname
    if (!on || last.current === path) return
    if (navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return
    // The first view carries the page that sent the visitor here; later ones are moves inside the site.
    const ref = last.current === null ? document.referrer : ''
    last.current = path
    void fetch('/api/visit', {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ path, ref }),
    }).catch(() => {})
  }, [on, nav])

  return null
}
