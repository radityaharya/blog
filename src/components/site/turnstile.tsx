import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { turnstileQuery } from '#/lib/queries'

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let script: Promise<TurnstileApi> | null = null
function loadTurnstile() {
  script ??= new Promise<TurnstileApi>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    el.async = true
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')))
    el.onerror = () => {
      script = null
      reject(new Error('Turnstile blocked'))
    }
    document.head.appendChild(el)
  })
  return script
}

/**
 * Cloudflare Turnstile in "interaction only" mode: visitors see nothing unless Cloudflare is unsure about them.
 * Off until both keys are set on the server. Put `box` in the form, call `getToken()` on submit and `reset()` after.
 */
export function useTurnstile(action = 'form') {
  const { data: siteKey } = useQuery(turnstileQuery())
  // State, not a ref: in a dialog the box comes and goes after this hook has mounted.
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const widget = useRef<string | null>(null)
  const token = useRef<string | null>(null)
  const waiting = useRef<((t: string | null) => void)[]>([])

  useEffect(() => {
    if (!siteKey || !box) return
    let gone = false
    loadTurnstile()
      .then((api) => {
        if (gone) return
        widget.current = api.render(box, {
          sitekey: siteKey,
          action,
          appearance: 'interaction-only',
          theme: 'auto',
          callback: (t: string) => {
            token.current = t
            for (const done of waiting.current.splice(0)) done(t)
          },
          'expired-callback': () => (token.current = null),
          'error-callback': () => (token.current = null),
        })
      })
      .catch(() => {})
    return () => {
      gone = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
      token.current = null
    }
  }, [siteKey, action, box])

  return {
    enabled: !!siteKey,
    box: setBox,
    /** The token, waiting a few seconds for the check to finish. Null if it never did. */
    getToken: () =>
      token.current
        ? Promise.resolve(token.current)
        : new Promise<string | null>((resolve) => {
            waiting.current.push(resolve)
            setTimeout(() => resolve(null), 12_000)
          }),
    /** A token works once: call after every attempt. */
    reset: () => {
      token.current = null
      if (widget.current) window.turnstile?.reset(widget.current)
    },
  }
}
