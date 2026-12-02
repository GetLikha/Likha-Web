/**
 * @fileoverview Curated M2 site section blocks (navigation, pricing, FAQ,
 * testimonials, contact form, CTA banners) registered in the Blocks panel.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { IconName } from './ui/icons'

export interface SiteBlockDefinition {
  id: string
  label: string
  category: 'Layout' | 'Sections' | 'Interactive'
  icon: IconName
  content: string
}

export const M2_SITE_BLOCKS: SiteBlockDefinition[] = [
  {
    id: 'contact-form',
    label: 'Contact form',
    category: 'Interactive',
    icon: 'form',
    content: `<section class="wrap" style="max-width:640px">
  <h2>Get in touch</h2>
  <p class="lead">Send a message and we’ll reply within one business day.</p>
  <form method="POST" action="https://example.com/forms/contact" style="display:grid;gap:14px;margin-top:20px">
    <label style="display:grid;gap:6px;font-size:.9rem;font-weight:600">Name<input type="text" name="sender_name" required maxlength="120" placeholder="Your name" style="padding:10px 12px;border:1px solid #cdd6dc;border-radius:var(--radius-base,6px);font:inherit"></label>
    <label style="display:grid;gap:6px;font-size:.9rem;font-weight:600">Email<input type="email" name="email" required maxlength="254" placeholder="you@example.com" style="padding:10px 12px;border:1px solid #cdd6dc;border-radius:var(--radius-base,6px);font:inherit"></label>
    <label style="display:grid;gap:6px;font-size:.9rem;font-weight:600">Message<textarea name="message" rows="5" required maxlength="4000" placeholder="Tell us about your project…" style="padding:10px 12px;border:1px solid #cdd6dc;border-radius:var(--radius-base,6px);font:inherit;resize:vertical"></textarea></label>
    <div aria-hidden="true" style="display:none"><label>Leave blank<input type="text" name="_gotcha"></label></div>
    <button type="submit" class="button likha-hover-lift" style="border:0;cursor:pointer;justify-self:start;background:var(--color-brand,#0038a8)">Send message</button>
  </form>
</section>`,
  },
  {
    id: 'responsive-nav',
    label: 'Responsive navbar',
    category: 'Interactive',
    icon: 'list',
    content: `<header class="wrap" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;border-bottom:1px solid #e4eae7">
  <a href="index.html" style="font-weight:700;font-size:1.1rem;text-decoration:none">Your Brand</a>
  <nav aria-label="Primary" style="display:flex;align-items:center;gap:20px;flex-wrap:wrap">
    <a href="#features" style="text-decoration:none">Features</a>
    <a href="#pricing" style="text-decoration:none">Pricing</a>
    <a href="#faq" style="text-decoration:none">FAQ</a>
    <a class="button likha-hover-lift" href="#contact" style="padding:8px 16px;background:var(--color-brand,#0038a8)">Contact</a>
  </nav>
</header>`,
  },
  {
    id: 'faq-accordion',
    label: 'FAQ accordion',
    category: 'Interactive',
    icon: 'list',
    content: `<section id="faq" class="wrap" style="max-width:760px">
  <h2>Frequently asked questions</h2>
  <div style="display:grid;gap:12px;margin-top:20px">
    <details style="padding:16px 20px;border:1px solid #dfe8e3;border-radius:var(--radius-base,6px)"><summary style="font-weight:600;cursor:pointer">How do I publish my website?</summary><p style="margin:12px 0 0;color:#516168">Export a clean static ZIP from Likha Web and host it anywhere — no proprietary runtime needed.</p></details>
    <details style="padding:16px 20px;border:1px solid #dfe8e3;border-radius:var(--radius-base,6px)"><summary style="font-weight:600;cursor:pointer">Can I edit styles for mobile devices?</summary><p style="margin:12px 0 0;color:#516168">Yes. Switch to Tablet, Mobile, Reflow, or any custom breakpoint to override styles cleanly.</p></details>
    <details style="padding:16px 20px;border:1px solid #dfe8e3;border-radius:var(--radius-base,6px)"><summary style="font-weight:600;cursor:pointer">Are my files portable?</summary><p style="margin:12px 0 0;color:#516168">Always. Download your editable .likha.json project backup or static HTML/CSS bundle anytime.</p></details>
  </div>
</section>`,
  },
  {
    id: 'pricing-grid',
    label: 'Pricing tiers',
    category: 'Sections',
    icon: 'grid',
    content: `<section id="pricing" class="wrap">
  <h2>Simple, transparent pricing</h2>
  <p class="lead">Choose the plan that fits your stage.</p>
  <div class="grid" style="margin-top:24px">
    <article class="card likha-hover-lift" style="border-radius:var(--radius-base,6px)"><h3>Starter</h3><p style="font-size:2rem;font-weight:700">$0</p><p>Everything you need to launch your first responsive site.</p><a class="button" href="#contact">Get started</a></article>
    <article class="card likha-hover-lift" style="border-radius:var(--radius-base,6px);border-color:var(--color-brand,#0038a8)"><h3>Studio</h3><p style="font-size:2rem;font-weight:700">$29</p><p>Multi-page sites, shared layouts, and custom SEO controls.</p><a class="button" href="#contact" style="background:var(--color-brand,#0038a8)">Choose Studio</a></article>
    <article class="card likha-hover-lift" style="border-radius:var(--radius-base,6px)"><h3>Team</h3><p style="font-size:2rem;font-weight:700">$79</p><p>Collaborative workspaces, roles, and priority support.</p><a class="button" href="#contact">Contact us</a></article>
  </div>
</section>`,
  },
  {
    id: 'cta-banner',
    label: 'CTA banner',
    category: 'Sections',
    icon: 'section',
    content: `<section class="wrap" style="background:var(--color-brand,#0038a8);color:#fff;border-radius:var(--radius-base,8px);padding:48px 32px;text-align:center">
  <h2>Ready to launch your next idea?</h2>
  <p style="max-width:560px;margin:0 auto 24px;opacity:.9">Design visually, keep full ownership of your code, and publish anywhere.</p>
  <a class="button likha-hover-lift" href="#contact" style="background:#fff;color:#0a1113;font-weight:600">Start now</a>
</section>`,
  },
  {
    id: 'testimonials',
    label: 'Testimonials',
    category: 'Sections',
    icon: 'grid',
    content: `<section class="wrap">
  <h2>Loved by independent makers</h2>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;margin-top:24px">
    <blockquote class="card" style="margin:0;border-radius:var(--radius-base,6px)"><p>“We rebuilt our entire studio site in an afternoon and exported clean static HTML with zero lock-in.”</p><footer style="margin-top:12px;font-weight:600">— Maya R., Creative Director</footer></blockquote>
    <blockquote class="card" style="margin:0;border-radius:var(--radius-base,6px)"><p>“Having real CSS Grid, hover states, and custom breakpoints without a monthly subscription is a game changer.”</p><footer style="margin-top:12px;font-weight:600">— Daniel K., Independent Developer</footer></blockquote>
  </div>
</section>`,
  },
  {
    id: 'site-search-bar',
    label: 'Site search bar',
    category: 'Interactive',
    icon: 'search',
    content: `<section class="wrap" style="max-width:640px">
  <div class="likha-search-widget" data-likha-search-widget data-likha-search-limit="12">
    <label style="display:block;font-weight:600;margin-bottom:6px">Search this site</label>
    <input type="search" class="likha-search-input" data-likha-search-input placeholder="Search pages, products, articles, or #hashtags…" aria-label="Search this site">
    <div class="likha-search-tags" data-likha-search-tags></div>
    <div class="likha-search-results" data-likha-search-results role="listbox" hidden></div>
  </div>
</section>`,
  },
  {
    id: 'product-grid',
    label: 'Product grid',
    category: 'Interactive',
    icon: 'grid',
    content: `<section class="wrap likha-store-section" data-likha-store-grid>
  <p class="eyebrow">Storefront</p>
  <h2>Featured products</h2>
  <p>Open the Store panel on the left to add products, load a Cafe/Menu or Retail preset, and configure checkout links.</p>
</section>`,
  },
  {
    id: 'payment-link-button',
    label: 'Buy now button',
    category: 'Interactive',
    icon: 'link',
    content: `<div class="wrap" style="padding:12px 0">
  <a class="button likha-hover-lift" href="https://buy.stripe.com/" target="_blank" rel="noopener noreferrer" style="background:var(--color-brand,#0038a8)">Buy now</a>
</div>`,
  },
  {
    id: 'cart-drawer-button',
    label: 'Shopping cart button',
    category: 'Interactive',
    icon: 'square',
    content: `<div style="display:inline-block">
  <button type="button" class="button likha-hover-lift" data-likha-open-cart style="border:0;cursor:pointer;background:var(--color-brand,#0038a8)">Cart (<span data-likha-cart-count>0</span>)</button>
</div>`,
  },
]
