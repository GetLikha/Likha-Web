/**
 * @fileoverview Site Dashboard entrypoint (`/dashboard`) for listing, searching,
 * creating, duplicating, importing, exporting, restoring history, and deleting
 * Likha Web projects in both local and cloud modes.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './dashboard.scss'
import './ui/command-palette.scss'
import './ui/motion.scss'
import { applyTheme, setTheme } from './ui/theme'
import { applyMotionPreference, installPageTransitions, staggerCards } from './ui/motion'
import { installIcons } from './ui/icons'
import { ProjectListing, ProjectRecord, ProjectRepository } from './project-store'
import { api, currentAccount, openRepository, platform, signOut } from './platform-client'
import { acceptCollabInvite } from './collab-client'
import { MAX_PROJECT_BYTES, parseProject, serializeProject, validateProject } from './project-format'
import { baseCss, createTemplate, templateCatalog, TemplateId } from './templates'
import { filterProjects, projectName, projectSummary } from './dashboard-data'
import { Command, createCommandPalette } from './ui/command-palette'
import { $, downloadBlob, element } from './shared/dom'

let store: ProjectRepository
const dialog = $<HTMLDialogElement>('dialog')
let records: ProjectListing[] = []
let busy = false
let loading = false
installIcons(document.body)
applyTheme()
applyMotionPreference()
installPageTransitions()
function message(value: string, error = false) {
  $('status').textContent = value; $('status').classList.toggle('error', error)
  if (error && dialog.open) {
    let notice = $('dialog-body').querySelector<HTMLElement>('.dialog-error')
    if (!notice) { notice = element('p', '', 'dialog-error'); notice.setAttribute('role', 'alert'); $('dialog-body').prepend(notice) }
    notice.textContent = value
  }
}
async function run(task: () => Promise<void>) {
  if (busy) return
  busy = true
  document.body.setAttribute('aria-busy', 'true')
  try { await task() } catch (error) { message(error instanceof Error ? error.message : 'The operation failed. Your existing projects remain saved.', true) }
  finally { busy = false; document.body.removeAttribute('aria-busy') }
}
function button(text: string, task: () => Promise<void> | void, className?: string) {
  const node = element('button', text, className)
  node.type = 'button'
  node.addEventListener('click', () => { void run(async () => { await task() }) })
  return node
}
function modal(title: string) {
  if (dialog.open) dialog.close()
  $('dialog-title').textContent = title
  $('dialog-body').replaceChildren()
  dialog.showModal()
  return $('dialog-body')
}
function download(record: ProjectRecord) {
  downloadBlob(`${record.name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}.likha.json`, serializeProject(record.name, record.data), 'application/json')
}
function nameDialog(title: string, initial: string, task: (name: string) => Promise<void>) {
  const body = modal(title)
  const form = element('form')
  const label = element('label', 'Site name')
  const input = element('input'); input.required = true; input.maxLength = 120; input.value = initial
  label.append(input)
  const submit = element('button', 'Continue', 'primary'); submit.type = 'submit'
  form.append(label, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    let name: string
    try { name = projectName(input.value) } catch (error) { input.setCustomValidity((error as Error).message); input.reportValidity(); return }
    void run(async () => { await task(name); dialog.close() })
  })
  input.oninput = () => input.setCustomValidity('')
  body.append(form); input.focus(); input.select()
}
async function fresh(record: ProjectListing) {
  const current = await store.get(record.id)
  if (!current) throw new Error('This site was removed in another tab. Refresh your sites.')
  return current
}
async function history(record: ProjectListing) {
  const revisions = await store.history(record.id)
  const body = modal(`Version history · ${record.name}`)
  body.append(element('p', `The latest ${store.historyVersions} saved versions are kept ${store.kind === 'cloud' ? 'in your private workspace' : 'in this browser'}. Restoring creates a new version; it does not rewrite history. Download backups for independent safekeeping.`))
  for (const revision of revisions) {
    const row = element('article', undefined, 'history-row')
    row.append(element('strong', `Version ${revision.revision}`), element('small', new Date(revision.updatedAt).toLocaleString()))
    row.append(button('Download', async () => { const saved = await store.version(record.id, revision.revision); if (!saved) throw new Error('This version is no longer retained.'); download(saved) }))
    if (revision.revision !== record.revision) row.append(button('Restore…', () => {
      const content = modal(`Restore version ${revision.revision}?`)
      content.append(element('p', 'Current saved work remains in version history. An unsaved editor in another tab will need to reopen this site.'))
      content.append(button('Restore version', async () => {
        const latest = await fresh(record)
        if (latest.revision !== record.revision) throw new Error('This site changed while history was open. Refresh and choose a version again.')
        const saved = await store.version(record.id, revision.revision)
        if (!saved) throw new Error('This version is no longer retained.')
        validateProject(saved.data)
        await store.save({ ...latest, name: saved.name, data: saved.data }, latest.revision)
        dialog.close(); await refresh()
      }, 'primary'))
    }))
    body.append(row)
  }
}
function render() {
  const visible = filterProjects(records, $<HTMLInputElement>('search').value, $<HTMLSelectElement>('sort').value)
  $('site-count').textContent = String(records.length)
  $('site-grid').replaceChildren()
  $('empty').hidden = records.length > 0
  message(records.length ? `${visible.length} ${visible.length === 1 ? 'site' : 'sites'}${visible.length !== records.length ? ' matching your search' : store.kind === 'cloud' ? ' in your workspace' : ' in this browser'}` : '')
  for (const record of visible) {
    const summary = projectSummary(record)
    const card = element('article', undefined, 'site-card')
    const link = element('a', undefined, 'site-preview'); link.href = `/editor?project=${encodeURIComponent(record.id)}`; link.setAttribute('aria-label', `Open ${record.name}`)
    const preview = element('div', undefined, 'project-overview')
    preview.append(element('small', 'PROJECT OVERVIEW'), element('strong', summary.heading), element('p', summary.excerpt || 'Your next chapter starts here.'))
    link.append(preview)
    const details = element('div', undefined, 'site-details')
    const title = element('a', record.name); title.href = link.href
    details.append(title, element('small', `${summary.pages} ${summary.pages === 1 ? 'page' : 'pages'} · Edited ${new Date(record.updatedAt).toLocaleDateString()}`))
    const actions = element('details', undefined, 'site-menu'); const toggle = element('summary', '•••'); toggle.setAttribute('aria-label', `Actions for ${record.name}`); actions.append(toggle)
    const menu = element('div', undefined, 'site-menu-items')
    menu.append(button('Rename', () => nameDialog('Rename site', record.name, async name => { await store.save({ ...await fresh(record), name }, record.revision); await refresh() })))
    menu.append(button('Duplicate', async () => { const current = await fresh(record); await store.save({ ...current, id: crypto.randomUUID(), name: `${current.name.slice(0, 115)} copy`, revision: 0 }, 0); await refresh() }))
    menu.append(button('Version history', () => history(record)), button('Download backup', async () => download(await fresh(record))))
    menu.append(button('Delete…', () => {
      const body = modal(`Delete ${record.name}?`)
      body.append(element('p', 'This deletes the site and its saved version history. Download a backup first if you want to keep a copy.'))
      body.append(button('Download backup', async () => download(await fresh(record))), button('Delete site', async () => { await store.remove(record.id, record.revision); dialog.close(); await refresh() }, 'danger'))
    }, 'danger'))
    actions.append(menu); details.append(actions); card.append(link, details); $('site-grid').append(card)
  }
  staggerCards($('site-grid'), '.site-card')
}
async function refresh() {
  if (loading) return
  loading = true
  try { records = await store.list(); render() } finally { loading = false }
}
function chooseTemplate(id?: TemplateId) {
  if (!store) { message('Open the workspace before creating a site.', true); return }
  const create = (templateId: TemplateId) => {
    const id = crypto.randomUUID()
    nameDialog('Name your new site', templateCatalog.find(template => template.id === templateId)!.defaultName, async name => {
      const data = createTemplate(templateId, baseCss)
      validateProject(data)
      const saved = await store.save({ id, name, revision: 0, updatedAt: '', data }, 0)
      location.assign(`/editor?project=${encodeURIComponent(saved.id)}`)
    })
  }
  if (id) { create(id); return }
  const body = modal('Choose your starting point')
  const list = element('div', undefined, 'template-options')
  templateCatalog.forEach(template => {
    const option = button(template.name, () => create(template.id))
    option.append(element('small', template.description)); list.append(option)
  })
  body.append(list)
}
for (const template of templateCatalog) {
  const card = element('article', undefined, `template-card ${template.id}`)
  const art = element('div', undefined, 'template-art')
  art.append(element('small', template.name.toUpperCase()), element('strong', template.headline), element('span', '+'))
  card.append(art, element('h3', template.name), element('p', template.description), button('Use template', () => chooseTemplate(template.id)))
  $('template-grid').append(card)
}
staggerCards($('template-grid'), '.template-card')
$('new-site').onclick = $('empty-new').onclick = () => chooseTemplate()
$('close-dialog').onclick = () => dialog.close()
$('refresh').onclick = () => { void run(refresh) }
$('search').oninput = render
$('sort').onchange = render
$('import').onclick = () => $<HTMLInputElement>('import-file').click()
$<HTMLInputElement>('import-file').onchange = event => { void run(async () => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > MAX_PROJECT_BYTES) throw new Error('Project exceeds the 8 MiB import limit.')
    const imported = parseProject(await file.text())
    await store.save({ id: crypto.randomUUID(), name: imported.name, data: imported.data, revision: 0, updatedAt: '' }, 0)
    await refresh()
    message('Imported as a separate site. Existing sites were preserved.')
  } finally { input.value = '' }
}) }
$('theme').onclick = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  setTheme(theme)
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dialog.open) void run(refresh) })
const palette = createCommandPalette(() => {
  const commands: Command[] = [
    { id: 'new', label: 'Create a new site', section: 'Actions', keywords: 'template', run: () => chooseTemplate() },
    { id: 'templates', label: 'Browse templates', section: 'Workspace', run: () => $('templates').scrollIntoView({ behavior: 'smooth' }) },
    { id: 'import', label: 'Import a project', section: 'Actions', keywords: 'backup json', run: () => $('import').click() },
    { id: 'refresh', label: 'Refresh sites', section: 'Actions', run: refresh },
    { id: 'theme', label: 'Switch appearance', section: 'Settings', keywords: 'theme light dark', run: () => $('theme').click() },
  ]
  for (const record of records) {
    commands.push({ id: `site-${record.id}`, label: record.name, section: 'Open site', run: () => location.assign(`/editor?project=${encodeURIComponent(record.id)}`) })
    commands.push({ id: `history-${record.id}`, label: `Version history · ${record.name}`, section: 'History', keywords: 'restore recovery', run: () => history(record) })
  }
  return commands
}, error => message(error instanceof Error ? error.message : 'The action could not be completed.', true))
$('command-search').addEventListener('click', palette.open)
void run(async () => {
  store = await openRepository()
  if (store.kind === 'cloud') {
    const account = currentAccount()!
    const collabCode = new URL(location.href).searchParams.get('collab')
    if (collabCode) {
      window.history.replaceState(null, '', '/dashboard')
      try {
        const joined = await acceptCollabInvite(collabCode)
        location.assign(`/editor?project=${encodeURIComponent(joined.projectId)}`)
        return
      } catch (error) {
        message(error instanceof Error ? error.message : 'Could not accept collaboration invitation.', true)
      }
    }
    $('workspace-status').textContent = account.email
    document.querySelector<HTMLElement>('.workspace-label strong')!.textContent = account.name
    document.querySelector<HTMLElement>('.edition')!.textContent = 'Private workspace'
    $('storage-note').textContent = 'Your sites are saved privately to your account. Download backups for independent safekeeping.'
    if (account.role === 'admin') { const admin = element('a', 'Administration'); admin.href = '/asensado/admin/'; document.querySelector('.sidebar-bottom')!.prepend(admin) }
    const accountButton = $('account'); accountButton.hidden = false
    accountButton.onclick = () => { void run(async () => {
      const body = modal('Your account')
      body.append(element('p', `${account.name} · ${account.email}`))
      body.append(element('p', 'Your sites belong to this account. Local-browser sites can be brought here by exporting and importing an editable backup.'))
      const settings = await platform()
      if (settings.googleEnabled && !account.googleLinked) {
        const link = element('a', 'Link Google sign-in for this email', 'account-link'); link.href = '/api/auth/google/start?link=1'; body.append(link)
      }
      if (account.googleLinked) body.append(element('p', 'Google sign-in is linked to this account.'))
      body.append(button('Sign out other devices', async () => {
        const result = await api<{ revoked: number }>('/api/auth/logout-others', 'POST', {})
        message(`${result.revoked} other ${result.revoked === 1 ? 'session' : 'sessions'} signed out. This device remains signed in.`)
        dialog.close()
      }))
      body.append(button('Sign out', signOut))
      if (account.role !== 'admin') body.append(button('Delete account…', () => {
        const content = modal('Delete your account?')
        content.append(element('p', 'This permanently deletes your cloud sites, version history and account access. Download independent backups before continuing. Type your exact account email below to confirm. A fresh sign-in is required.'))
        const form = element('form'); const label = element('label', 'Confirm account email'); const input = element('input'); input.type = 'email'; input.required = true; input.autocomplete = 'off'; label.append(input)
        const submit = element('button', 'Permanently delete account', 'danger'); submit.type = 'submit'; form.append(label, submit)
        form.onsubmit = event => { event.preventDefault(); void run(async () => { await api('/api/account', 'DELETE', { email: input.value }); location.assign('/signin') }) }
        content.append(form)
      }, 'danger'))
    }) }
  }
  await refresh()
})
