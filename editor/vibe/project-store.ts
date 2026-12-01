/**
 * @fileoverview Browser-local IndexedDB project repository (`ProjectStore`)
 * implementing expected-revision conflict detection and 20-version history.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'

export interface ProjectOverview { heading: string; excerpt: string; pages: number }
export interface ProjectListing {
  id: string
  name: string
  revision: number
  updatedAt: string
  summary?: ProjectOverview
}
export interface ProjectRecord extends ProjectListing { data: ProjectData }
export interface ProjectRepository {
  readonly kind: 'local' | 'cloud'
  readonly savedLabel: string
  readonly historyVersions: number
  list(): Promise<ProjectListing[]>
  get(id: string): Promise<ProjectRecord | undefined>
  history(id: string): Promise<ProjectListing[]>
  version(id: string, revision: number): Promise<ProjectRecord | undefined>
  save(record: ProjectRecord, expectedRevision: number): Promise<ProjectRecord>
  remove(id: string, expectedRevision: number): Promise<void>
  close(): Promise<void>
}
export class ConflictError extends Error {
  constructor() { super('This project changed in another tab. Export your edits before reopening it.'); this.name = 'ConflictError' }
}
export class ProjectStore {
  readonly kind = 'local' as const
  readonly savedLabel = 'Saved in this browser'
  readonly historyVersions = 20
  private db: Promise<IDBDatabase>
  constructor(name = 'silex-vibe-v1', factory: IDBFactory = indexedDB) {
    this.db = new Promise((resolve, reject) => {
      const request = factory.open(name, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', { keyPath: 'id' })
        request.result.createObjectStore('history', { keyPath: ['id', 'revision'] })
      }
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close()
        resolve(request.result)
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Close other Likha Web tabs to upgrade local storage.'))
    })
  }
  async list(): Promise<ProjectRecord[]> {
    return this.read('projects', store => store.getAll())
  }
  async get(id: string): Promise<ProjectRecord | undefined> {
    return this.read('projects', store => store.get(id))
  }
  async history(id: string): Promise<ProjectRecord[]> {
    const records = await this.read<ProjectRecord[]>('history', store => store.getAll(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])))
    return records.sort((a, b) => b.revision - a.revision)
  }
  async version(id: string, revision: number): Promise<ProjectRecord | undefined> {
    return this.read('history', store => store.get([id, revision]))
  }
  private async read<T>(name: string, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, 'readonly')
      const request = run(tx.objectStore(name))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error || new Error('Local storage could not be read.'))
      tx.onerror = () => reject(tx.error)
    })
  }
  async save(record: ProjectRecord, expectedRevision: number): Promise<ProjectRecord> {
    const db = await this.db
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['projects', 'history'], 'readwrite')
      const projects = tx.objectStore('projects')
      const history = tx.objectStore('history')
      const request = projects.get(record.id)
      let conflict = false
      const saved = { ...record, revision: expectedRevision + 1, updatedAt: new Date().toISOString() }
      request.onsuccess = () => {
        const current = request.result as ProjectRecord | undefined
        if ((current?.revision ?? 0) !== expectedRevision) { conflict = true; tx.abort(); return }
        projects.put(saved)
        history.put(saved)
        // Keep twenty immutable recovery snapshots, in the same atomic transaction.
        const keys = history.getAllKeys(IDBKeyRange.bound([record.id, 0], [record.id, Math.max(0, saved.revision - 20)]))
        keys.onsuccess = () => keys.result.forEach(key => history.delete(key))
      }
      tx.oncomplete = () => resolve(saved)
      tx.onabort = () => reject(conflict ? new ConflictError() : tx.error || new Error('Saving failed. Export your edits now.'))
      tx.onerror = () => reject(tx.error || new Error('Local storage is full or unavailable. Export your edits now.'))
    })
  }
  async remove(id: string, expectedRevision: number): Promise<void> {
    const db = await this.db
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['projects', 'history'], 'readwrite')
      const projects = tx.objectStore('projects')
      let conflict = false
      const current = projects.get(id)
      current.onsuccess = () => {
        if (current.result?.revision !== expectedRevision) { conflict = true; tx.abort(); return }
        projects.delete(id)
        tx.objectStore('history').delete(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]))
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(conflict ? new ConflictError() : tx.error)
      tx.onerror = () => reject(tx.error)
    })
  }
  async close() { (await this.db).close() }
}
