// Server-only. Live cursors: one SQLite-backed Durable Object per page, talking over hibernating WebSockets.
// Nothing is stored: positions live in each socket's attachment and vanish when the visitor leaves.
import { DurableObject } from 'cloudflare:workers'
import { env } from './env'

const MAX_ROOM = 40
const MAX_PER_VISITOR = 3
const MIN_GAP_MS = 40
const NAME_MAX = 20

interface Peer {
  id: string
  name: string
  /** Colour slot: 0 lilac, 1 peach, 2 aqua. */
  c: number
  /** Hash of the visitor's IP, only to cap sockets per person. Never sent to anyone. */
  v: string
  x: number | null
  y: number | null
  at: number
}

const pub = ({ id, name, c, x, y }: Peer) => ({ id, name, c, x, y })

const ADJECTIVES = ['Quiet', 'Calm', 'Brisk', 'Mellow', 'Sunny', 'Curious', 'Gentle', 'Swift', 'Cosy', 'Bright', 'Sleepy', 'Lucky']
const ANIMALS = ['Otter', 'Heron', 'Fox', 'Panda', 'Gecko', 'Finch', 'Lynx', 'Koala', 'Newt', 'Moth', 'Badger', 'Wren']
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!

/** A visitor-chosen name made safe: no control, format or odd whitespace characters, short, and never the owner's. */
export function cleanName(input: string | null): string | null {
  const name = (input ?? '').normalize('NFKC').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, NAME_MAX).trim()
  if (!name || /raditya|harya/i.test(name)) return null
  return name
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)))

export class Cursors extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  private peerOf(ws: WebSocket): Peer | null {
    return (ws.deserializeAttachment() as Peer | null) ?? null
  }

  private broadcast(message: unknown, exceptId?: string) {
    const text = JSON.stringify(message)
    for (const ws of this.ctx.getWebSockets()) {
      if (exceptId && this.peerOf(ws)?.id === exceptId) continue
      try {
        ws.send(text)
      } catch {
        // a socket that is going away; its close handler cleans up
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const sockets = this.ctx.getWebSockets()
    if (sockets.length >= MAX_ROOM) return new Response('This page is full right now.', { status: 503 })
    const v = request.headers.get('x-visitor') ?? ''
    const mine = sockets.filter((s) => this.peerOf(s)?.v === v).length
    if (v && mine >= MAX_PER_VISITOR) return new Response('Too many connections.', { status: 429 })

    const me: Peer = {
      id: crypto.randomUUID().slice(0, 8),
      name: cleanName(new URL(request.url).searchParams.get('name')) ?? `${pick(ADJECTIVES)} ${pick(ANIMALS)}`,
      c: Math.floor(Math.random() * 3),
      v,
      x: null,
      y: null,
      at: 0,
    }
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment(me)

    const others = sockets.map((s) => this.peerOf(s)).filter((p): p is Peer => !!p)
    const n = others.length + 1
    server.send(JSON.stringify({ t: 'w', id: me.id, n, peers: others.map(pub) }))
    this.broadcast({ t: 'j', id: me.id, name: me.name, c: me.c, n }, me.id)
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== 'string' || message.length > 64) return
    const me = this.peerOf(ws)
    if (!me) return
    const now = Date.now()
    if (now - me.at < MIN_GAP_MS) return

    let data: { x?: unknown; y?: unknown }
    try {
      data = JSON.parse(message)
    } catch {
      return
    }
    if (data?.x === null && data?.y === null) {
      me.x = null
      me.y = null
    } else if (isNum(data?.x) && isNum(data?.y)) {
      me.x = clamp(data.x, -4000, 4000)
      me.y = clamp(data.y, 0, 200_000)
    } else return
    me.at = now
    ws.serializeAttachment(me)
    this.broadcast({ t: 'm', id: me.id, x: me.x, y: me.y }, me.id)
  }

  private left(ws: WebSocket) {
    const me = this.peerOf(ws)
    if (!me) return
    const n = this.ctx.getWebSockets().filter((s) => this.peerOf(s)?.id !== me.id).length
    this.broadcast({ t: 'l', id: me.id, n }, me.id)
  }

  webSocketClose(ws: WebSocket) {
    this.left(ws)
    try {
      ws.close(1000, 'bye')
    } catch {
      // already closed
    }
  }

  webSocketError(ws: WebSocket) {
    this.left(ws)
  }
}

// ───────────────────────────── entry: the checks before a socket reaches a room ─────────────────────────────

let enabledAt = 0
let enabledValue = false
async function cursorsEnabled(): Promise<boolean> {
  if (Date.now() - enabledAt < 20_000) return enabledValue
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
  try {
    enabledValue = !!row && !!JSON.parse(row).cursorsEnabled
  } catch {
    enabledValue = false
  }
  enabledAt = Date.now()
  return enabledValue
}

/** `/about/` -> `/about`. Only plain public page paths get a room, so nobody can mint rooms with junk names. */
export function cleanRoom(input: string | null): string | null {
  const path = (input ?? '/').toLowerCase().replace(/\/+$/, '') || '/'
  if (!/^\/[a-z0-9\-_/.]{0,80}$/.test(path)) return null
  if (path.split('/').length > 4 || path.includes('..')) return null
  if (/^\/(admin|api|oauth|mcp|og|media|sub)(\/|$)/.test(path)) return null
  return path
}

async function visitorHash(ip: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cursor:${ip}:${env.SESSION_SECRET ?? ''}`))
  return [...new Uint8Array(bytes).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** GET /api/cursors?room=/about&name=Ada, as a WebSocket upgrade from this site's own pages. */
export async function handleCursors(request: Request): Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket.', { status: 426 })
  const url = new URL(request.url)
  let sameSite = false
  try {
    sameSite = new URL(request.headers.get('origin') ?? '').host === url.host
  } catch {
    // no or bad Origin
  }
  if (!sameSite) return new Response('Forbidden', { status: 403 })
  if (!(await cursorsEnabled())) return new Response('Cursors are off.', { status: 404 })

  const room = cleanRoom(url.searchParams.get('room'))
  if (!room) return new Response('Bad room', { status: 400 })

  const visitor = await visitorHash(request.headers.get('cf-connecting-ip') ?? 'local')
  const { success } = await env.CURSOR_LIMIT.limit({ key: visitor })
  if (!success) return new Response('Slow down.', { status: 429 })

  const headers = new Headers(request.headers)
  headers.set('x-visitor', visitor)
  const stub = env.CURSORS.get(env.CURSORS.idFromName(room))
  return stub.fetch(new Request(request, { headers }))
}
