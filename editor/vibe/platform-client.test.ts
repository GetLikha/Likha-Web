import { afterEach, expect, it } from '@jest/globals'
import { openRepository } from './platform-client'
import { ConflictError } from './project-store'
const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })
it('uses authenticated cloud storage, acknowledges an exact retried save, and refuses a different concurrent version', async () => {
  const data = { pages: [{ id: 'home', component: '<h1>Hello</h1>' }] }
  let remote = { id: 'site', name: 'My site', revision: 2, updatedAt: '2026-11-29T00:00:00Z', data }
  const requests: Array<{ path: string; options?: RequestInit }> = []
  const response = (value: unknown, status = 200) => ({ ok: status < 400, status, headers: { get: () => 'application/json' }, json: async () => value }) as Response
  globalThis.fetch = (async (path, options) => {
    requests.push({ path: String(path), options })
    if (path === '/api/config') return response({ mode: 'cloud', emailEnabled: true, googleEnabled: false })
    if (path === '/api/session') return response({ user: { id: 'account', name: 'Owner', email: 'owner@example.com', role: 'user' }, csrf: 'test-csrf-token' })
    if (options?.method === 'PUT') return response({ error: 'The site changed.' }, 409)
    return response({ project: remote })
  }) as typeof fetch
  const store = await openRepository()
  expect(store.kind).toBe('cloud')
  const saved = await store.save({ ...remote, revision: 1 }, 1)
  expect(saved.revision).toBe(2)
  const mutation = requests.find(request => request.options?.method === 'PUT')!
  expect(mutation.options!.credentials).toBe('same-origin')
  expect(mutation.options!.headers).toMatchObject({ 'X-Vibe-Csrf': 'test-csrf-token', 'X-Vibe-Account': 'account' })
  remote = { ...remote, data: { pages: [{ id: 'home', component: '<h1>Another writer</h1>' }] } }
  await expect(store.save({ ...saved, revision: 1 }, 1)).rejects.toBeInstanceOf(ConflictError)
})
