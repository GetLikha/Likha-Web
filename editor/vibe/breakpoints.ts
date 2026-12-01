/**
 * @fileoverview Responsive viewport definitions and project-scoped custom
 * breakpoint manager (`vibeBreakpoints`).
 *
 * Keeps built-in Desktop/Tablet/Mobile/Reflow viewports immutable while
 * allowing up to 8 custom breakpoints synced with GrapesJS `DeviceManager`.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'

export interface CustomBreakpoint {
  id: string
  name: string
  width: number
  widthMedia: number
}

export const BUILTIN_DEVICES = [
  { id: 'desktop', name: 'Desktop', width: '1280px', widthMedia: '' },
  { id: 'tablet', name: 'Tablet', width: '768px', widthMedia: '991px' },
  { id: 'mobile', name: 'Mobile', width: '390px', widthMedia: '767px' },
  { id: 'reflow', name: 'Reflow', width: '320px', widthMedia: '375px' },
] as const

const BUILTIN_IDS = new Set<string>(BUILTIN_DEVICES.map(d => d.id))
const BUILTIN_NAMES = new Set<string>(BUILTIN_DEVICES.map(d => d.name.toLowerCase()))
export const MAX_CUSTOM_BREAKPOINTS = 8

export function validateBreakpoint(input: { name: string; width: number; widthMedia: number }, existing: CustomBreakpoint[] = []): CustomBreakpoint {
  const name = input.name.trim()
  if (!name || name.length > 32) throw new Error('Breakpoint name must be 1–32 characters.')
  const lower = name.toLowerCase()
  if (BUILTIN_NAMES.has(lower) || existing.some(b => b.name.toLowerCase() === lower)) {
    throw new Error('A breakpoint with that name already exists.')
  }
  const width = Number(input.width)
  const widthMedia = Number(input.widthMedia)
  if (!Number.isInteger(width) || width < 240 || width > 2560) {
    throw new Error('Preview width must be a whole number between 240 and 2560 px.')
  }
  if (!Number.isInteger(widthMedia) || widthMedia < 0 || widthMedia > 2560) {
    throw new Error('Media query max-width must be a whole number between 0 and 2560 px.')
  }
  if (existing.length >= MAX_CUSTOM_BREAKPOINTS) {
    throw new Error(`You can add up to ${MAX_CUSTOM_BREAKPOINTS} custom breakpoints per project.`)
  }
  const slug = lower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'custom'
  let id = `custom-${slug}`
  let suffix = 2
  while (BUILTIN_IDS.has(id) || existing.some(b => b.id === id)) id = `custom-${slug}-${suffix++}`
  return { id, name, width, widthMedia }
}

export function sanitizeBreakpoints(raw: unknown): CustomBreakpoint[] {
  if (!Array.isArray(raw)) return []
  const result: CustomBreakpoint[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    try {
      const valid = validateBreakpoint({
        name: String(record.name || ''),
        width: Number(record.width),
        widthMedia: Number(record.widthMedia),
      }, result)
      result.push(valid)
    } catch {
      // Ignore malformed entries during load rather than blocking project open.
    }
  }
  return result
}

export class BreakpointManager {
  private custom: CustomBreakpoint[] = []
  private editor: Editor

  constructor(editor: Editor) {
    this.editor = editor
    editor.on('project:get', ({ project }: { project: Record<string, unknown> }) => {
      if (this.custom.length) project.vibeBreakpoints = this.custom.map(b => ({ ...b }))
      else delete project.vibeBreakpoints
    })
    editor.on('project:load', ({ project }: { project: Record<string, unknown> }) => {
      this.custom = sanitizeBreakpoints(project.vibeBreakpoints)
      this.syncToEditor()
    })
  }

  list(): CustomBreakpoint[] {
    return this.custom.map(b => ({ ...b }))
  }

  add(input: { name: string; width: number; widthMedia: number }): CustomBreakpoint {
    const bp = validateBreakpoint(input, this.custom)
    this.custom.push(bp)
    this.syncToEditor()
    return bp
  }

  remove(id: string): boolean {
    const before = this.custom.length
    this.custom = this.custom.filter(b => b.id !== id)
    if (this.custom.length === before) return false
    if (this.editor.Devices.getSelected()?.id === id) {
      this.editor.Devices.select('desktop')
    }
    this.syncToEditor()
    return true
  }

  private syncToEditor() {
    const existing: string[] = this.editor.Devices.getAll().map((d: { id: string | number }) => String(d.id))
    for (const id of existing) {
      if (!BUILTIN_IDS.has(id) && !this.custom.some(b => b.id === id)) {
        this.editor.Devices.remove(id)
      }
    }
    for (const bp of this.custom) {
      if (!this.editor.Devices.get(bp.id)) {
        this.editor.Devices.add({
          id: bp.id,
          name: bp.name,
          width: `${bp.width}px`,
          widthMedia: bp.widthMedia > 0 ? `${bp.widthMedia}px` : '',
        })
      }
    }
  }
}

export function renderDeviceSelect(select: HTMLSelectElement, editor: Editor) {
  const selectedId = String(editor.Devices.getSelected()?.id || 'desktop')
  select.replaceChildren()
  editor.Devices.getAll().forEach((device: { id: string | number; getName: () => string; get: (k: string) => unknown }) => {
    const id = String(device.id)
    const name = device.getName()
    const width = String(device.get('width') || '').replace(/px$/, '')
    const opt = document.createElement('option')
    opt.value = id
    opt.textContent = width ? `${name} · ${width}` : name
    opt.selected = id === selectedId
    select.append(opt)
  })
}
