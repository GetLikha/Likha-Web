import { jest } from '@jest/globals'
import { CollabClient } from './collab-client'

class FakeWebSocket {
  static OPEN = 1
  readyState = 1
  sent: string[] = []
  private listeners = new Map<string, Array<(ev: unknown) => void>>()

  addEventListener(type: string, fn: (ev: unknown) => void) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  emit(type: string, ev: unknown = {}) {
    ;(this.listeners.get(type) ?? []).forEach(fn => fn(ev))
  }

  send(data: string) {
    this.sent.push(data)
  }

  close(code = 1000) {
    this.readyState = 3
    this.emit('close', { code })
  }
}

describe('CollabClient presence, cursors, revisions, and revocation', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('renders deduplicated avatars, ephemeral peer cursors, revision callbacks, and handles 4003 revocation', () => {
    document.body.innerHTML = '<div id="avatars"></div><div id="cursors"></div>'
    const fake = new FakeWebSocket()
    const onRevision = jest.fn()
    const onRevoked = jest.fn()
    const onChat = jest.fn()

    const client = new CollabClient({
      projectId: 'site-1',
      currentUserId: 'alice',
      avatarsContainer: document.getElementById('avatars')!,
      cursorOverlay: document.getElementById('cursors')!,
      onRevision,
      onRevoked,
      onChat,
      wsFactory: () => fake as unknown as WebSocket,
    })

    client.connect()
    fake.emit('open')

    fake.emit('message', {
      data: JSON.stringify({
        type: 'presence',
        peers: [
          { sessionId: 's1', userId: 'alice', name: 'Alice Smith', role: 'owner', color: '#0038a8', pageId: 'home', selectedId: '', cursor: { x: 0.1, y: 0.2 }, updatedAt: 1 },
          { sessionId: 's2', userId: 'bob', name: 'Bob Lee', role: 'editor', color: '#ce1126', pageId: 'home', selectedId: 'h1', cursor: { x: 0.5, y: 0.6 }, updatedAt: 2 },
        ],
      }),
    })

    expect(document.querySelectorAll('.collab-avatar')).toHaveLength(2)
    expect(document.querySelectorAll('.collab-cursor')).toHaveLength(1)
    expect(document.querySelector('.collab-cursor-label')?.textContent).toBe('Bob Lee')

    fake.emit('message', {
      data: JSON.stringify({ type: 'revision', revision: 4, updatedBy: 'Bob Lee', updatedById: 'bob', updatedAt: '2026-12-01T00:00:00Z' }),
    })
    expect(onRevision).toHaveBeenCalledWith(expect.objectContaining({ revision: 4, updatedBy: 'Bob Lee' }))

    fake.emit('message', {
      data: JSON.stringify({ type: 'chat', message: { id: 'm1', userId: 'bob', userName: 'Bob Lee', body: 'Hello!', createdAt: 100 } }),
    })
    expect(onChat).toHaveBeenCalledTimes(1)

    // Access revoked (4003) clears avatars/cursors and fires callback without reconnecting
    fake.close(4003)
    expect(onRevoked).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('.collab-avatar')).toHaveLength(0)
    expect(document.querySelectorAll('.collab-cursor')).toHaveLength(0)
    client.dispose()
  })
})
