/**
 * @fileoverview Asset usage scanner and validated HTTPS remote image helper.
 *
 * Scans GrapesJS pages, CSS rules, and CMS entries before asset deletion so
 * users are warned when an image is actively referenced.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Component, CssRule, Editor } from 'grapesjs'
import { safeUrl } from './project-format'

export interface AssetUsage {
  count: number
  pages: string[]
  cssRules: number
  cmsEntries: number
}

function componentUsesAsset(component: Component, src: string): number {
  let hits = 0
  if (component.get('src') === src) hits++
  const attrs = component.getAttributes()
  if (attrs.src === src || attrs.poster === src) hits++
  const style = component.getStyle()
  if (typeof style['background-image'] === 'string' && style['background-image'].includes(src)) hits++
  if (typeof style.background === 'string' && style.background.includes(src)) hits++
  component.components().forEach((child: Component) => { hits += componentUsesAsset(child, src) })
  return hits
}

export function findAssetUsage(editor: Editor, src: string): AssetUsage {
  const pages: string[] = []
  let componentHits = 0
  editor.Pages.getAll().forEach(page => {
    const main = page.getMainComponent()
    if (!main) return
    const hits = componentUsesAsset(main, src)
    if (hits > 0) {
      componentHits += hits
      pages.push(page.getName() || page.getId())
    }
  })

  let cssRules = 0
  editor.Css.getAll().forEach((rule: CssRule) => {
    const style = rule.getStyle()
    if ((typeof style['background-image'] === 'string' && style['background-image'].includes(src)) ||
        (typeof style.background === 'string' && style.background.includes(src))) {
      cssRules++
    }
  })

  let cmsEntries = 0
  const project = editor.getProjectData() as { vibeCms?: { collections?: Array<{ entries?: Array<{ image?: string }> }> } }
  for (const collection of project.vibeCms?.collections || []) {
    for (const entry of collection.entries || []) {
      if (entry.image === src) cmsEntries++
    }
  }

  return {
    count: componentHits + cssRules + cmsEntries,
    pages,
    cssRules,
    cmsEntries,
  }
}

export const MAX_UPLOAD_IMAGE_BYTES = 1024 * 1024
export const MAX_UPLOAD_MEGAPIXELS = 24_000_000
export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const

const EXTENSION_MIME_MAP: Record<string, (typeof ALLOWED_IMAGE_MIME_TYPES)[number]> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

export interface UploadedImageAsset {
  type: 'image'
  src: string
  name: string
}

export interface UploadAssetOptions {
  onChanged?: () => void
  onError?: (error: unknown) => void
  onAdded?: (assets: UploadedImageAsset[]) => void
  decodeImage?: (src: string) => Promise<{ width: number; height: number }>
}

/**
 * Infers a supported raster image MIME type from `file.type` (normalizing
 * `image/jpg`) or from the filename extension when the OS omits MIME metadata
 * during drag-and-drop.
 */
export function inferImageMimeType(file: Pick<File, 'type' | 'name'>): string | null {
  const rawType = (file.type || '').trim().toLowerCase()
  const normalized = rawType === 'image/jpg' ? 'image/jpeg' : rawType
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalized)) return normalized
  if (rawType) return null
  const name = (file.name || '').trim().toLowerCase()
  const dot = name.lastIndexOf('.')
  if (dot < 0) return null
  return EXTENSION_MIME_MAP[name.slice(dot)] ?? null
}

/**
 * Extracts `File[]` from either a `DragEvent` (`dataTransfer.files`) or a
 * `<input type="file">` change event (`target.files`).
 */
export function extractUploadFiles(event: Event | DragEvent | { dataTransfer?: { files?: FileList | File[] }; target?: { files?: FileList | File[] } | null }): File[] {
  const dtFiles = 'dataTransfer' in event ? event.dataTransfer?.files : undefined
  if (dtFiles && dtFiles.length) return Array.from(dtFiles)
  const target = 'target' in event ? (event.target as { files?: FileList | File[] } | null) : null
  if (target?.files && target.files.length) return Array.from(target.files)
  return []
}

async function defaultDecodeImage(src: string): Promise<{ width: number; height: number }> {
  if (typeof Image === 'undefined') return { width: 1, height: 1 }
  const img = new Image()
  img.src = src
  if (typeof img.decode === 'function') {
    await img.decode().catch(() => { throw new Error('The selected file is not a valid image.') })
  }
  return { width: img.naturalWidth || 0, height: img.naturalHeight || 0 }
}

/**
 * Validates size, MIME type, base64 data URI safety, and pixel dimensions for
 * a single uploaded raster image file.
 */
export async function readValidatedImageFile(
  file: File,
  decodeImage: (src: string) => Promise<{ width: number; height: number }> = defaultDecodeImage,
): Promise<UploadedImageAsset> {
  const mime = inferImageMimeType(file)
  if (!mime || file.size <= 0 || file.size > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('Use a PNG, JPEG, WebP or GIF smaller than 1 MiB.')
  }
  let src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read this image.'))
    reader.readAsDataURL(file)
  })
  // Normalize empty/octet-stream MIME prefixes from OS drag-and-drop to the validated raster MIME type.
  if (src.startsWith('data:application/octet-stream;base64,') || src.startsWith('data:;base64,')) {
    src = `data:${mime};base64,${src.slice(src.indexOf(';base64,') + 8)}`
  }
  if (!safeUrl(src)) {
    throw new Error('Use a PNG, JPEG, WebP or GIF smaller than 1 MiB.')
  }
  const dims = await decodeImage(src)
  if (dims.width * dims.height > MAX_UPLOAD_MEGAPIXELS) {
    throw new Error('Image exceeds the 24 megapixel limit. Resize it before uploading.')
  }
  const cleanName = (file.name || 'image').trim().slice(0, 80) || 'image'
  return { type: 'image', src, name: cleanName }
}

/**
 * Validates and adds one or more uploaded raster images to `editor.Assets`,
 * notifying callers on change/completion and reporting errors cleanly.
 */
export async function uploadImageAssets(
  editor: Editor,
  files: FileList | File[],
  options: UploadAssetOptions = {},
): Promise<UploadedImageAsset[]> {
  const list = Array.from(files)
  const added: UploadedImageAsset[] = []
  try {
    for (const file of list) {
      const asset = await readValidatedImageFile(file, options.decodeImage)
      editor.Assets.add({ type: asset.type, src: asset.src, name: asset.name }, { at: 0 })
      added.push(asset)
    }
    if (added.length) {
      options.onAdded?.(added)
      options.onChanged?.()
    }
  } catch (error) {
    if (added.length) {
      options.onAdded?.(added)
      options.onChanged?.()
    }
    if (options.onError) options.onError(error)
    else throw error
  }
  return added
}

export function addRemoteImageAsset(editor: Editor, rawUrl: string, rawName = ''): string {
  const url = rawUrl.trim()
  if (!url || !safeUrl(url)) throw new Error('Enter a valid HTTPS image URL.')
  let parsed: URL
  try { parsed = new URL(url) } catch { throw new Error('Enter a valid HTTPS image URL.') }
  if (parsed.protocol !== 'https:') throw new Error('Remote images must use HTTPS.')
  const name = rawName.trim().slice(0, 80) || parsed.pathname.split('/').filter(Boolean).pop()?.slice(0, 80) || parsed.hostname
  editor.Assets.add({ src: url, name })
  return url
}

export function formatAssetUsageSummary(usage: AssetUsage): string {
  if (!usage.count) return 'Unused'
  const parts: string[] = []
  if (usage.pages.length) parts.push(`${usage.pages.length} ${usage.pages.length === 1 ? 'page' : 'pages'}`)
  if (usage.cssRules) parts.push(`${usage.cssRules} ${usage.cssRules === 1 ? 'style' : 'styles'}`)
  if (usage.cmsEntries) parts.push(`${usage.cmsEntries} CMS ${usage.cmsEntries === 1 ? 'entry' : 'entries'}`)
  return `Used in ${parts.join(', ')}`
}
