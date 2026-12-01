import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { BUILTIN_DEVICES, BreakpointManager, renderDeviceSelect, validateBreakpoint } from './breakpoints'

let editor: Editor
function create() {
  editor = grapesjs.init({
    headless: true,
    storageManager: false,
    telemetry: false,
    deviceManager: { devices: BUILTIN_DEVICES.map(d => ({ ...d })) },
  })
  return editor
}

afterEach(() => { editor?.destroy() })

describe('custom breakpoints', () => {
  it('validates breakpoint names and numeric ranges', () => {
    expect(() => validateBreakpoint({ name: '', width: 1024, widthMedia: 1024 })).toThrow()
    expect(() => validateBreakpoint({ name: 'Desktop', width: 1440, widthMedia: 0 })).toThrow()
    expect(() => validateBreakpoint({ name: 'Tiny', width: 100, widthMedia: 100 })).toThrow()
    expect(() => validateBreakpoint({ name: 'Huge', width: 5000, widthMedia: 0 })).toThrow()
    expect(() => validateBreakpoint({ name: 'Bad', width: Number.NaN, widthMedia: 0 })).toThrow()
    const bp = validateBreakpoint({ name: 'Laptop', width: 1024, widthMedia: 1024 })
    expect(bp.id).toBe('custom-laptop')
  })

  it('persists custom breakpoints in project data and syncs with editor devices and select UI', () => {
    const ed = create()
    const mgr = new BreakpointManager(ed)
    const bp = mgr.add({ name: 'Laptop', width: 1024, widthMedia: 1024 })
    expect(ed.Devices.get(bp.id)).toBeDefined()

    const select = document.createElement('select')
    renderDeviceSelect(select, ed)
    expect(Array.from(select.options).map(o => o.value)).toContain('Laptop')

    const saved = ed.getProjectData() as Record<string, unknown>
    expect(saved.vibeBreakpoints).toHaveLength(1)

    mgr.remove(bp.id)
    expect(ed.Devices.get(bp.id)).toBeFalsy()

    ed.loadProjectData(saved)
    expect(mgr.list()).toHaveLength(1)
    expect(ed.Devices.get(bp.id)).toBeDefined()
  })
})
