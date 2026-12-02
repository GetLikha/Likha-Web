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
import type { CmsData } from './cms-data'
import { buildSearchIndex, SearchConfig, SearchablePageInput } from './shared/search-index'
import { formatPrice, StoreData } from './shared/store-data'
import { LIKHA_SEARCH_CSS, LIKHA_SEARCH_JS } from './search-runtime'
import { buildStoreRuntimeJs, LIKHA_STORE_CSS } from './store-runtime'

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
  let usesSearchRuntime = false
  let usesStoreRuntime = false
  const vibeSearch = (project as { vibeSearch?: SearchConfig }).vibeSearch
  const vibeStore = (project as { vibeStore?: StoreData }).vibeStore
  const vibeCms = (project as { vibeCms?: CmsData }).vibeCms
  const renderedHtmlPages: string[] = []
  const renderedPagesByFile: Array<{ filename: string; title: string; description?: string; html: string }> = []
  let storePageFile = 'index.html'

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
    const rawRendered = extractAssets(renderPage(editor, index, projectName, sharedCss))
    if (rawRendered.includes('data-likha-search-widget')) usesSearchRuntime = true
    if (rawRendered.includes('data-likha-store-grid')) storePageFile = filename
    if (
      (rawRendered.includes('data-likha-add-to-cart') || rawRendered.includes('data-likha-open-cart'))
      && vibeStore?.cartEnabled
    ) {
      usesStoreRuntime = true
    }
    renderedPagesByFile.push({
      filename,
      title: String(page.get('name') || projectName),
      description: typeof page.get('seoDescription') === 'string' ? String(page.get('seoDescription')) : undefined,
      html: rawRendered,
    })
  })

  if (vibeSearch?.enabled) usesSearchRuntime = true

  for (const entry of renderedPagesByFile) {
    let rendered = entry.html
    const extraCss: string[] = []
    const scripts: string[] = []

    if (htmlUsesInteractiveRuntime(rendered)) {
      usesMotionRuntime = true
      scripts.push('<script defer src="assets/likha-motion.js"></script>')
    }
    if (usesSearchRuntime && rendered.includes('data-likha-search-widget')) {
      extraCss.push(LIKHA_SEARCH_CSS)
      scripts.push('<script defer src="assets/likha-search.js"></script>')
    }
    if (usesStoreRuntime) {
      extraCss.push(LIKHA_STORE_CSS)
      scripts.push('<script defer src="assets/likha-store.js"></script>')
    }

    if (extraCss.length) {
      const styleClose = rendered.indexOf('</style>')
      if (styleClose !== -1) {
        rendered = `${rendered.slice(0, styleClose)}\n${extraCss.join('\n')}${rendered.slice(styleClose)}`
      }
    }
    if (scripts.length) {
      const bodyClose = rendered.lastIndexOf('</body>')
      if (bodyClose !== -1) {
        rendered = `${rendered.slice(0, bodyClose)}${scripts.join('')}${rendered.slice(bodyClose)}`
      }
    }
    renderedHtmlPages.push(rendered)
    files[entry.filename] = strToU8(rendered)
  }

  if (usesMotionRuntime) {
    files['assets/likha-motion.js'] = strToU8(LIKHA_MOTION_RUNTIME)
  }
  if (usesSearchRuntime) {
    const searchablePages: SearchablePageInput[] = renderedPagesByFile.map(p => ({
      file: p.filename,
      title: p.title,
      description: p.description,
      html: p.html,
    }))
    const searchableProducts = (vibeStore?.products ?? [])
      .filter(p => p.published)
      .map(p => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        sku: p.sku,
        category: p.category,
        priceFormatted: formatPrice(p.priceCents, vibeStore!.currency),
        description: p.description,
        tags: p.tags,
        variants: p.variants,
        pageFile: storePageFile,
      }))
    const index = buildSearchIndex({
      pages: searchablePages,
      cms: vibeCms,
      products: searchableProducts,
      includeInlineHashtags: vibeSearch?.includeInlineHashtags ?? true,
    })
    files['assets/search-index.json'] = strToU8(JSON.stringify(index))
    files['assets/likha-search.js'] = strToU8(LIKHA_SEARCH_JS)
  }
  if (usesStoreRuntime && vibeStore) {
    files['assets/likha-store.js'] = strToU8(buildStoreRuntimeJs(vibeStore))
  }

  const scriptPolicy = (usesMotionRuntime || usesSearchRuntime || usesStoreRuntime) ? '\'self\'' : '\'none\''
  const connectPolicy = usesSearchRuntime ? '\'self\'' : '\'none\''
  const embedOrigins = collectEmbedOrigins(renderedHtmlPages)
  const framePolicy = embedOrigins.length ? embedOrigins.join(' ') : '\'none\''
  files['_headers'] = strToU8(
    `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: default-src 'self'; script-src ${scriptPolicy}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; font-src 'self' data: https:; frame-src ${framePolicy}; connect-src ${connectPolicy}; object-src 'none'; base-uri 'none'; form-action 'self' https:; frame-ancestors 'self'\n`,
  )
  files['README.txt'] = strToU8(
    'Open index.html to view your site. Each page includes its CSS. Local images are included in assets/. Remote image URLs remain external dependencies. Only CMS entries included in the website generate public pages. Editable project data and drafts are deliberately excluded from this upload ZIP: use Export editable project in Likha Web to download a separate private backup. Forms need an external backend for submissions. The _headers file supplies a script-disabled Content Security Policy on hosts supporting that format; configure equivalent HTTP headers on other hosts. No Likha Web runtime is needed.\n',
  )
  return zipSync(files, { level: 6 })
}
