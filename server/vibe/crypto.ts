/**
 * @fileoverview Cryptographic primitives, signed cookie helpers, and strict
 * `APP_ORIGIN` validation for the Cloudflare Worker.
 *
 * Uses Web Crypto (`SHA-256`, `HMAC-SHA-256`, `AES-GCM` with AAD) and
 * constant-time comparison ({@link same}) so secrets and session cookies are
 * never exposed or vulnerable to timing side-channels.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { Env, HttpError } from './types'
import { hasControlChars } from '../../editor/vibe/shared/security'
const encoder = new TextEncoder()
export function base64url(bytes: Uint8Array): string {
  // Encode in 32 KiB chunks to prevent call-stack overflow DoS on large buffers.
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}
export function randomToken(bytes = 32): string { return base64url(crypto.getRandomValues(new Uint8Array(bytes))) }
export async function hash(value: string): Promise<string> { return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))) }
export function same(a: string, b: string): boolean {
  let mismatch = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return mismatch === 0
}
export function authConfigured(env: Env): boolean {
  return !!env.AUTH_SECRET && env.AUTH_SECRET.length >= 43 && new Set(env.AUTH_SECRET).size >= 12 && !/^(GENERATE|YOUR_|CHANGE|SET_|EXAMPLE|REPLACE|TODO)/i.test(env.AUTH_SECRET)
}
function secret(env: Env) {
  if (!authConfigured(env)) throw new HttpError(503, 'Authentication is not configured. The operator must generate a new strong AUTH_SECRET.')
  return encoder.encode(env.AUTH_SECRET)
}
export async function mac(env: Env, value: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secret(env), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value))))
}
export async function seal(env: Env, value: string, purpose: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', secret(env)), 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) }, key, encoder.encode(value))
  return `${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`
}
export async function unseal(env: Env, value: string, purpose: string): Promise<string> {
  if (typeof value !== 'string') throw new HttpError(400, 'Invalid encrypted token.')
  const parts = value.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new HttpError(400, 'Invalid encrypted token format.')
  }
  const decode = (text: string) => {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/')
    return Uint8Array.from(atob(padded), character => character.charCodeAt(0))
  }
  try {
    const iv = decode(parts[0])
    const cipher = decode(parts[1])
    if (iv.byteLength !== 12 || cipher.byteLength < 16) {
      throw new Error('Malformed AES-GCM payload')
    }
    const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', secret(env)), 'AES-GCM', false, ['decrypt'])
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) }, key, cipher))
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, 'Invalid or corrupted encrypted token.')
  }
}
export function origin(env: Env): string {
  let url: URL
  try { url = new URL(env.APP_ORIGIN) } catch { throw new HttpError(503, 'APP_ORIGIN must be configured.') }
  const local = env.ENVIRONMENT === 'development' && ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.origin !== env.APP_ORIGIN || (url.protocol !== 'https:' && !local)) throw new HttpError(503, 'Configure an exact HTTPS APP_ORIGIN.')
  return url.origin
}
export function cookieName(env: Env, kind = 'session') { return `${origin(env).startsWith('https:') ? '__Host-' : ''}vibe-${kind}` }
export function cookie(env: Env, kind: string, value: string, maxAge: number): string {
  return `${cookieName(env, kind)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${origin(env).startsWith('https:') ? '; Secure' : ''}`
}
export function readCookie(request: Request, env: Env, kind: string): string {
  const name = cookieName(env, kind)
  const raw = (request.headers.get('cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1) || ''
  if (!raw || raw.length > 512 || hasControlChars(raw) || /\s/.test(raw)) return ''
  return raw
}
