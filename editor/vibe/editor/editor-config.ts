/**
 * @fileoverview GrapesJS editor initialization, style sector definitions,
 * block catalog registration, keyboard/accessibility wiring, and runtime
 * attribute security enforcement for the visual canvas.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import grapesjs, { Block, Component, Editor } from 'grapesjs'
import basicBlocks from 'grapesjs-blocks-basic'
import forms from 'grapesjs-plugin-forms'
import { blocksPlugin } from '~/editor/grapesjs/blocks'
import bodyRemap from '~/editor/grapesjs/body-remap'
import cssProps from '~/editor/grapesjs/css-props'
import { semanticPlugin } from '~/editor/grapesjs/semantic'
import { createSilexCorePlugins } from './silex-plugins-adapter'
import { BUILTIN_DEVICES } from '../breakpoints'
import { addRemoteImageAsset, extractUploadFiles, uploadImageAssets } from '../asset-manager'
import { DEFAULT_EMBED_SANDBOX, safeEmbedSandbox, safeEmbedUrl } from '../custom-html'
import { safeUrl } from '../project-format'
import { M2_SITE_BLOCKS } from '../site-blocks'
import { sections } from '../templates'
import { IconName, iconMarkup } from '../ui/icons'
import { $ } from '../shared/dom'
import { isFeatureEnabled } from '../shared/feature-flags'

interface BlockManagerInternal {
  blocksView?: { sorter?: unknown }
}

export interface EditorInitCallbacks {
  onInsertBlock: (content: string) => void
  onCloseMobilePanels: () => void
  onNotify: (message: string) => void
  onAssetChanged?: () => void
  onReportError?: (error: unknown) => void
}

/**
 * Instantiates and configures the script-disabled GrapesJS editor, registers
 * built-in and M2 site blocks with inline SVG icons, attaches accessible block
 * controls, and installs the live attribute sanitizer.
 */
export function createGrapesEditor(callbacks: EditorInitCallbacks): Editor {
  const editor = grapesjs.init({
    container: '#gjs',
    height: '100%',
    width: 'auto',
    storageManager: false,
    telemetry: false,
    panels: { defaults: [] },
    jsInHtml: false,
    cssIcons: '',
    parser: { optionsHtml: { allowScripts: false, allowUnsafeAttr: false, allowUnsafeAttrValue: false } },
    canvas: {
      allowExternalDrop: false,
      frameContent: '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; img-src data: https:; media-src https:; font-src https:; form-action \'none\'; base-uri \'none\'"></head><body></body></html>',
    },
    i18n: {
      locale: 'en',
      messages: {
        en: {
          styleManager: {
            sectors: {
              general: 'Layout',
              dimension: 'Size',
              typography: 'Typography',
              decorations: 'Appearance',
              flex: 'Flex',
              grid: 'Grid',
              object: 'Object',
              list: 'List',
              position: 'Position & overflow',
              extra: 'Effects',
            },
          },
        },
      },
    },
    deviceManager: { devices: BUILTIN_DEVICES.map(d => ({ ...d })) },
    blockManager: {
      appendTo: '#blocks',
      appendOnClick: (block: Block) => {
        callbacks.onInsertBlock(block.getContent() as string)
        callbacks.onCloseMobilePanels()
      },
    },
    layerManager: { appendTo: '#layers' },
    traitManager: { appendTo: '#traits' },
    // Mount selectors explicitly: the engine's shallow editor also inherits appendTo.
    selectorManager: {
      appendTo: '',
      states: [
        { name: 'hover', label: 'Hover' },
        { name: 'focus', label: 'Focus' },
        { name: 'active', label: 'Active' },
        { name: 'focus-visible', label: 'Focus visible' },
      ],
    },
    styleManager: {
      appendTo: '#styles',
      sectors: [
        {
          id: 'general',
          name: 'Layout',
          open: true,
          properties: [
            'display',
            { property: 'gap', type: 'integer', units: ['px', 'rem', '%'] },
            {
              property: 'cursor',
              type: 'select',
              defaults: 'auto',
              options: [
                { id: 'auto', label: 'Auto' },
                { id: 'pointer', label: 'Pointer' },
                { id: 'default', label: 'Default' },
                { id: 'text', label: 'Text' },
                { id: 'not-allowed', label: 'Not allowed' },
              ],
            },
          ],
        },
        {
          id: 'dimension',
          name: 'Size & spacing',
          open: false,
          properties: [
            'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
            { property: 'aspect-ratio', type: 'base' },
            'margin', 'padding',
          ],
        },
        {
          id: 'typography',
          name: 'Typography',
          open: false,
          properties: [
            'font-family', 'font-size', 'font-weight',
            {
              property: 'font-style',
              type: 'select',
              defaults: 'normal',
              options: [
                { id: 'normal', label: 'Normal' },
                { id: 'italic', label: 'Italic' },
              ],
            },
            'line-height', 'letter-spacing', 'text-align',
            {
              property: 'text-decoration',
              type: 'select',
              defaults: 'none',
              options: [
                { id: 'none', label: 'None' },
                { id: 'underline', label: 'Underline' },
                { id: 'line-through', label: 'Strikethrough' },
              ],
            },
            {
              property: 'text-transform',
              type: 'select',
              defaults: 'none',
              options: [
                { id: 'none', label: 'None' },
                { id: 'uppercase', label: 'Uppercase' },
                { id: 'lowercase', label: 'Lowercase' },
                { id: 'capitalize', label: 'Capitalize' },
              ],
            },
            'color',
          ],
        },
        {
          id: 'decorations',
          name: 'Appearance',
          open: false,
          properties: [
            'background-color',
            { property: 'background-image', type: 'base' },
            {
              property: 'background-size',
              type: 'select',
              defaults: 'auto',
              options: [
                { id: 'auto', label: 'Auto' },
                { id: 'cover', label: 'Cover' },
                { id: 'contain', label: 'Contain' },
              ],
            },
            { property: 'background-position', type: 'base' },
            {
              property: 'background-repeat',
              type: 'select',
              defaults: 'repeat',
              options: [
                { id: 'repeat', label: 'Repeat' },
                { id: 'no-repeat', label: 'No repeat' },
                { id: 'repeat-x', label: 'Repeat X' },
                { id: 'repeat-y', label: 'Repeat Y' },
              ],
            },
            'border', 'border-radius', 'box-shadow', 'opacity',
          ],
        },
        {
          id: 'flex',
          name: 'Flex',
          open: false,
          properties: [
            'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content',
            { property: 'row-gap', type: 'integer', units: ['px', 'rem', '%'] },
            { property: 'column-gap', type: 'integer', units: ['px', 'rem', '%'] },
            'flex-grow',
            { property: 'flex-shrink', type: 'number', defaults: '1', min: 0 },
            'flex-basis',
            'order',
            {
              property: 'align-self',
              type: 'select',
              defaults: 'auto',
              options: [
                { id: 'auto', label: 'Auto' },
                { id: 'flex-start', label: 'Start' },
                { id: 'center', label: 'Center' },
                { id: 'flex-end', label: 'End' },
                { id: 'stretch', label: 'Stretch' },
              ],
            },
          ],
        },
        {
          id: 'grid',
          name: 'Grid',
          open: false,
          properties: [
            { property: 'grid-template-columns', type: 'base' },
            { property: 'grid-template-rows', type: 'base' },
            { property: 'grid-column', type: 'base' },
            { property: 'grid-row', type: 'base' },
          ],
        },
        {
          id: 'position',
          name: 'Position & overflow',
          open: false,
          properties: ['position', 'top', 'right', 'bottom', 'left', 'z-index', 'overflow'],
        },
        {
          id: 'extra',
          name: 'Effects',
          open: false,
          properties: ['transform', 'transition', { property: 'filter', type: 'base' }],
        },
      ],
    },
    assetManager: {
      upload: false,
      // Keep uploader enabled in GrapesJS UI while routing all click/drop uploads through our validated `uploadFile`.
      embedAsBase64: true,
      dropzone: true,
      openAssetsOnDrop: true,
      multiUpload: true,
      assets: [],
      uploadFile: async (ev: Event | DragEvent) => {
        const files = extractUploadFiles(ev)
        if (!files.length) return
        const target = ev.target as HTMLInputElement | null
        try {
          await uploadImageAssets(editor, files, {
            onChanged: callbacks.onAssetChanged,
            onError: callbacks.onReportError,
            onAdded: added => {
              callbacks.onNotify(added.length === 1 ? `Uploaded "${added[0].name}".` : `Uploaded ${added.length} images.`)
            },
          })
        } finally {
          if (target && 'value' in target) target.value = ''
        }
      },
      handleAdd: (rawUrl: string) => {
        try {
          addRemoteImageAsset(editor, rawUrl)
          callbacks.onAssetChanged?.()
          callbacks.onNotify('Added HTTPS image to your library.')
        } catch (error) {
          callbacks.onReportError?.(error)
        }
      },
    },
    plugins: [
      (ed: Editor) => {
        // Runs before GrapesJS mounts any frame or imported component so scripts can never execute in the canvas.
        ed.on('frame:render', (view: { el: HTMLIFrameElement }) => {
          view.el.setAttribute('sandbox', 'allow-same-origin')
          view.el.referrerPolicy = 'no-referrer'
        })
      },
      basicBlocks,
      blocksPlugin,
      bodyRemap,
      cssProps,
      semanticPlugin,
      ...createSilexCorePlugins({ onNotify: callbacks.onNotify }),
      forms,
    ],
    pluginsOpts: {
      [basicBlocks.toString()]: { blocks: ['text', 'image', 'link', 'video'], category: 'Elements' },
      [forms.toString()]: { blocks: ['form', 'input', 'textarea', 'select', 'button', 'label', 'checkbox', 'radio'] },
    },
  })

  // Make block cards keyboard-activatable and disable native cross-iframe HTML drag (Silex WebKit workaround).
  const accessibleBlocks = () => {
    document.querySelectorAll<HTMLElement>('#blocks .gjs-block').forEach(block => {
      if (block.getAttribute('draggable') !== 'false') block.setAttribute('draggable', 'false')
      block.setAttribute('role', 'button')
      block.tabIndex = 0
      block.setAttribute('aria-label', `Insert ${block.textContent?.trim() || 'element'}`)
    })
  }
  const blockObserver = new MutationObserver(accessibleBlocks)
  blockObserver.observe($('blocks'), { childList: true, subtree: true, attributes: true, attributeFilter: ['draggable'] })
  editor.on('page:select', () => {
    // Upstream GrapesJS #6830: clear cached sorter so drag targets do not reference a previous page's frame.
    const blocksView = (editor.BlockManager as unknown as BlockManagerInternal).blocksView
    if (blocksView) blocksView.sorter = undefined
  })
  $('blocks').addEventListener('keydown', event => {
    const block = (event.target as HTMLElement).closest<HTMLElement>('.gjs-block')
    if (block && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      block.click()
    }
  })
  editor.on('destroy', () => blockObserver.disconnect())

  // Register starter sections, M2 site blocks (excluding frozen plugin blocks), and layout primitives.
  const STOREFRONT_BLOCK_IDS = new Set(['product-grid', 'payment-link-button', 'cart-drawer-button'])
  sections.forEach(section => editor.Blocks.add(section.id, section))
  M2_SITE_BLOCKS.forEach(block => {
    if (block.id === 'site-search-bar' && !isFeatureEnabled('siteSearch')) return
    if (STOREFRONT_BLOCK_IDS.has(block.id) && !isFeatureEnabled('storefront')) return
    editor.Blocks.add(block.id, { label: block.label, category: block.category, content: block.content })
  })
  editor.Blocks.add('section-block', { label: 'Section', category: 'Layout', content: '<section class="wrap"><h2>Section heading</h2><p>Add your content here.</p></section>' })
  editor.Blocks.add('flex-row', { label: 'Flex row', category: 'Layout', content: '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:220px"><p>Column one</p></div><div style="flex:1;min-width:220px"><p>Column two</p></div></div>' })
  editor.Blocks.add('grid-2', { label: '2-column grid', category: 'Layout', content: '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px"><div class="card"><h3>Column one</h3><p>Edit this card.</p></div><div class="card"><h3>Column two</h3><p>Edit this card.</p></div></div>' })
  editor.Blocks.add('cta-button', { label: 'Button', category: 'Elements', content: '<a class="button" href="#">Call to action</a>' })
  editor.Blocks.add('heading', { label: 'Heading', category: 'Elements', content: '<h2>Your heading</h2>' })
  editor.Blocks.add('divider', { label: 'Divider', category: 'Elements', content: '<hr>' })
  editor.Blocks.add('list', { label: 'List', category: 'Elements', content: '<ul><li>First item</li><li>Second item</li></ul>' })

  const blockIcons: Record<string, IconName> = {
    text: 'text', heading: 'heading', image: 'image', video: 'video', link: 'link', 'cta-button': 'link',
    container: 'square', 'section-block': 'section', 'flex-row': 'grid', 'grid-2': 'grid', divider: 'section',
    list: 'list', navigation: 'list', hero: 'section', cards: 'grid', footer: 'section',
    ...Object.fromEntries(M2_SITE_BLOCKS.map(b => [b.id, b.icon])),
  }
  editor.Blocks.getAll().forEach((block: Block) => {
    block.set('media', iconMarkup(blockIcons[block.getId()] || 'form'))
  })

  return editor
}

/**
 * Installs a live attribute guard on `component:update:attributes` so dangerous
 * URLs, inline event handlers, or unsafe iframe sandbox tokens entered through
 * trait inputs are stripped immediately.
 */
export function attachRuntimeAttributeGuard(editor: Editor, onNotify: (message: string) => void): void {
  editor.on('component:update:attributes', (component: Component) => {
    const attributes = component.getAttributes()
    const isIframe = String(component.get('tagName') || '').toLowerCase() === 'iframe'
    for (const [name, value] of Object.entries(attributes)) {
      const lower = name.toLowerCase()
      if (/^on/i.test(name) || lower === 'srcdoc') {
        component.removeAttributes(name)
        onNotify('Unsafe attribute removed.')
        continue
      }
      if (isIframe && lower === 'src' && !safeEmbedUrl(String(value))) {
        component.removeAttributes(name)
        onNotify('Embed URL must be a valid public HTTPS URL.')
        continue
      }
      if (isIframe && lower === 'sandbox' && !safeEmbedSandbox(String(value))) {
        component.addAttributes({ sandbox: DEFAULT_EMBED_SANDBOX })
        onNotify('Unsafe iframe sandbox tokens were reset to the safe default.')
        continue
      }
      if (!isIframe && ['href', 'src', 'action', 'formaction'].includes(lower) && !safeUrl(String(value))) {
        component.removeAttributes(name)
        onNotify('Unsafe attribute removed. Use an HTTPS URL or a relative page link.')
      }
    }
  })
}
