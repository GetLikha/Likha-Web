/**
 * @fileoverview Lightweight DOM utilities shared across Likha Web browser
 * entrypoints (`index.ts`, `dashboard.ts`, `admin.ts`, `signin.ts`).
 *
 * Uses `textContent` exclusively when creating elements to prevent accidental
 * HTML injection in UI chrome.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

/**
 * Looks up a required element by ID in the current document.
 * Throws a clear error if the expected shell markup is missing.
 */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing required UI element #${id}.`)
  return el as T
}

/**
 * Creates a DOM element with optional plain text content and CSS class name.
 */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  if (className) el.className = className
  return el
}

/**
 * Triggers a client-side file download from an in-memory Blob and revokes
 * the temporary object URL after 30 seconds.
 */
export function downloadBlob(filename: string, data: BlobPart, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([data], { type: mimeType }))
  const link = element('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
