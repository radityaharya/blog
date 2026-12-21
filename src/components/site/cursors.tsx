import { useRouterState } from '@tanstack/react-router'
import { MousePointer2, Pencil } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'

interface Peer {
  id: string
  name: string
  c: number
}
type Pos = { x: number | null; y: number | null }

const COLORS = ['var(--lilac)', 'var(--peach)', 'var(--aqua)']
const STORE = 'rh:cursor-name'
const IDLE_MS = 8000

function savedName() {
  try {
    return localStorage.getItem(STORE) ?? ''
  } catch {
    return ''
  }
}

/** Only on a real mouse: touch screens have no cursor to share. */
function useMouse() {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)')
    const on = () => setOk(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return ok
}

/** Other visitors' cursors on this page, plus a small pill to rename yourself. Names live in localStorage only. */
export function Cursors() {
  const mouse = useMouse()
  const room = useRouterState({ select: (s) => s.location.pathname })
  const [name, setName] = useState('')
  const [me, setMe] = useState<string | null>(null)
  const [count, setCount] = useState(0)
  const [peers, setPeers] = useState<Peer[]>([])
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const nodes = useRef(new Map<string, HTMLDivElement>())
  const pos = useRef(new Map<string, Pos>())
  const seen = useRef(new Map<string, number>())
  const socket = useRef<WebSocket | null>(null)

  useEffect(() => setName(savedName()), [])

  const place = useCallback((id: string) => {
    const el = nodes.current.get(id)
    const p = pos.current.get(id)
    if (!el || !p) return
    if (p.x === null || p.y === null) {
      el.style.opacity = '0'
      return
    }
    const half = window.innerWidth / 2
    const x = Math.min(Math.max(p.x, -half + 6), half - 130)
    el.style.transform = `translate3d(${half + x}px, ${p.y}px, 0)`
    el.style.opacity = '1'
    seen.current.set(id, Date.now())
  }, [])

  useEffect(() => {
    if (!mouse) return
    let ws: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let closed = false
    let last: { x: number; y: number } | null = null
    let frame = 0

    const send = (x: number | null, y: number | null) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ x, y }))
    }
    const flush = () => {
      frame = 0
      if (last) send(last.x, last.y)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      last = { x: e.clientX - window.innerWidth / 2, y: e.clientY + window.scrollY }
      if (!frame) frame = requestAnimationFrame(flush)
    }
    const onScroll = () => {
      if (!last) return
      // The pointer stays put on screen while the page moves under it.
      last = { x: last.x, y: last.y - (lastScroll - window.scrollY) }
      lastScroll = window.scrollY
      if (!frame) frame = requestAnimationFrame(flush)
    }
    let lastScroll = window.scrollY
    const onLeave = (e: MouseEvent) => {
      if (e.relatedTarget) return
      last = null
      send(null, null)
    }

    const connect = () => {
      if (closed || document.hidden) return
      const q = new URLSearchParams({ room })
      if (name) q.set('name', name)
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/cursors?${q}`)
      socket.current = ws
      ws.onopen = () => (tries = 0)
      ws.onmessage = (ev) => {
        let m: { t: string; id: string; n?: number; name?: string; c?: number; x?: number | null; y?: number | null; peers?: (Peer & Pos)[] }
        try {
          m = JSON.parse(ev.data)
        } catch {
          return
        }
        if (m.t === 'w') {
          setMe(m.id)
          setCount(m.n ?? 1)
          pos.current.clear()
          const list = m.peers ?? []
          for (const p of list) pos.current.set(p.id, { x: p.x, y: p.y })
          setPeers(list.map(({ id, name, c }) => ({ id, name, c })))
          requestAnimationFrame(() => list.forEach((p) => place(p.id)))
        } else if (m.t === 'j') {
          setCount(m.n ?? 1)
          setPeers((cur) => (cur.some((p) => p.id === m.id) ? cur : [...cur, { id: m.id, name: m.name ?? '', c: m.c ?? 0 }]))
        } else if (m.t === 'm') {
          pos.current.set(m.id, { x: m.x ?? null, y: m.y ?? null })
          place(m.id)
        } else if (m.t === 'l') {
          setCount(m.n ?? 1)
          pos.current.delete(m.id)
          setPeers((cur) => cur.filter((p) => p.id !== m.id))
        }
      }
      ws.onclose = () => {
        setMe(null)
        setPeers([])
        setCount(0)
        pos.current.clear()
        if (closed || tries >= 6) return
        // Back off: 1s, 2s, 4s … up to 30s, so a refused connection is not hammered.
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** tries++))
      }
    }

    const onVisible = () => {
      if (document.hidden) ws?.close()
      else if (!ws || ws.readyState === WebSocket.CLOSED) {
        tries = 0
        connect()
      }
    }

    connect()
    const keepAlive = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('ping'), 45_000)
    const fade = setInterval(() => {
      const now = Date.now()
      for (const [id, at] of seen.current) {
        const el = nodes.current.get(id)
        if (el && now - at > IDLE_MS) el.style.opacity = '0'
      }
    }, 2000)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('mouseout', onLeave)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      closed = true
      clearTimeout(timer)
      clearInterval(keepAlive)
      clearInterval(fade)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('mouseout', onLeave)
      document.removeEventListener('visibilitychange', onVisible)
      ws?.close()
      socket.current = null
      setPeers([])
      setCount(0)
      pos.current.clear()
    }
    // Reconnect when the page or the chosen name changes.
  }, [mouse, room, name, place])

  if (!mouse) return null

  const save = (e: FormEvent) => {
    e.preventDefault()
    const next = draft.replace(/\s+/g, ' ').trim().slice(0, 20)
    try {
      if (next) localStorage.setItem(STORE, next)
      else localStorage.removeItem(STORE)
    } catch {
      // storage blocked: the name still applies until reload
    }
    setName(next)
    setEditing(false)
  }

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-40 h-0 w-full">
        {peers
          .filter((p) => p.id !== me)
          .map((p) => (
            <div
              key={p.id}
              ref={(el) => {
                if (el) {
                  nodes.current.set(p.id, el)
                  place(p.id)
                } else nodes.current.delete(p.id)
              }}
              className="absolute top-0 left-0 opacity-0 transition-[transform,opacity] duration-100 ease-linear motion-reduce:transition-none"
            >
              <MousePointer2 className="size-4 text-foreground" style={{ fill: COLORS[p.c % COLORS.length] }} strokeWidth={1.75} />
              <span
                className="ml-3.5 -mt-1 block w-max max-w-40 truncate rounded-full border border-foreground/80 px-2 py-0.5 text-[11px] leading-none font-medium text-[#16140f]"
                style={{ background: COLORS[p.c % COLORS.length] }}
              >
                {p.name}
              </span>
            </div>
          ))}
      </div>

      {me ? (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-1 rounded-full border border-border bg-card/95 py-1 pr-1 pl-3 text-xs text-muted-foreground backdrop-blur">
          {editing ? (
            <form onSubmit={save} className="flex items-center gap-1">
              <input
                autoFocus
                value={draft}
                maxLength={20}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
                placeholder="Your name"
                aria-label="Your cursor name"
                className="h-6 w-28 rounded-full border border-input bg-background px-2 text-xs text-foreground outline-0 focus:border-ring"
              />
              <button type="submit" className="h-6 rounded-full bg-primary px-2.5 text-xs font-medium text-primary-foreground">
                Save
              </button>
            </form>
          ) : (
            <>
              <span className="mr-1 inline-block size-1.5 rounded-full bg-success" />
              <span>{count === 1 ? 'Just you here' : `${count} here`}</span>
              <button
                type="button"
                onClick={() => {
                  setDraft(name)
                  setEditing(true)
                }}
                className="ml-1 inline-flex h-6 items-center gap-1 rounded-full px-2 text-foreground transition-colors hover:bg-muted"
                aria-label="Change your cursor name"
              >
                <Pencil className="size-3" strokeWidth={1.75} />
                {name || 'Name'}
              </button>
            </>
          )}
        </div>
      ) : null}
    </>
  )
}
