/**
 * @fileoverview Static HTML page rendering and standalone `.zip` site export.
 *
 * Produces zero-runtime static websites with extracted local `assets/`,
 * optional `assets/likha-motion.js` when interactive motion attributes are
 * present, and a strict `_headers` CSP configuration. Private project backups
 * and CMS drafts are deliberately excluded from public site archives.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { htmlDocument, MAX_PROJECT_BYTES, pageFilename, validateProject } from './project-format'
import { buildTokensCss, sanitizeTokens } from './design-tokens'
import { INTERACTIONS_CSS, LIKHA_MOTION_RUNTIME, htmlUsesInteractions, htmlUsesInteractiveRuntime } from './interactions'
import { validateCustomCss } from './custom-css'
import { buildActivePluginsCss, sanitizeCssPlugins } from './css-plugins'
import { collectEmbedOrigins } from './custom-html'

interface SharedProjectCss {
  tokensCss: string
  pluginsCss: string
  customCss: string
}

/**
 * Extracts and validates project-wide CSS layers (design tokens, active CSS
 * plugins, and custom CSS) once so multi-page exports do not re-serialize the
 * full GrapesJS project on every page.
 */
function extractSharedProjectCss(project: {
  vibeTokens?: unknown
  vibeCustomCss?: unknown
  vibeCssPlugins?: unknown
}): SharedProjectCss {
  const tokensCss = project.vibeTokens ? buildTokensCss(sanitizeTokens(project.vibeTokens)) : ''
  const pluginsCss = project.vibeCssPlugins ? buildActivePluginsCss(sanitizeCssPlugins(project.vibeCssPlugins)) : ''
  let customCss = ''
  if (typeof project.vibeCustomCss === 'string' && project.vibeCustomCss.trim()) {
    try {
      customCss = validateCustomCss(project.vibeCustomCss)
    } catch {
      customCss = ''
    }
  }
  return { tokensCss, pluginsCss, customCss }
}

/**
 * Renders a single page from the active GrapesJS editor into a standalone HTML
 * document string including its CSS, SEO metadata, and active project styles.
 *
 * @param editor - Active GrapesJS editor instance.
 * @param index - Zero-based index of the page to render.
 * @param projectName - Fallback document `<title>` when page SEO title/name is empty.
 * @param precomputedCss - Optional precomputed project CSS to avoid redundant serialization in loops.
 */
export function renderPage(
  editor: Editor,
  index: number,
  projectName: string,
  precomputedCss?: SharedProjectCss,
): string {
  const page = editor.Pages.getAll()[index]
  if (!page) throw new Error('Page not found.')
  const component = page.getMainComponent()
  const html = editor.getHtml({ component })
  const shared = precomputedCss ?? extractSharedProjectCss(
    editor.getProjectData() as { vibeTokens?: unknown; vibeCustomCss?: unknown; vibeCssPlugins?: unknown },
  )
  const interactionsCss = htmlUsesInteractions(html) ? INTERACTIONS_CSS : ''
  const combinedCss = [
    shared.tokensCss,
    shared.pluginsCss,
    editor.getCss({ component }) || '',
    interactionsCss,
    shared.customCss,
  ].filter(Boolean).join('\n')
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

/**
 * Builds a compressed `.zip` archive of all pages, extracted base64 assets,
 * optional motion runtime, `_headers` CSP rules, and `README.txt`.
 */
export async function buildSiteArchive(editor: Editor, projectName: string): Promise<Uint8Array> {
  const project = editor.getProjectData()
  validateProject(project)
  if (new Blob([JSON.stringify(project)]).size > MAX_PROJECT_BYTES) {
    throw new Error('Project exceeds the 8 MiB export limit. Export editable JSON and reduce image sizes.')
  }
  const sharedCss = extractSharedProjectCss(
    project as { vibeTokens?: unknown; vibeCustomCss?: unknown; vibeCssPlugins?: unknown },
  )
  const { zipSync, strToU8 } = await import('fflate')
  const files: Record<string, Uint8Array> = {}
  const assets = new Map<string, string>()
  const extractAssets = (source: string) => source.replace(/data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+/gi, uri => {
    let path = assets.get(uri)
    if (!path) {
      const [, ext, payload] = uri.match(/^data:image\/(\w+);base64,(.*)$/i)!
      try {
        const decoded = Uint8Array.from(atob(payload), character => character.charCodeAt(0))
        path = `assets/image-${assets.size + 1}.${ext}`
        files[path] = decoded
        assets.set(uri, path)
      } catch {
        return ''
      }
    }
    return path
  })

  let usesMotionRuntime = false
  const renderedHtmlPages: string[] = []
  editor.Pages.getAll().forEach((page, index) => {
    const filename = pageFilename(
      page.getId(),
      index,
      typeof page.get('slug') === 'string' ? String(page.get('slug')) : undefined,
      Boolean(page.get('is404')),
    )
    if (files[filename]) {
      throw new Error('Two page filenames collide. Change the duplicate page slug or ID before exporting.')
    }
    let rendered = extractAssets(renderPage(editor, index, projectName, sharedCss))
    if (htmlUsesInteractiveRuntime(rendered)) {
      usesMotionRuntime = true
      const bodyClose = rendered.lastIndexOf('</body>')
      if (bodyClose !== -1) {
        rendered = `${rendered.slice(0, bodyClose)}<script defer src="assets/likha-motion.js"></script>${rendered.slice(bodyClose)}`
      }
    }
    renderedHtmlPages.push(rendered)
    files[filename] = strToU8(rendered)
  })

  if (usesMotionRuntime) {
    files['assets/likha-motion.js'] = strToU8(LIKHA_MOTION_RUNTIME)
  }
  const scriptPolicy = usesMotionRuntime ? '\'self\'' : '\'none\''
  const embedOrigins = collectEmbedOrigins(renderedHtmlPages)
  const framePolicy = embedOrigins.length ? embedOrigins.join(' ') : '\'none\''
  files['_headers'] = strToU8(
    `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: default-src 'self'; script-src ${scriptPolicy}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; font-src 'self' data: https:; frame-src ${framePolicy}; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self' https:; frame-ancestors 'self'\n`,
  )
  files['README.txt'] = strToU8(
    'Open index.html to view your site. Each page includes its CSS. Local images are included in assets/. Remote image URLs remain external dependencies. Only CMS entries included in the website generate public pages. Editable project data and drafts are deliberately excluded from this upload ZIP: use Export editable project in Likha Web to download a separate private backup. Forms need an external backend for submissions. The _headers file supplies a script-disabled Content Security Policy on hosts supporting that format; configure equivalent HTTP headers on other hosts. No Likha Web runtime is needed.\n',
  )
  return zipSync(files, { level: 6 })
}
