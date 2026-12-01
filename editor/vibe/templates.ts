/**
 * @fileoverview Starter website templates (`studio`, `portfolio`, `blank`),
 * base responsive stylesheet (`baseCss`), and core layout section definitions.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'
export const baseCss = '*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#18232a;background:#fff;line-height:1.6}h1,h2,h3,p{margin:0 0 1rem}h1{font-size:clamp(2.4rem,7vw,5rem);line-height:1.08;letter-spacing:-.05em}h2{font-size:clamp(1.8rem,4vw,3rem);line-height:1.2;letter-spacing:-.035em}a{color:inherit}img{max-width:100%;height:auto}.wrap{max-width:1120px;margin:auto;padding:32px 24px}.hero{padding:100px 24px;max-width:1120px;margin:auto}.eyebrow{text-transform:uppercase;letter-spacing:.14em;font-size:.8rem;font-weight:700;color:#087c69}.lead{max-width:600px;font-size:1.2rem;color:#516168}.button{display:inline-block;padding:12px 22px;background:#087c69;color:#fff;text-decoration:none;border-radius:3px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}.card{padding:28px;background:#f1f5f3;border:1px solid #dfe8e3}.nav{display:flex;justify-content:space-between;align-items:center;gap:24px;border-bottom:1px solid #e4eae7}.footer{border-top:1px solid #e4eae7;padding-top:32px;margin-top:64px;color:#516168}@media(max-width:767px){.grid{grid-template-columns:1fr}.hero{padding-top:64px;padding-bottom:64px}.nav{flex-wrap:wrap}}'
export const sections = [
  { id: 'navigation', label: 'Navigation', category: 'Sections', content: '<nav class="wrap nav"><strong>Your studio</strong><a href="#work">Our work</a><a href="mailto:hello@example.com">Get in touch</a></nav>' },
  { id: 'hero', label: 'Hero section', category: 'Sections', content: '<section class="hero"><p class="eyebrow">A space for your ideas</p><h1>Make something<br>that matters.</h1><p class="lead">Tell your story, share your work, and build a home for your next big idea.</p><a class="button" href="#work">Explore our work</a></section>' },
  { id: 'cards', label: 'Three cards', category: 'Sections', content: '<section id="work" class="wrap"><h2>Thoughtfully made.</h2><div class="grid"><article class="card"><h3>Start with purpose</h3><p>Great work begins with a clear idea. Share what makes yours different.</p></article><article class="card"><h3>Keep it simple</h3><p>Make room for the things that matter. A little clarity goes a long way.</p></article><article class="card"><h3>Make it yours</h3><p>Bring your personality to every detail. This is your space to create.</p></article></div></section>' },
  { id: 'footer', label: 'Footer', category: 'Sections', content: '<footer class="wrap footer"><p>Your studio. Made with care.</p><a href="mailto:hello@example.com">hello@example.com</a></footer>' },
]
export function initialProject(template: boolean, styles: unknown = []): ProjectData {
  return { pages: [{ id: 'home', name: 'Home', component: template ? sections.map(s => s.content).join('') : '<main class="wrap"><h1>Your story starts here.</h1><p>Select this text to edit it, or add a section from the left panel.</p></main>' }], styles }
}

export const templateCatalog = [
  { id: 'studio', name: 'Studio', defaultName: 'My studio', headline: 'Ideas, made real.', description: 'A clear, welcoming home for your studio or small business.' },
  { id: 'portfolio', name: 'Portfolio', defaultName: 'My portfolio', headline: 'A little of my world.', description: 'Introduce yourself and put your selected work in the spotlight.' },
  { id: 'launch', name: 'Launch', defaultName: 'My next idea', headline: 'Something worth making.', description: 'A focused landing page for a product, service or new idea.' },
  { id: 'blank', name: 'Blank canvas', defaultName: 'Untitled website', headline: 'Start with you.', description: 'A simple page with room for your own direction.' },
] as const
export type TemplateId = typeof templateCatalog[number]['id']
export function isTemplateId(value: string | null): value is TemplateId { return templateCatalog.some(template => template.id === value) }
export function createTemplate(id: TemplateId, styles: unknown = []): ProjectData {
  const data = initialProject(id !== 'blank', styles)
  if (id === 'portfolio' || id === 'launch') {
    const html = String(data.pages![0].component)
    data.pages![0].component = id === 'portfolio'
      ? html.replace('Your studio', 'Your name').replace('A space for your ideas', 'Independent designer & maker').replace('Make something<br>that matters.', 'A little of<br>my world.').replace('Tell your story, share your work, and build a home for your next big idea.', 'A collection of selected projects, thoughtful details, and things I love to make.').replace('Thoughtfully made.', 'Selected work.').replace('Your studio. Made with care.', 'Your name. Open to good ideas.')
      : html.replace('Your studio', 'Your next idea').replace('A space for your ideas', 'Made for your next chapter').replace('Make something<br>that matters.', 'Something<br>worth making.').replace('Tell your story, share your work, and build a home for your next big idea.', 'A simple idea, a thoughtful approach, and a better way to get things done.').replace('Thoughtfully made.', 'Small details. Big difference.').replace('Explore our work', 'See what makes it different')
  }
  return data
}
