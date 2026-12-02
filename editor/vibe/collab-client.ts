/**
 * @fileoverview Cloud-mode real-time collaboration client for Likha Web.
 *
 * Connects to `/api/projects/:id/realtime` (CollabRoom Durable Object) when the
 * workspace is backed by the cloud platform, rendering live collaborator
 * avatars, ephemeral named canvas cursors, revision conflict alerts, and
 * providing typed API helpers for invitations, member roles, and bounded chat.
 *
 * Never runs in browser-local mode and never mutates saved project data or
 * exported public HTML.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { api } from './platform-client'
import { element } from './shared/dom'

export type CollabRole = 'owner' | 'editor' | 'viewer'

export interface CollabMember {
  id: string
  email: string
  name: string
  role: CollabRole
}

export interface CollabInvite {
  id: string
  email: string | null
  role: 'editor' | 'viewer'
  expiresAt: number
}

export interface CollabChatMessage {
  id: string
  userId: string
  userName: string
  body: string
  createdAt: number
}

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

export interface CollabRevisionEvent {
  revision: number
  updatedBy: string
  updatedById: string
  updatedAt: string
}

export interface CollabClientOptions {
  projectId: string
  currentUserId: string
  avatarsContainer: HTMLElement
  cursorOverlay: HTMLElement
  onRevision?: (event: CollabRevisionEvent) => void
  onChat?: (message: CollabChatMessage) => void
  onRevoked?: () => void
  onStatusChange?: (connected: boolean) => void
  wsFactory?: (url: string) => WebSocket
}

/** Fetches members and (for owners) pending invitations for a cloud project. */
export async function listProjectMembers(projectId: string): Promise<{ role: CollabRole; members: CollabMember[]; invites: CollabInvite[] }> {
  return await api<{ role: CollabRole; members: CollabMember[]; invites: CollabInvite[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/members`,
  )
}

/** Creates an expiring collaboration invitation (owner-only). */
export async function createProjectInvite(
  projectId: string,
  payload: { email?: string; role: 'editor' | 'viewer'; days?: number },
): Promise<{ id: string; code: string; role: 'editor' | 'viewer'; email: string | null; expiresAt: number; url: string }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/invites`, 'POST', payload)
}

/** Revokes a pending collaboration invitation (owner-only). */
export async function revokeProjectInvite(projectId: string, inviteId: string): Promise<void> {
  await api(`/api/projects/${encodeURIComponent(projectId)}/invites/${encodeURIComponent(inviteId)}`, 'DELETE')
}

/** Accepts a collaboration invitation token for the currently signed-in user. */
export async function acceptCollabInvite(code: string): Promise<{ projectId: string; name: string; role: CollabRole }> {
  return await api('/api/collab/invites/accept', 'POST', { code })
}

/** Updates a collaborator's role (`editor` or `viewer`, owner-only). */
export async function updateMemberRole(projectId: string, userId: string, role: 'editor' | 'viewer'): Promise<void> {
  await api(`/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, 'PATCH', { role })
}

/** Removes a collaborator (owner) or leaves a shared site (self). */
export async function removeProjectMember(projectId: string, userId: string): Promise<void> {
  await api(`/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, 'DELETE')
}

/** Fetches the latest bounded per-site chat messages (up to 100). */
export async function listProjectChat(projectId: string): Promise<{ messages: CollabChatMessage[]; maxMessages: number }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/chat`)
}

/** Posts a plain-text message to the per-site chat (1–500 chars). */
export async function postProjectChat(projectId: string, bodyText: string): Promise<{ message: CollabChatMessage }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/chat`, 'POST', { body: bodyText })
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return parts.slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
}

/**
 * Manages a reconnecting WebSocket session to a project's `CollabRoom`,
 * throttling cursor updates and rendering ephemeral presence avatars & cursors.
 */
export class CollabClient {
  private ws: WebSocket | null = null
  private disposed = false
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
  private reconnectDelay = 1200
  private lastCursorSent = 0
  private peers: PeerPresence[] = []
  private currentPageId = ''
  private readonly opts: CollabClientOptions

  constructor(opts: CollabClientOptions) {
    this.opts = opts
  }

  connect(): void {
    if (this.disposed) return
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${proto}//${location.host}/api/projects/${encodeURIComponent(this.opts.projectId)}/realtime`
    const socket = this.opts.wsFactory ? this.opts.wsFactory(url) : new WebSocket(url)
    this.ws = socket

    socket.addEventListener('open', () => {
      this.reconnectDelay = 1200
      this.opts.onStatusChange?.(true)
    })

    socket.addEventListener('message', event => {
      try {
        const parsed = JSON.parse(String(event.data)) as Record<string, unknown>
        if (parsed.type === 'presence' && Array.isArray(parsed.peers)) {
          this.peers = (parsed.peers as unknown[]).filter(
            (p): p is PeerPresence => Boolean(p && typeof p === 'object' && typeof (p as PeerPresence).userId === 'string' && typeof (p as PeerPresence).name === 'string'),
          )
          this.renderPresence()
        } else if (parsed.type === 'revision' && typeof parsed.revision === 'number') {
          this.opts.onRevision?.({
            revision: parsed.revision,
            updatedBy: String(parsed.updatedBy || 'Collaborator'),
            updatedById: String(parsed.updatedById || ''),
            updatedAt: String(parsed.updatedAt || ''),
          })
        } else if (parsed.type === 'chat' && parsed.message && typeof parsed.message === 'object') {
          const msg = parsed.message as Partial<CollabChatMessage>
          if (typeof msg.body === 'string' && typeof msg.userName === 'string') {
            this.opts.onChat?.(msg as CollabChatMessage)
          }
        }
      } catch {
        // Ignore malformed messages.
      }
    })

    socket.addEventListener('close', event => {
      this.ws = null
      this.opts.onStatusChange?.(false)
      if (event.code === 4003) {
        this.disposed = true
        this.peers = []
        this.renderPresence()
        this.opts.onRevoked?.()
        return
      }
      if (!this.disposed) {
        this.reconnectTimer = setTimeout(() => {
          this.reconnectDelay = Math.min(15000, Math.round(this.reconnectDelay * 1.6))
          this.connect()
        }, this.reconnectDelay)
      }
    })
  }

  sendPresence(update: { pageId?: string; selectedId?: string; cursor?: { x: number; y: number } | null }): void {
    if (update.pageId !== undefined) this.currentPageId = update.pageId
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    const nowMs = Date.now()
    if (update.cursor !== undefined && nowMs - this.lastCursorSent < 45) return
    this.lastCursorSent = nowMs
    try {
      this.ws.send(JSON.stringify({ type: 'presence', ...update }))
    } catch {
      // Socket closing; reconnect loop handles recovery.
    }
  }

  getPeers(): PeerPresence[] {
    return this.peers.slice()
  }

  private renderPresence(): void {
    const avatars = this.opts.avatarsContainer
    const overlay = this.opts.cursorOverlay
    avatars.replaceChildren()
    overlay.replaceChildren()

    // Deduplicate avatars by userId while preserving multiple-tab cursors.
    const seenUsers = new Map<string, PeerPresence>()
    for (const peer of this.peers) {
      if (!seenUsers.has(peer.userId)) seenUsers.set(peer.userId, peer)
    }

    for (const peer of seenUsers.values()) {
      const badge = element('span', initials(peer.name), 'collab-avatar')
      badge.style.background = peer.color
      const selfTag = peer.userId === this.opts.currentUserId ? ' (You)' : ''
      badge.title = `${peer.name}${selfTag} · ${peer.role}`
      badge.setAttribute('aria-label', `${peer.name}${selfTag}, ${peer.role}`)
      avatars.append(badge)
    }

    for (const peer of this.peers) {
      if (peer.userId === this.opts.currentUserId || !peer.cursor) continue
      if (this.currentPageId && peer.pageId && peer.pageId !== this.currentPageId) continue
      const marker = element('div', undefined, 'collab-cursor')
      marker.style.left = `${(peer.cursor.x * 100).toFixed(2)}%`
      marker.style.top = `${(peer.cursor.y * 100).toFixed(2)}%`
      const tag = element('span', peer.name, 'collab-cursor-label')
      tag.style.background = peer.color
      marker.append(tag)
      overlay.append(marker)
    }
  }

  dispose(): void {
    this.disposed = true
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    try { this.ws?.close(1000, 'Client closed') } catch { /* ignore */ }
    this.ws = null
    this.opts.avatarsContainer.replaceChildren()
    this.opts.cursorOverlay.replaceChildren()
  }
}
