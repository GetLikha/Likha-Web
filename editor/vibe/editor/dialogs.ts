/**
 * @fileoverview Feature dialogs for the Likha Web visual editor: CSS plugins,
 * site custom CSS, HTTPS embeds, sanitized custom HTML, custom breakpoints,
 * design tokens, remote HTTPS images, and CMS entries.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Asset, Editor } from 'grapesjs'
import { addRemoteImageAsset } from '../asset-manager'
import { BreakpointManager, renderDeviceSelect } from '../breakpoints'
import type { LocalCms } from '../cms'
import type { CmsEntry } from '../cms-data'
import { BUILTIN_CSS_PLUGINS, CssPluginManager, validateCssPlugin } from '../css-plugins'
import type { CustomCssManager } from '../custom-css'
import { EMBED_PROVIDER_PRESETS, buildSafeEmbedHtml, parseEmbedInput, sanitizeCustomHtml } from '../custom-html'
import type { DesignTokenManager, TokenKind } from '../design-tokens'
import { $, element } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

export interface EditorDialogsContext {
  ui: DialogUi
  getEditor: () => Editor
  getCms: () => LocalCms
  getBreakpoints: () => BreakpointManager
  getTokens: () => DesignTokenManager
  getCustomCss: () => CustomCssManager
  getCssPlugins: () => CssPluginManager
  changed: () => void
  insert: (content: string | Record<string, unknown>) => void
  closeMobilePanels: () => void
  fitCanvas: () => void
  updateSelection: () => void
  renderCssPlugins: () => void
  renderTokens: () => void
  renderAssets: () => void
  applyCms: (next: ReturnType<LocalCms['get']>) => Promise<void>
}

export interface EditorDialogs {
  manageCssPlugins: () => void
  editCustomCss: () => void
  insertEmbed: () => void
  insertCustomHtml: () => void
  manageBreakpoints: () => void
  addToken: () => void
  addRemoteAsset: () => void
  editCmsEntry: (collectionId: string, entryId?: string) => void
}

/** Creates the editor's modal dialog controllers bound to the active workspace context. */
export function createEditorDialogs(ctx: EditorDialogsContext): EditorDialogs {
  const { ui } = ctx

  const manageCssPlugins = (): void => {
    const cssPlugins = ctx.getCssPlugins()
    const body = ui.openDialog('CSS plugins')
    body.append(element('p', 'Enable curated CSS packs, import any .css or .likha-plugin.json file, or create your own reusable CSS plugin.'))
    const installedIds = new Set(cssPlugins.list().map(p => p.id))
    BUILTIN_CSS_PLUGINS.forEach(preset => {
      const row = element('div', undefined, 'breakpoint-row')
      const info = element('div')
      info.append(element('strong', preset.name), element('small', preset.description))
      const already = installedIds.has(preset.id)
      row.append(info, ui.button(already ? 'Installed' : 'Install', () => {
        cssPlugins.install({ ...preset, enabled: true })
        ctx.changed()
        ctx.renderCssPlugins()
        manageCssPlugins()
        ui.notify(`Installed CSS plugin “${preset.name}”.`)
      }, !already))
      body.append(row)
    })
    const form = element('form')
    form.style.marginTop = '16px'
    const nameField = ui.field('Create custom CSS plugin (name)', '')
    nameField.input.maxLength = 64
    nameField.input.required = true
    const descField = ui.field('Short description (optional)', '')
    descField.input.maxLength = 200
    const cssLabel = element('label', 'Plugin CSS (up to 64 KiB)')
    const cssArea = element('textarea')
    cssArea.rows = 6
    cssArea.maxLength = 65_536
    cssArea.required = true
    cssArea.placeholder = '.my-badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #0038a8; color: #fff; }'
    cssArea.style.fontFamily = 'ui-monospace, monospace'
    cssArea.style.fontSize = '12px'
    cssLabel.append(cssArea)
    const submit = element('button', 'Install custom plugin', 'primary')
    submit.type = 'submit'
    form.append(nameField.wrapper, descField.wrapper, cssLabel, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const created = validateCssPlugin({
          name: nameField.input.value,
          description: descField.input.value,
          css: cssArea.value,
          enabled: true,
        })
        cssPlugins.install(created)
        ctx.changed()
        ctx.renderCssPlugins()
        ui.closeDialog()
        ui.notify(`Installed custom CSS plugin “${created.name}”.`)
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
  }

  const editCustomCss = (): void => {
    const customCss = ctx.getCustomCss()
    const body = ui.openDialog('Site custom CSS')
    body.append(element('p', 'Add optional CSS rules applied to every page and export. Scripts, @import, and javascript: URLs are blocked.'))
    const form = element('form')
    const area = element('textarea')
    area.rows = 12
    area.maxLength = 32_768
    area.value = customCss.get()
    area.placeholder = '/* Example */\n.hero h1 { text-wrap: balance; }'
    area.style.fontFamily = 'ui-monospace, monospace'
    area.style.fontSize = '12px'
    const submit = element('button', 'Save custom CSS', 'primary')
    submit.type = 'submit'
    form.append(area, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        customCss.set(area.value)
        ctx.changed()
        ui.closeDialog()
        ui.notify('Custom CSS saved.')
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
    area.focus()
  }

  const insertEmbed = (): void => {
    const body = ui.openDialog('Embed map, form, or widget')
    body.append(element('p', 'Embed Google Maps, Google Forms, Calendly/Cal.com bookings, YouTube/Vimeo, or HTTPS widgets like Bawkbox. All embeds run in a sandboxed HTTPS iframe with automatic least-privilege CSP on export.'))
    const form = element('form')
    const presetLabel = element('label', 'Provider preset')
    const presetSelect = element('select')
    EMBED_PROVIDER_PRESETS.forEach(p => {
      const opt = element('option', p.name)
      opt.value = p.id
      presetSelect.append(opt)
    })
    presetLabel.append(presetSelect)
    const hint = element('p', EMBED_PROVIDER_PRESETS[0].hint)
    const codeLabel = element('label', 'Paste HTTPS embed URL or <iframe> HTML')
    const area = element('textarea')
    area.rows = 4
    area.maxLength = 32_768
    area.required = true
    area.placeholder = EMBED_PROVIDER_PRESETS[0].placeholder
    area.style.fontFamily = 'ui-monospace, monospace'
    area.style.fontSize = '12px'
    codeLabel.append(area)
    const titleField = ui.field('Accessible title (optional)', '')
    titleField.input.maxLength = 120
    const heightField = ui.field('Height in pixels (120–2400)', String(EMBED_PROVIDER_PRESETS[0].defaultHeight))
    heightField.input.type = 'number'
    heightField.input.min = '120'
    heightField.input.max = '2400'
    presetSelect.onchange = () => {
      const preset = EMBED_PROVIDER_PRESETS.find(p => p.id === presetSelect.value) || EMBED_PROVIDER_PRESETS[0]
      hint.textContent = preset.hint
      area.placeholder = preset.placeholder
      heightField.input.value = String(preset.defaultHeight)
    }
    const submit = element('button', 'Insert embed', 'primary')
    submit.type = 'submit'
    form.append(presetLabel, hint, codeLabel, titleField.wrapper, heightField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const parsed = parseEmbedInput(area.value, {
          title: titleField.input.value,
          height: Number(heightField.input.value) || undefined,
        })
        ctx.insert(buildSafeEmbedHtml(parsed))
        ctx.changed()
        ui.closeDialog()
        ctx.closeMobilePanels()
        ui.notify(
          parsed.strippedScripts
            ? `${parsed.provider} embed added. Inline <script> tags were stripped for security.`
            : `${parsed.provider} embed added. Preview or export to view it live.`,
        )
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
    area.focus()
  }

  const insertCustomHtml = (): void => {
    const body = ui.openDialog('Insert custom HTML')
    body.append(element('p', 'Paste clean HTML markup (tables, badges, accordions, forms, or HTTPS iframe embeds, up to 32 KiB). Scripts, inline event handlers, and unsafe URLs are automatically stripped.'))
    const form = element('form')
    const area = element('textarea')
    area.rows = 10
    area.maxLength = 32_768
    area.required = true
    area.placeholder = '<div style="padding:16px;border-radius:12px;background:#f8fafc;">\n  <h3>Store Hours</h3>\n  <p>Mon–Sun: 7am – 6pm</p>\n</div>'
    area.style.fontFamily = 'ui-monospace, monospace'
    area.style.fontSize = '12px'
    const submit = element('button', 'Insert sanitized HTML', 'primary')
    submit.type = 'submit'
    form.append(area, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const result = sanitizeCustomHtml(area.value)
        ctx.insert(result.html)
        ctx.changed()
        ui.closeDialog()
        ctx.closeMobilePanels()
        ui.notify(
          result.strippedUnsafe
            ? 'Custom HTML inserted. Unsafe scripts or attributes were removed for security.'
            : 'Custom HTML inserted.',
        )
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
    area.focus()
  }

  const manageBreakpoints = (): void => {
    const editor = ctx.getEditor()
    const breakpoints = ctx.getBreakpoints()
    const body = ui.openDialog('Custom breakpoints')
    body.append(element('p', 'Built-in viewports (Desktop 1280, Tablet 768, Mobile 390, Reflow 320) are always available. Add up to 8 custom breakpoints for this project.'))
    const existing = breakpoints.list()
    if (existing.length) {
      existing.forEach(bp => {
        const row = element('div', undefined, 'breakpoint-row')
        const info = element('div')
        info.append(
          element('strong', bp.name),
          element('small', `Preview ${bp.width}px · ${bp.widthMedia > 0 ? `@media (max-width: ${bp.widthMedia}px)` : 'Base styles'}`),
        )
        row.append(info, ui.button('Remove', () => {
          breakpoints.remove(bp.id)
          renderDeviceSelect($<HTMLSelectElement>('device'), editor)
          ctx.changed()
          ctx.fitCanvas()
          ctx.updateSelection()
          manageBreakpoints()
        }))
        body.append(row)
      })
    }
    const form = element('form')
    const nameField = ui.field('Breakpoint name (e.g. Laptop)', '')
    nameField.input.maxLength = 32
    nameField.input.required = true
    const widthField = ui.field('Preview width (240–2560 px)', '1024')
    widthField.input.type = 'number'
    widthField.input.min = '240'
    widthField.input.max = '2560'
    widthField.input.required = true
    const mediaField = ui.field('Media query max-width (0 for base styles, or 240–2560 px)', '1024')
    mediaField.input.type = 'number'
    mediaField.input.min = '0'
    mediaField.input.max = '2560'
    mediaField.input.required = true
    const submit = element('button', 'Add breakpoint', 'primary')
    submit.type = 'submit'
    form.append(nameField.wrapper, widthField.wrapper, mediaField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const created = breakpoints.add({
          name: nameField.input.value,
          width: Number(widthField.input.value),
          widthMedia: Number(mediaField.input.value),
        })
        editor.Devices.select(created.id)
        renderDeviceSelect($<HTMLSelectElement>('device'), editor)
        ctx.changed()
        ctx.fitCanvas()
        ctx.updateSelection()
        ui.closeDialog()
        ui.notify(`Added breakpoint “${created.name}”.`)
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
  }

  const addToken = (): void => {
    const tokens = ctx.getTokens()
    const body = ui.openDialog('Add design token')
    const form = element('form')
    const nameField = ui.field('Token name (e.g. brand-gold)', '')
    nameField.input.maxLength = 40
    nameField.input.required = true
    const labelField = ui.field('Display label', '')
    labelField.input.maxLength = 48
    const kindLabel = element('label', 'Type')
    const kindSelect = element('select')
    ;[['color', 'Color'], ['font', 'Font family'], ['size', 'Size / spacing']].forEach(([val, text]) => {
      const opt = element('option', text)
      opt.value = val
      kindSelect.append(opt)
    })
    kindLabel.append(kindSelect)
    const valueField = ui.field('CSS value (e.g. #fbd116 or 16px)', '')
    valueField.input.maxLength = 160
    valueField.input.required = true
    const submit = element('button', 'Save token', 'primary')
    submit.type = 'submit'
    form.append(nameField.wrapper, labelField.wrapper, kindLabel, valueField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const created = tokens.upsert({
          name: nameField.input.value,
          label: labelField.input.value || undefined,
          kind: kindSelect.value as TokenKind,
          value: valueField.input.value,
        })
        ctx.changed()
        ctx.renderTokens()
        ui.closeDialog()
        ui.notify(`Saved token ${created.name}.`)
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
    nameField.input.focus()
  }

  const addRemoteAsset = (): void => {
    const editor = ctx.getEditor()
    const body = ui.openDialog('Add HTTPS image URL')
    body.append(element('p', 'Remote images stay hosted on that third-party server. Visitors’ browsers will request them directly when your site is published.'))
    const form = element('form')
    const urlField = ui.field('Image URL (https://…)', '')
    urlField.input.type = 'url'
    urlField.input.maxLength = 1000
    urlField.input.required = true
    const nameField = ui.field('Label (optional)', '')
    const submit = element('button', 'Add to library', 'primary')
    submit.type = 'submit'
    form.append(urlField.wrapper, nameField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        addRemoteImageAsset(editor, urlField.input.value, nameField.input.value)
        ctx.changed()
        ctx.renderAssets()
        ui.closeDialog()
        ui.notify('Remote image added to your asset library.')
      } catch (error) {
        ui.report(error)
      }
    })
    body.append(form)
    urlField.input.focus()
  }

  const editCmsEntry = (collectionId: string, entryId?: string): void => {
    const cms = ctx.getCms()
    const editor = ctx.getEditor()
    const collection = cms.get().collections.find(item => item.id === collectionId)
    if (!collection) throw new Error('Collection not found.')
    const existing = collection.entries.find(item => item.id === entryId)
    const body = ui.openDialog(existing ? 'Edit CMS entry' : 'New CMS entry')
    const form = element('form')
    const title = ui.field('Title', existing?.title || '')
    title.input.required = true
    const slug = ui.field('URL slug', existing?.slug || '')
    slug.input.maxLength = 48
    slug.input.required = true
    slug.input.pattern = '[a-z0-9]+(-[a-z0-9]+)*'
    const summaryLabel = element('label', 'Summary')
    const summary = element('textarea')
    summary.maxLength = 400
    summary.rows = 3
    summary.value = existing?.summary || ''
    summaryLabel.append(summary)
    const bodyLabel = element('label', 'Body (plain text; separate paragraphs with a blank line)')
    const content = element('textarea')
    content.maxLength = 20_000
    content.rows = 8
    content.value = existing?.body || ''
    bodyLabel.append(content)
    const image = ui.field('Image URL (HTTPS, optional)', existing?.image || '')
    image.input.maxLength = 1_500_000
    const assetLabel = element('label', 'Or choose an imported image')
    const assetSelect = element('select')
    assetSelect.append(element('option', 'Choose an image…'))
    editor.Assets.getAll().forEach((asset: Asset, index: number) => {
      const option = element('option', `Image ${index + 1}`)
      option.value = asset.getSrc()
      assetSelect.append(option)
    })
    assetSelect.onchange = () => {
      if (assetSelect.value && assetSelect.selectedIndex > 0) image.input.value = assetSelect.value
    }
    assetLabel.append(assetSelect)
    const stateLabel = element('label', undefined, 'cms-publish-state')
    const included = element('input')
    included.type = 'checkbox'
    included.checked = existing?.published || false
    stateLabel.append(included, document.createTextNode('Include in website (otherwise keep as draft)'))
    let slugTouched = !!existing
    slug.input.oninput = () => { slugTouched = true }
    title.input.oninput = () => {
      if (!slugTouched) {
        slug.input.value = title.input.value
          .toLowerCase()
          .normalize('NFKD')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48)
          .replace(/-$/, '')
      }
    }
    const submit = element('button', 'Save entry', 'primary')
    submit.type = 'submit'
    form.append(
      title.wrapper,
      slug.wrapper,
      summaryLabel,
      bodyLabel,
      image.wrapper,
      assetLabel,
      stateLabel,
      element('p', 'Content changes create a recovery checkpoint and reset canvas undo. Published detail content is edited here, while the shared header and footer remain editable on the canvas.'),
      submit,
    )
    form.addEventListener('submit', event => {
      event.preventDefault()
      const entry: CmsEntry = {
        id: existing?.id || crypto.randomUUID(),
        title: title.input.value.trim(),
        slug: slug.input.value.trim(),
        summary: summary.value,
        body: content.value,
        image: image.input.value.trim(),
        published: included.checked,
      }
      const next = cms.get()
      const target = next.collections.find(item => item.id === collectionId)!
      if (existing) target.entries = target.entries.map(item => item.id === existing.id ? entry : item)
      else target.entries.push(entry)
      submit.disabled = true
      ctx.applyCms(next)
        .then(() => {
          ui.closeDialog()
          ui.notify('Content saved. Collection lists and included detail pages are up to date.')
        })
        .catch(ui.report)
        .finally(() => { submit.disabled = false })
    })
    body.append(form)
    if (existing) {
      body.append(ui.button('Delete entry', () => ui.confirmAction(
        'Delete CMS entry?',
        'This removes the entry and its generated detail page. Restore earlier content through project Recovery history.',
        async () => {
          const next = cms.get()
          const target = next.collections.find(item => item.id === collectionId)!
          target.entries = target.entries.filter(item => item.id !== existing.id)
          await ctx.applyCms(next)
        },
      )))
    }
    title.input.focus()
  }

  return {
    manageCssPlugins,
    editCustomCss,
    insertEmbed,
    insertCustomHtml,
    manageBreakpoints,
    addToken,
    addRemoteAsset,
    editCmsEntry,
  }
}
