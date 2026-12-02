/**
 * @fileoverview Operator Administration entrypoint (`/asensado/admin/`) for
 * monitoring D1 project storage budgets, managing beta invitations, and
 * approving/blocking non-admin accounts.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './dashboard.scss'
import './admin.scss'
import './ui/motion.scss'
import { applyTheme } from './ui/theme'
import { applyMotionPreference, installPageTransitions, staggerCards } from './ui/motion'
import { api, currentAccount, openRepository } from './platform-client'
import { $, element } from './shared/dom'
import { renderErrorWithSupport } from './ui/error-banner'

interface AdminOverviewResponse {
  users: Array<{ id: string; email: string; role: string; status: string }>
  projectStorage: { bytes: number; versions: number }
  storageLimit: number
}

interface AdminInvitesResponse {
  invites: Array<{ id: string; email: string | null; uses: number; max_uses: number; expires_at: number; revoked: number }>
}

let ready = false
let busy = false
function message(text: string, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error) }
async function run(action: () => Promise<void>) {
  if (busy) return
  busy = true
  document.body.setAttribute('aria-busy', 'true')
  try { await action() } catch (error) { $('status').classList.add('error'); renderErrorWithSupport($('status'), error, { surface: 'admin' }) }
  finally { busy = false; document.body.removeAttribute('aria-busy') }
}
async function refresh() {
  const [overview, invitations] = await Promise.all([
    api<AdminOverviewResponse>('/api/admin/overview'),
    api<AdminInvitesResponse>('/api/admin/invites'),
  ])
  const bytes = Number(overview.projectStorage.bytes)
  const budget = Number(overview.storageLimit)
  const percent = budget > 0 ? Math.min(100, Math.max(0, bytes / budget * 100)) : 0
  $('storage-usage').textContent = `${(bytes / 1048576).toFixed(2)} MiB of ${(budget / 1048576).toFixed(0)} MiB application budget · ${overview.projectStorage.versions} saved versions`
  $<HTMLMeterElement>('storage-meter').value = percent
  $('users-list').replaceChildren()
  for (const user of overview.users) {
    const row = element('article', ''); row.className = 'admin-row'
    const identity = element('div', ''); identity.append(element('strong', user.email), element('small', `${user.role} · ${user.status}`)); row.append(identity)
    if (user.role !== 'admin') {
      const action = element('button', user.status === 'blocked' ? 'Approve account' : 'Block account')
      action.onclick = () => { void run(async () => { await api(`/api/admin/users/${encodeURIComponent(user.id)}`, 'PATCH', { status: user.status === 'blocked' ? 'approved' : 'blocked' }); await refresh() }) }
      row.append(action)
    }
    $('users-list').append(row)
  }
  staggerCards($('users-list'), '.admin-row')
  $('invite-list').replaceChildren()
  for (const invite of invitations.invites) {
    const row = element('article', ''); row.className = 'admin-row'
    const details = element('div', ''); details.append(element('strong', invite.email || 'Anyone with this code'), element('small', `${invite.uses}/${invite.max_uses} uses · Expires ${new Date(invite.expires_at * 1000).toLocaleDateString()}${invite.revoked ? ' · Revoked' : ''}`)); row.append(details)
    if (!invite.revoked && invite.uses < invite.max_uses && invite.expires_at * 1000 > Date.now()) {
      const revoke = element('button', 'Revoke')
      revoke.onclick = () => { void run(async () => { await api(`/api/admin/invites/${encodeURIComponent(invite.id)}`, 'DELETE', {}); await refresh() }) }
      row.append(revoke)
    }
    $('invite-list').append(row)
  }
  message(percent >= 50 ? 'Project payload storage has reached at least half of the application budget. Review old sites and backups before increasing usage.' : 'Showing current application records.')
}
$('refresh').onclick = () => { if (ready) void run(refresh) }
$<HTMLFormElement>('invite-form').onsubmit = event => {
  event.preventDefault()
  if (!ready) return
  void run(async () => {
    const result = await api<{ url: string }>('/api/admin/invites', 'POST', { email: $<HTMLInputElement>('invite-email').value.trim(), maxUses: Number($<HTMLInputElement>('invite-uses').value), days: Number($<HTMLInputElement>('invite-days').value) })
    $<HTMLInputElement>('invite-url').value = result.url
    $('created-invite').hidden = false
    await refresh(); message('Invitation created. Copy the private link before leaving this page.')
  })
}
$('copy-invite').onclick = () => { void run(async () => {
  const input = $<HTMLInputElement>('invite-url')
  try { await navigator.clipboard.writeText(input.value); message('Invitation link copied.') }
  catch { input.focus(); input.select(); message('Select and copy the invitation link manually.') }
}) }
applyTheme()
applyMotionPreference()
installPageTransitions()
void run(async () => {
  const store = await openRepository()
  if (store.kind !== 'cloud') { message('Administration requires the configured cloud platform. This deployment is the local edition.', true); return }
  if (currentAccount()?.role !== 'admin') { message('This account does not have administrator access.', true); return }
  ready = true; $('admin-content').hidden = false; await refresh()
})
