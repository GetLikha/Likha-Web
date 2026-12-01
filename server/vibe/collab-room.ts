/**
 * @fileoverview Cloudflare Durable Object (`CollabRoom`) providing low-cost
 * real-time presence, live cursors, revision notifications, chat broadcasts,
 * and instant revocation kick using the WebSocket Hibernation API.
 *
 * Presence state is ephemeral and lives strictly in WebSocket attachments —
 * it is never written into project data or exported public websites.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export type CollabRole = 'owner' | 'editor' | 'viewer'

export interface PeerPresence {
  sessionId: string
  userId: string
  name: string
  role: CollabRole
  color: string
  pageId: string
  selectedId: string
  cursor: { x: number; y: number } | null
  updatedAt: number
}

const PALETTE = ['#0038a8', '#ce1126', '#0e7490', '#7c3aed', '#047857', '#b45309', '#be185d', '#1d4ed8']
const MAX_WS_MESSAGE_BYTES = 4096

function colorForUser(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

function clampCoord(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return Math.max(0, Math.min(1, Math.round(num * 1000) / 1000))
}

/**
 * Per-project Durable Object room using hibernatable WebSockets so idle
 * collaborator tabs incur zero CPU duration on Cloudflare's Free Tier.
 */
export class CollabRoom {
  private readonly ctx: DurableObjectState

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx
  }

  private broadcast(payload: unknown): void {
    const encoded = JSON.stringify(payload)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(encoded)
      } catch {
        try { ws.close(1011, 'Send failed') } catch { /* already closed */ }
      }
    }
  }

  private collectPresence(): PeerPresence[] {
    const peers: PeerPresence[] = []
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as PeerPresence | null
      if (attachment) peers.push(attachment)
    }
    return peers
  }

  private broadcastPresence(): void {
    this.broadcast({ type: 'presence', peers: this.collectPresence() })
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    // Internal room notifications dispatched by the authenticated Worker.
    if (request.method === 'POST' && url.pathname === '/internal/revision') {
      const payload = await request.json() as { revision: number; updatedBy: string; updatedById: string; updatedAt: string }
      this.broadcast({ type: 'revision', ...payload })
      return new Response('ok')
    }

    if (request.method === 'POST' && url.pathname === '/internal/chat') {
      const payload = await request.json() as { message: Record<string, unknown> }
      this.broadcast({ type: 'chat', message: payload.message })
      return new Response('ok')
    }

    if (request.method === 'POST' && url.pathname === '/internal/revoke') {
      const payload = await request.json() as { userId: string }
      for (const ws of this.ctx.getWebSockets(payload.userId)) {
        try { ws.close(4003, 'Access revoked') } catch { /* ignore */ }
      }
      this.broadcastPresence()
      return new Response('ok')
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade.', { status: 426 })
    }

    const userId = request.headers.get('x-collab-user-id') || ''
    const name = (request.headers.get('x-collab-user-name') || 'Collaborator').slice(0, 80)
    const rawRole = request.headers.get('x-collab-role') || 'viewer'
    const role: CollabRole = rawRole === 'owner' || rawRole === 'editor' ? rawRole : 'viewer'
    if (!userId) return new Response('Missing identity.', { status: 401 })

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    const sessionId = crypto.randomUUID()
    const initial: PeerPresence = {
      sessionId,
      userId,
      name,
      role,
      color: colorForUser(userId),
      pageId: '',
      selectedId: '',
      cursor: null,
      updatedAt: Date.now(),
    }

    // Tag with userId so revoke can terminate all tabs for that user instantly.
    this.ctx.acceptWebSocket(server, [userId])
    server.serializeAttachment(initial)
    this.broadcastPresence()

    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message)
    if (text.length > MAX_WS_MESSAGE_BYTES) return
    let parsed: Record<string, unknown>
    try {
      const raw: unknown = JSON.parse(text)
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
      parsed = raw as Record<string, unknown>
    } catch {
      return
    }

    const current = ws.deserializeAttachment() as PeerPresence | null
    if (!current) return

    if (parsed.type === 'ping') {
      try { ws.send(JSON.stringify({ type: 'pong', ts: Date.now() })) } catch { /* ignore */ }
      return
    }

    if (parsed.type === 'presence') {
      const next: PeerPresence = {
        ...current,
        pageId: typeof parsed.pageId === 'string' ? parsed.pageId.slice(0, 80) : current.pageId,
        selectedId: typeof parsed.selectedId === 'string' ? parsed.selectedId.slice(0, 120) : current.selectedId,
        cursor: parsed.cursor && typeof parsed.cursor === 'object' && !Array.isArray(parsed.cursor)
          ? {
            x: clampCoord((parsed.cursor as Record<string, unknown>).x),
            y: clampCoord((parsed.cursor as Record<string, unknown>).y),
          }
          : null,
        updatedAt: Date.now(),
      }
      ws.serializeAttachment(next)
      this.broadcastPresence()
    }
  }

  webSocketClose(): void {
    this.broadcastPresence()
  }

  webSocketError(): void {
    this.broadcastPresence()
  }
}
