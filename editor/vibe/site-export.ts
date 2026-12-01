// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { htmlDocument, MAX_PROJECT_BYTES, pageFilename, validateProject } from './project-format'
import { buildTokensCss, sanitizeTokens } from './design-tokens'
import { INTERACTIONS_CSS, htmlUsesInteractions } from './interactions'
import { validateCustomCss } from './custom-css'

export function renderPage(editor: Editor, index: number, projectName: string): string {
  const page = editor.Pages.getAll()[index]
  if (!page) throw new Error('Page not found.')
  const component = page.getMainComponent()
  const html = editor.getHtml({ component })
  const project = editor.getProjectData() as { vibeTokens?: unknown; vibeCustomCss?: unknown }
  const tokensCss = project.vibeTokens ? buildTokensCss(sanitizeTokens(project.vibeTokens)) : ''
  const interactionsCss = htmlUsesInteractions(html) ? INTERACTIONS_CSS : ''
  let customCss = ''
  if (typeof project.vibeCustomCss === 'string' && project.vibeCustomCss.trim()) {
    try { customCss = validateCustomCss(project.vibeCustomCss) } catch { customCss = '' }
  }
  const combinedCss = [tokensCss, editor.getCss({ component }) || '', interactionsCss, customCss].filter(Boolean).join('\n')
  return htmlDocument(
    String(page.get('seoTitle') || page.getName() || projectName),
    html,
    combinedCss,
    {
      description: typeof page.get('seoDescription') === 'string' ? String(page.get('seoDescription')) : undefined,
      noindex: Boolean(page.get('seoNoindex')),
    },
  )
}
export async function buildSiteArchive(editor: Editor, projectName: string): Promise<Uint8Array> {
  const project = editor.getProjectData()
  validateProject(project)
  if (new Blob([JSON.stringify(project)]).size > MAX_PROJECT_BYTES) throw new Error('Project exceeds the 8 MiB export limit. Export editable JSON and reduce image sizes.')
  const { zipSync, strToU8 } = await import('fflate')
  const files: Record<string, Uint8Array> = {}
  const assets = new Map<string, string>()
  const extractAssets = (source: string) => source.replace(/data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+/gi, uri => {
    let path = assets.get(uri)
    if (!path) {
      const [, ext, payload] = uri.match(/^data:image\/(\w+);base64,(.*)$/i)!
      path = `assets/image-${assets.size + 1}.${ext}`
      files[path] = Uint8Array.from(atob(payload), character => character.charCodeAt(0))
      assets.set(uri, path)
    }
    return path
  })
  editor.Pages.getAll().forEach((page, index) => {
    const filename = pageFilename(page.getId(), index, typeof page.get('slug') === 'string' ? String(page.get('slug')) : undefined, Boolean(page.get('is404')))
    if (files[filename]) throw new Error('Two page filenames collide. Change the duplicate page slug or ID before exporting.')
    files[filename] = strToU8(extractAssets(renderPage(editor, index, projectName)))
  })
  files['_headers'] = strToU8('/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: default-src \'self\'; script-src \'none\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: https:; media-src \'self\' https:; font-src \'self\' data: https:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'self\' https:; frame-ancestors \'self\'\n')
  files['README.txt'] = strToU8('Open index.html to view your site. Each page includes its CSS. Local images are included in assets/. Remote image URLs remain external dependencies. Only CMS entries included in the website generate public pages. Editable project data and drafts are deliberately excluded from this upload ZIP: use Export editable project in Likha Web to download a separate private backup. Forms need an external backend for submissions. The _headers file supplies a script-disabled Content Security Policy on hosts supporting that format; configure equivalent HTTP headers on other hosts. No Likha Web runtime is needed.\n')
  return zipSync(files, { level: 6 })
}
