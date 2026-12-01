import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { BUILTIN_CSS_PLUGINS, CssPluginManager, parseCssPluginFile, validateCssPlugin } from './css-plugins'
import { renderPage } from './site-export'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('custom CSS plugins', () => {
  it('validates plugin CSS and blocks, rejecting unsafe CSS and executable HTML', () => {
    expect(() => validateCssPlugin({ name: '', css: '.a{color:red}' })).toThrow()
    expect(() => validateCssPlugin({ name: 'Bad', css: '@import url(https://evil.example/a.css);' })).toThrow()
    expect(() => validateCssPlugin({ name: 'Bad2', css: '.a{background:url(javascript:alert(1))}' })).toThrow()
    expect(() => validateCssPlugin({ name: 'Bad3', css: '.a{} </style><script>x</script>' })).toThrow()
    expect(() => validateCssPlugin({
      name: 'XSS Block',
      css: '.ok{color:red}',
      blocks: [{ label: 'Bad', content: '<img src=x onerror="alert(1)">' }],
    })).toThrow()
  })

  it('imports both raw .css files and .likha-plugin.json manifests cleanly', () => {
    const rawCss = parseCssPluginFile('animate-lite.css', '.bounce { animation: bounce 1s infinite; }')
    expect(rawCss.name).toBe('animate lite')
    expect(rawCss.id).toBe('animate-lite')
    expect(rawCss.enabled).toBe(true)

    const manifest = parseCssPluginFile('glass.likha-plugin.json', JSON.stringify(BUILTIN_CSS_PLUGINS[0]))
    expect(manifest.id).toBe('likha-glassmorphism')
    expect(manifest.blocks).toHaveLength(1)
  })

  it('installs, toggles, mounts blocks, persists in project data, and exports active plugin CSS', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    const mgr = new CssPluginManager(editor)
    const glass = { ...BUILTIN_CSS_PLUGINS[0], enabled: true }
    mgr.install(glass)

    expect(mgr.list()).toHaveLength(1)
    expect(editor.Blocks.get('plugin-likha-glassmorphism-glass-card')).toBeDefined()

    const htmlWith = renderPage(editor, 0, 'Plugin site')
    expect(htmlWith).toContain('.likha-glass')

    mgr.toggle('likha-glassmorphism', false)
    expect(editor.Blocks.get('plugin-likha-glassmorphism-glass-card')).toBeFalsy()
    expect(renderPage(editor, 0, 'Plugin site')).not.toContain('.likha-glass')

    mgr.toggle('likha-glassmorphism', true)
    const saved = editor.getProjectData() as Record<string, unknown>
    expect(Array.isArray(saved.vibeCssPlugins)).toBe(true)

    mgr.remove('likha-glassmorphism')
    expect(mgr.list()).toHaveLength(0)

    editor.loadProjectData(saved)
    expect(mgr.list()).toHaveLength(1)
    expect(renderPage(editor, 0, 'Plugin site')).toContain('.likha-glass')
  })
})
