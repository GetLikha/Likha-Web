/**
 * @fileoverview Page slug validation, collision detection, SEO metadata
 * updates, custom `404.html` designation, and page duplication.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Editor, Page } from 'grapesjs'
import { pageFilename } from './project-format'

export function resolvePageFilename(page: Page, index: number): string {
  const slug = typeof page.get('slug') === 'string' ? String(page.get('slug')) : undefined
  return pageFilename(page.getId(), index, slug, Boolean(page.get('is404')))
}

export function validatePageSlug(raw: string): string {
  const value = raw.trim().toLowerCase()
  if (!value) return ''
  if (value.length > 64) throw new Error('URL slug must be 64 characters or fewer.')
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)) {
    throw new Error('URL slug can only contain lowercase letters, numbers, and hyphens.')
  }
  if (value === 'index' || value === '404') {
    throw new Error('“index” and “404” are reserved filenames. Use the 404 option or move the page first.')
  }
  return value
}

export function updatePageSettings(
  editor: Editor,
  page: Page,
  input: { name: string; seoTitle?: string; seoDescription?: string; slug?: string; seoNoindex?: boolean; is404?: boolean },
) {
  const name = input.name.trim()
  if (!name || name.length > 120) throw new Error('Enter a page name (1–120 characters).')
  const pages = editor.Pages.getAll()
  const index = pages.indexOf(page)
  const isFirst = index === 0
  const is404 = !isFirst && Boolean(input.is404)
  const slug = isFirst || is404 ? '' : validatePageSlug(input.slug || '')
  const seoTitle = (input.seoTitle || '').trim().slice(0, 120)
  const seoDescription = (input.seoDescription || '').trim().slice(0, 320)
  const nextFilename = pageFilename(page.getId(), index, slug, is404)

  // Check filename collision against all other pages.
  for (let i = 0; i < pages.length; i++) {
    if (pages[i] === page) continue
    if (is404 && pages[i].get('is404')) continue // we'll clear the previous 404 flag below
    if (resolvePageFilename(pages[i], i) === nextFilename) {
      throw new Error(`Another page already exports as ${nextFilename}. Choose a different slug.`)
    }
  }

  if (is404) {
    pages.forEach(other => { if (other !== page && other.get('is404')) other.set('is404', false) })
  }

  page.set({
    name,
    seoTitle,
    seoDescription,
    slug,
    seoNoindex: Boolean(input.seoNoindex),
    is404,
  })
}

export function duplicatePage(editor: Editor, source: Page): Page {
  if (editor.Pages.getAll().length >= 100) throw new Error('This edition supports up to 100 pages per project.')
  const name = `${(source.getName() || 'Untitled page').slice(0, 110)} copy`
  const component = source.getMainComponent().toJSON()
  const created = editor.Pages.add({
    id: crypto.randomUUID(),
    name,
    component,
  })
  if (!created) throw new Error('Could not duplicate page.')
  if (source.get('seoTitle')) created.set('seoTitle', String(source.get('seoTitle')).slice(0, 120))
  if (source.get('seoDescription')) created.set('seoDescription', String(source.get('seoDescription')).slice(0, 320))
  return created
}
