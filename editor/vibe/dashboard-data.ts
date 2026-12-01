/**
 * @fileoverview Pure dashboard helpers for project name validation, search/sort
 * filtering, and overview card summary extraction.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { ProjectListing, ProjectRecord } from './project-store'

export function projectSummary(record: ProjectListing): { heading: string; excerpt: string; pages: number } {
  const data = (record as Partial<ProjectRecord>).data
  if (!data) return record.summary || { heading: record.name, excerpt: '', pages: 0 }
  const fragments: string[] = []
  let visited = 0
  let headline = ''
  let headlineRank = 0
  const chooseHeadline = (text: string, rank: number) => { if (text && rank > headlineRank) { headline = text.slice(0, 160); headlineRank = rank } }
  const visit = (value: unknown, depth = 0, tag = '') => {
    if (++visited > 500 || depth > 30 || fragments.join('').length > 700) return
    if (typeof value === 'string') {
      const template = document.createElement('template')
      template.innerHTML = value
      template.content.querySelectorAll('script,style,iframe,object').forEach(node => node.remove())
      template.content.querySelectorAll('br').forEach(node => node.replaceWith(document.createTextNode(' ')))
      const text = template.content.textContent?.replace(/\s+/g, ' ').trim()
      const heading = template.content.querySelector('h1,h2')
      if (heading) chooseHeadline(heading.textContent?.trim() || '', heading.tagName === 'H1' ? 2 : 1)
      if (text && ['h1', 'h2'].includes(tag)) chooseHeadline(text, tag === 'h1' ? 2 : 1)
      const paragraphs = template.content.querySelectorAll('p')
      if (paragraphs.length) paragraphs.forEach(paragraph => { const content = paragraph.textContent?.replace(/\s+/g, ' ').trim(); if (content) fragments.push(content.slice(0, 200)) })
      else if (text && !heading && !['h1', 'h2'].includes(tag)) fragments.push(text.slice(0, 200))
    } else if (Array.isArray(value)) value.forEach(child => visit(child, depth + 1))
    else if (value && typeof value === 'object') {
      const component = value as Record<string, unknown>
      if (component.content) visit(component.content, depth + 1, String(component.tagName || '').toLowerCase())
      if (component.components) visit(component.components, depth + 1)
      if (component.component) visit(component.component, depth + 1)
      if (component.frames) visit(component.frames, depth + 1)
    }
  }
  visit(data.pages?.[0])
  return { heading: headline || fragments[0] || record.name, excerpt: (headline ? fragments : fragments.slice(1)).join(' ').slice(0, 180), pages: data.pages?.length || 0 }
}
export function filterProjects<T extends ProjectListing>(records: T[], query: string, sort: string): T[] {
  const filtered = records.filter(record => record.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return filtered.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'oldest' ? a.updatedAt.localeCompare(b.updatedAt) : b.updatedAt.localeCompare(a.updatedAt))
}
export function projectName(value: string): string {
  const name = value.trim()
  if (!name || name.length > 120) throw new Error('Enter a site name between 1 and 120 characters.')
  return name
}
