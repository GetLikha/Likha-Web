import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { projectSummary, filterProjects, projectName } from './dashboard-data'
import { templateCatalog, createTemplate, baseCss, isTemplateId } from './templates'
import { validateProject } from './project-format'
import type { ProjectRecord } from './project-store'
const record = (name: string, updatedAt = '2026-11-29T00:00:00Z'): ProjectRecord => ({ id: name, name, updatedAt, revision: 1, data: { pages: [{ id: 'home', component: '<nav>Studio</nav><main><h1>My work</h1><p>Something useful</p></main>' }] } })
let editor: Editor | undefined
afterEach(() => { editor?.destroy(); editor = undefined })
describe('site dashboard data and starters', () => {
  it('filters without mutating the stored order, including Unicode names and empty search', () => {
    const projects = [record('Zebra'), record('Été'), record('Apple', '2026-11-28T00:00:00Z')]
    expect(filterProjects(projects, ' été ', 'recent').map(item => item.name)).toEqual(['Été'])
    expect(filterProjects(projects, '', 'oldest')[0].name).toBe('Apple')
    expect(filterProjects(projects, 'missing', 'name')).toEqual([])
    expect(projects[0].name).toBe('Zebra')
  })
  it('extracts bounded text-only summaries without inserting or executing project markup', () => {
    const project = record('Untrusted')
    project.data.pages![0].component = '<script>privateCode()</script><h1 onclick="bad()">Real heading</h1><p><img src="https://invalid.example/tracker">Text</p>'
    const summary = projectSummary(project)
    expect(summary.heading).toBe('Real heading')
    expect(summary.excerpt).toBe('Text')
    expect(summary.heading).not.toContain('privateCode')
    expect(document.querySelector('img')).toBeNull()
    expect(summary.pages).toBe(1)
  })
  it('reads actual saved GrapesJS component trees as well as starter HTML', () => {
    const project = record('Saved project')
    project.data.pages = [{ id: 'home', frames: [{ component: { type: 'wrapper', components: [{ type: 'text', content: 'A saved headline' }, { type: 'text', content: 'A saved paragraph' }] } }] }]
    expect(projectSummary(project)).toEqual({ heading: 'A saved headline', excerpt: 'A saved paragraph', pages: 1 })
  })
  it('rejects invalid names while preserving literal text rather than treating it as HTML', () => {
    expect(() => projectName('  ')).toThrow()
    expect(() => projectName('x'.repeat(121))).toThrow()
    expect(projectName(' <b>My site</b> ')).toBe('<b>My site</b>')
  })
  it('loads every original starter in the real engine and exports editable responsive content', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    for (const template of templateCatalog) {
      const data = createTemplate(template.id, editor.Parser.parseCss(baseCss))
      validateProject(data)
      editor.loadProjectData(data)
      expect(editor.getHtml()).toContain('<h1')
      if (template.id !== 'blank') expect(editor.getCss()).toContain('@media')
      expect(editor.Pages.getAll()).toHaveLength(1)
    }
    expect(isTemplateId('portfolio')).toBe(true)
    expect(isTemplateId('unknown')).toBe(false)
  })
})
