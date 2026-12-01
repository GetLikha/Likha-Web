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
