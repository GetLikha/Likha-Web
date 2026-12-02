/**
 * @fileoverview Cloudflare Worker environment bindings (`Env`), structured
 * `HttpError`, hardened JSON response builder, and streaming request-body
 * parser with strict byte caps.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { LikhaErrorCode } from '../../editor/vibe/shared/error-codes'
export interface Env {
  DB: D1Database
  ASSETS?: Fetcher
  COLLAB_ROOM?: DurableObjectNamespace
  APP_ORIGIN: string
  ENVIRONMENT?: string
  AUTH_SECRET: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  BREVO_API_KEY?: string
  EMAIL_FROM?: string
  BOOTSTRAP_ADMIN_EMAIL?: string
  REGISTRATION_MODE?: 'invite' | 'public' | 'disabled'
  SIGNIN_DISABLED?: string
  MAX_USERS?: string
  MAX_SITES_PER_USER?: string
  MAX_STORAGE_BYTES?: string
  EMAIL_DAILY_LIMIT?: string
  ENABLE_PLUGIN_MARKETPLACE?: string
  ENABLE_COLLABORATION?: string
  ENABLE_ORGANIZATIONS?: string
  ENABLE_DIRECT_PUBLISHING?: string
}
export interface UserRow { id: string; email: string; name: string; role: 'admin' | 'user'; status: 'approved' | 'blocked'; created_at: number }
export interface Authenticated { user: UserRow; token: string; csrf: string; authenticatedAt: number }
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public errorCode?: LikhaErrorCode,
  ) {
    super(message)
  }
}
export const now = () => Math.floor(Date.now() / 1000)
export function limit(value: string | undefined, fallback: number, maximum: number) {
  const parsed = Number(value ?? fallback)
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback
}
export function json(value: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers(extra)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Content-Security-Policy', 'default-src \'none\'; frame-ancestors \'none\'')
  headers.set('Referrer-Policy', 'no-referrer')
  return new Response(JSON.stringify(value), { status, headers })
}
export async function body(request: Request, maxBytes = 16384): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Send JSON with Content-Type application/json.')
  if (Number(request.headers.get('content-length') || 0) > maxBytes) throw new HttpError(413, 'Request exceeds this operation’s size limit.')
  const reader = request.body?.getReader()
  if (!reader) throw new HttpError(400, 'A request body is required.')
  const chunks: Uint8Array[] = []; let size = 0
  try {
    for (;;) {
      const result = await reader.read()
      if (result.done) break
      size += result.value.byteLength
      if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, 'Request exceeds this operation’s size limit.') }
      chunks.push(result.value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(size); let offset = 0
  chunks.forEach(chunk => { bytes.set(chunk, offset); offset += chunk.byteLength })
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return parsed as Record<string, unknown>
  } catch { throw new HttpError(400, 'Invalid JSON object.') }
}
export function email(value: unknown): string {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())) throw new HttpError(400, 'Enter a valid email address.')
  return value.trim().toLowerCase()
}
export function identifier(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(value)) throw new HttpError(400, 'Invalid identifier.')
  return value
}
