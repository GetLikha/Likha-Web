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
import type { OrganizationSummary } from './publish-client'
import { baseCss, createTemplate, templateCatalog, TemplateId } from './templates'
import { filterProjects, projectName, projectSummary } from './dashboard-data'
import { Command, createCommandPalette } from './ui/command-palette'
import { $, downloadBlob, element } from './shared/dom'
import { isFeatureEnabled } from './shared/feature-flags'
import { renderErrorWithSupport } from './ui/error-banner'

let store: ProjectRepository
const dialog = $<HTMLDialogElement>('dialog')
let records: ProjectListing[] = []
let organizations: OrganizationSummary[] = []
let activeOrgId = ''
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
function reportError(error: unknown) {
  $('status').classList.add('error')
  renderErrorWithSupport($('status'), error, { surface: 'dashboard' })
  if (dialog.open) {
    let notice = $('dialog-body').querySelector<HTMLElement>('.dialog-error')
    if (!notice) { notice = element('p', '', 'dialog-error'); notice.setAttribute('role', 'alert'); $('dialog-body').prepend(notice) }
    renderErrorWithSupport(notice, error, { surface: 'dashboard', action: $('dialog-title').textContent || undefined })
  }
}
async function run(task: () => Promise<void>) {
  if (busy) return
  busy = true
  document.body.setAttribute('aria-busy', 'true')
  try { await task() } catch (error) { reportError(error) }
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
async function assertValidProject(data: unknown): Promise<void> {
  const format = await import('./project-format')
  const validate: (value: unknown) => void = format.validateProject
  validate(data)
}
async function download(record: ProjectRecord) {
  const { serializeProject } = await import('./project-format')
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
        await assertValidProject(saved.data)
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
  try {
    if (store.kind === 'cloud' && activeOrgId) {
      const res = await api<{ projects: ProjectListing[] }>(`/api/projects?org=${encodeURIComponent(activeOrgId)}`)
      records = res.projects
    } else {
      records = await store.list()
    }
    render()
  } finally { loading = false }
}
function chooseTemplate(id?: TemplateId) {
  if (!store) { message('Open the workspace before creating a site.', true); return }
  const create = (templateId: TemplateId) => {
    const id = crypto.randomUUID()
    nameDialog('Name your new site', templateCatalog.find(template => template.id === templateId)!.defaultName, async name => {
      const data = createTemplate(templateId, baseCss)
      await assertValidProject(data)
      const record = { id, name, revision: 0, updatedAt: '', data }
      if (store.kind === 'cloud' && activeOrgId) {
        const res = await api<{ project: { id: string } }>(`/api/projects/${encodeURIComponent(id)}`, 'PUT', {
          name,
          expectedRevision: 0,
          orgId: activeOrgId,
          summary: projectSummary(record),
          data,
        })
        location.assign(`/editor?project=${encodeURIComponent(res.project.id)}`)
        return
      }
      const saved = await store.save(record, 0)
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
    const { MAX_PROJECT_BYTES, parseProject } = await import('./project-format')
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
  const navPlugins = document.getElementById('nav-plugins')
  if (navPlugins) navPlugins.hidden = !isFeatureEnabled('pluginMarketplace')

  store = await openRepository()
  if (store.kind === 'cloud') {
    const account = currentAccount()!
    const urlParams = new URL(location.href).searchParams
    const collabCode = urlParams.get('collab')
    const orgInviteCode = urlParams.get('org_invite')
    if (collabCode && isFeatureEnabled('collaboration')) {
      window.history.replaceState(null, '', '/dashboard')
      try {
        const { acceptCollabInvite } = await import('./collab-client')
        const joined = await acceptCollabInvite(collabCode)
        location.assign(`/editor?project=${encodeURIComponent(joined.projectId)}`)
        return
      } catch (error) {
        message(error instanceof Error ? error.message : 'Could not accept collaboration invitation.', true)
      }
    }
    if (orgInviteCode && isFeatureEnabled('organizations')) {
      window.history.replaceState(null, '', '/dashboard')
      try {
        const { acceptOrganizationInvite } = await import('./publish-client')
        const joined = await acceptOrganizationInvite(orgInviteCode)
        activeOrgId = joined.orgId
        message(`Joined organization "${joined.name}" as ${joined.role}.`)
      } catch (error) {
        message(error instanceof Error ? error.message : 'Could not accept organization invitation.', true)
      }
    }

    if (isFeatureEnabled('organizations')) {
      const pubClient = await import('./publish-client')
      const syncOrgSwitcher = async () => {
        const res = await pubClient.listOrganizations()
        organizations = res.organizations
        const switcher = $('org-switcher')
        const select = $<HTMLSelectElement>('org-select')
        switcher.hidden = false
        select.replaceChildren()
        const personalOpt = element('option', 'Personal workspace')
        personalOpt.value = ''
        select.append(personalOpt)
        organizations.forEach(org => {
          const opt = element('option', `${org.name} (${org.role})`)
          opt.value = org.id
          select.append(opt)
        })
        if (activeOrgId && !organizations.some(o => o.id === activeOrgId)) activeOrgId = ''
        select.value = activeOrgId
        const currentOrg = organizations.find(o => o.id === activeOrgId)
        $('org-manage').hidden = !currentOrg
        $('sites-heading').textContent = currentOrg ? `${currentOrg.name}.` : 'Your sites.'
      }

      const openManageOrgDialog = async () => {
        if (!activeOrgId) return
        const body = modal('Manage organization')
        body.append(element('p', 'Loading organization members and permissions…'))
        const data = await pubClient.listOrganizationMembers(activeOrgId)
        body.replaceChildren()
        body.append(element('p', `Your role: ${data.membership.role} · Publish: ${data.membership.canPublish ? 'Yes' : 'No'} · Invite: ${data.membership.canInvite ? 'Yes' : 'No'}`))

        if (data.membership.canInvite) {
          const form = element('form')
          const emailInput = element('input'); emailInput.type = 'email'; emailInput.placeholder = 'Teammate email (optional)'; emailInput.maxLength = 254
          const roleSelect = element('select')
          const roles: Array<['admin' | 'editor' | 'viewer', string]> = data.membership.role === 'owner'
            ? [['editor', 'Editor'], ['viewer', 'Viewer'], ['admin', 'Admin']]
            : [['editor', 'Editor'], ['viewer', 'Viewer']]
          roles.forEach(([val, label]) => { const o = element('option', label); o.value = val; roleSelect.append(o) })
          const pubCheck = element('input'); pubCheck.type = 'checkbox'; pubCheck.checked = true
          const pubLabel = element('label', ' Allow publishing'); pubLabel.prepend(pubCheck)
          const delCheck = element('input'); delCheck.type = 'checkbox'
          const delLabel = element('label', ' Allow deleting sites'); delLabel.prepend(delCheck)
          const submit = element('button', 'Create org invite link', 'primary'); submit.type = 'submit'
          const out = element('div')
          form.append(emailInput, roleSelect, pubLabel, delLabel, submit, out)
          form.onsubmit = event => {
            event.preventDefault()
            void run(async () => {
              const inv = await pubClient.createOrganizationInvite(activeOrgId, {
                email: emailInput.value.trim() || undefined,
                role: roleSelect.value as 'admin' | 'editor' | 'viewer',
                canPublish: pubCheck.checked,
                canDeleteSites: delCheck.checked,
                days: 7,
              })
              out.replaceChildren()
              const linkField = element('input'); linkField.readOnly = true; linkField.value = inv.url
              const note = inv.emailed
                ? `Invitation emailed to ${emailInput.value.trim()}. You can also copy this private link (expires in 7 days):`
                : 'Share this organization invite link privately (expires in 7 days):'
              const copyBtn = button('Copy link', async () => {
                try { await navigator.clipboard.writeText(inv.url); message('Organization invite link copied.') }
                catch { linkField.focus(); linkField.select(); message('Select and copy the link manually.') }
              })
              out.append(element('p', note), linkField, copyBtn)
            })
          }
          body.append(form)
        }

        body.append(element('h3', 'Members'))
        for (const m of data.members) {
          const row = element('div', undefined, 'collab-member-row')
          const info = element('div')
          info.append(
            element('strong', m.name),
            element('small', `${m.email} · ${m.role}${m.role === 'editor' ? ` (publish: ${m.canPublish ? 'yes' : 'no'}, delete: ${m.canDeleteSites ? 'yes' : 'no'})` : ''}`),
          )
          row.append(info)
          const canEdit = (data.membership.role === 'owner' && m.role !== 'owner')
            || (data.membership.role === 'admin' && (m.role === 'editor' || m.role === 'viewer'))
          if (canEdit) {
            const actions = element('div')
            if (m.role === 'editor') {
              actions.append(button(m.canPublish ? 'Revoke publish' : 'Grant publish', async () => {
                await pubClient.updateOrganizationMember(activeOrgId, m.id, { role: 'editor', canPublish: !m.canPublish, canDeleteSites: m.canDeleteSites })
                await openManageOrgDialog()
              }))
            }
            actions.append(button('Remove', async () => {
              await pubClient.removeOrganizationMember(activeOrgId, m.id)
              await openManageOrgDialog()
            }, 'danger'))
            row.append(actions)
          }
          body.append(row)
        }

        if (data.membership.canInvite && data.invites.length) {
          body.append(element('h3', 'Pending invitations'))
          for (const inv of data.invites) {
            const row = element('div', undefined, 'collab-member-row')
            row.append(element('span', `${inv.email || 'Link invite'} · ${inv.role}`))
            row.append(button('Revoke', async () => {
              await pubClient.revokeOrganizationInvite(activeOrgId, inv.id)
              await openManageOrgDialog()
            }))
            body.append(row)
          }
        }
      }

      $<HTMLSelectElement>('org-select').onchange = event => {
        activeOrgId = (event.target as HTMLSelectElement).value
        const currentOrg = organizations.find(o => o.id === activeOrgId)
        $('org-manage').hidden = !currentOrg
        $('sites-heading').textContent = currentOrg ? `${currentOrg.name}.` : 'Your sites.'
        void run(refresh)
      }
      $('org-new').onclick = () => {
        nameDialog('Create organization', 'My Team', async orgName => {
          const res = await pubClient.createOrganization(orgName)
          activeOrgId = res.organization.id
          await syncOrgSwitcher()
          await refresh()
          message(`Organization "${res.organization.name}" created.`)
        })
      }
      $('org-manage').onclick = () => { void run(openManageOrgDialog) }
      await syncOrgSwitcher()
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
      const connections = isFeatureEnabled('directPublishing')
        ? await import('./publish-client').then(m => m.getProviderConnections().catch(() => null))
        : null
      if (settings.googleEnabled && !account.googleLinked) {
        const link = element('a', 'Link Google sign-in for this email', 'account-link'); link.href = '/api/auth/google/start?link=1'; body.append(link)
      }
      if (account.googleLinked) body.append(element('p', 'Google sign-in is linked to this account.'))
      if (isFeatureEnabled('directPublishing') && settings.githubEnabled && !account.githubLinked) {
        const link = element('a', 'Link GitHub sign-in for this email', 'account-link'); link.href = '/api/auth/github/start?purpose=link'; body.append(link)
      }
      if (account.githubLinked) body.append(element('p', 'GitHub sign-in is linked to this account.'))
      if (connections && isFeatureEnabled('directPublishing')) {
        const { disconnectProvider } = await import('./publish-client')
        if (connections.github.connected) {
          body.append(element('p', `GitHub Publishing connected as @${connections.github.accountLabel}.`), button('Disconnect GitHub Publishing', async () => { await disconnectProvider('github'); dialog.close(); message('GitHub Publishing disconnected.') }))
        } else if (settings.githubEnabled) {
          const ghPub = element('a', 'Connect GitHub for Publishing', 'account-link'); ghPub.href = '/api/auth/github/start?purpose=publish'; body.append(ghPub)
        }
        if (connections.cloudflare.connected) {
          body.append(element('p', `Cloudflare Pages connected (${connections.cloudflare.accountLabel}).`), button('Disconnect Cloudflare Pages', async () => { await disconnectProvider('cloudflare'); dialog.close(); message('Cloudflare Pages disconnected.') }))
        }
      }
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
