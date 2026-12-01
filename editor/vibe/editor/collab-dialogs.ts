/**
 * @fileoverview Cloud collaboration modal dialogs for Likha Web (`/editor`).
 *
 * Provides the Share / Collaborators dialog (invite by email with editor/viewer
 * roles, revoke pending invites, change roles, remove members) and the bounded
 * per-site Chat dialog (plain-text escaped, max 100 retained messages).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import {
  CollabChatMessage,
  createProjectInvite,
  listProjectChat,
  listProjectMembers,
  postProjectChat,
  removeProjectMember,
  revokeProjectInvite,
  updateMemberRole,
} from '../collab-client'
import { element } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

export interface CollabDialogHost {
  ui: DialogUi
  getProjectId: () => string
  getCurrentUserId: () => string
}

/** Opens the Share & Collaborators dialog for a cloud project. */
export async function openShareDialog(host: CollabDialogHost): Promise<void> {
  const projectId = host.getProjectId()
  const body = host.ui.openDialog('Share & collaborators')
  body.append(element('p', 'Loading collaborators…'))
  try {
    const state = await listProjectMembers(projectId)
    body.replaceChildren()
    body.append(element('p', 'Invite collaborators by email with Editor or Viewer access. Presence and chat stay private to this workspace and are never included in exported websites.'))

    if (state.role === 'owner') {
      const form = element('form')
      const emailField = host.ui.field('Collaborator email (optional — leave blank for link-only invite)', '')
      emailField.input.type = 'email'
      emailField.input.maxLength = 254
      const roleLabel = element('label', 'Role')
      const roleSelect = element('select')
      const editorOpt = element('option', 'Editor (can edit and save)')
      editorOpt.value = 'editor'
      const viewerOpt = element('option', 'Viewer (read-only + chat)')
      viewerOpt.value = 'viewer'
      roleSelect.append(editorOpt, viewerOpt)
      roleLabel.append(roleSelect)
      const submit = element('button', 'Create invite link', 'primary')
      submit.type = 'submit'
      const resultBox = element('div')
      form.append(emailField.wrapper, roleLabel, submit, resultBox)
      form.addEventListener('submit', async event => {
        event.preventDefault()
        try {
          const created = await createProjectInvite(projectId, {
            email: emailField.input.value.trim() || undefined,
            role: roleSelect.value === 'viewer' ? 'viewer' : 'editor',
            days: 7,
          })
          resultBox.replaceChildren()
          const msg = element('p', `Invite created (${created.role}, expires in 7 days). Share this link privately:`)
          const urlInput = element('input')
          urlInput.readOnly = true
          urlInput.value = created.url
          const copyBtn = host.ui.button('Copy invite link', async () => {
            await navigator.clipboard?.writeText(created.url)
            host.ui.notify('Collaboration invite link copied.')
          })
          resultBox.append(msg, urlInput, copyBtn)
        } catch (error) {
          host.ui.report(error)
        }
      })
      body.append(form)
    }

    body.append(element('h3', 'Current members'))
    for (const member of state.members) {
      const row = element('div', undefined, 'collab-member-row')
      const info = element('div')
      info.append(element('strong', member.name), element('small', `${member.email} · ${member.role}`))
      row.append(info)
      if (state.role === 'owner' && member.role !== 'owner') {
        const actions = element('div')
        const roleBtn = host.ui.button(member.role === 'editor' ? 'Make viewer' : 'Make editor', async () => {
          await updateMemberRole(projectId, member.id, member.role === 'editor' ? 'viewer' : 'editor')
          await openShareDialog(host)
        })
        const removeBtn = host.ui.button('Remove', async () => {
          await removeProjectMember(projectId, member.id)
          host.ui.notify(`Removed ${member.name} from this site.`)
          await openShareDialog(host)
        })
        actions.append(roleBtn, removeBtn)
        row.append(actions)
      } else if (member.id === host.getCurrentUserId() && member.role !== 'owner') {
        row.append(host.ui.button('Leave site', async () => {
          await removeProjectMember(projectId, member.id)
          location.assign('/dashboard')
        }))
      }
      body.append(row)
    }

    if (state.role === 'owner' && state.invites.length) {
      body.append(element('h3', 'Pending invitations'))
      for (const inv of state.invites) {
        const row = element('div', undefined, 'collab-member-row')
        const info = element('div')
        info.append(
          element('strong', inv.email || 'Link invitation'),
          element('small', `${inv.role} · expires ${new Date(inv.expiresAt * 1000).toLocaleDateString()}`),
        )
        const revokeBtn = host.ui.button('Revoke', async () => {
          await revokeProjectInvite(projectId, inv.id)
          host.ui.notify('Invitation revoked.')
          await openShareDialog(host)
        })
        row.append(info, revokeBtn)
        body.append(row)
      }
    }
  } catch (error) {
    host.ui.report(error)
  }
}

/** Opens the bounded per-site collaborator Chat dialog and returns an append hook for live messages. */
export async function openChatDialog(host: CollabDialogHost): Promise<(msg: CollabChatMessage) => void> {
  const projectId = host.getProjectId()
  const body = host.ui.openDialog('Site chat')
  body.append(element('p', 'Private collaborator chat for this site (keeps the latest 100 messages; never exported).'))
  const list = element('div', undefined, 'collab-chat-list')
  list.append(element('p', 'Loading messages…'))
  const form = element('form')
  const input = element('input')
  input.type = 'text'
  input.maxLength = 500
  input.required = true
  input.placeholder = 'Write a message to collaborators…'
  const send = element('button', 'Send', 'primary')
  send.type = 'submit'
  form.append(input, send)
  body.append(list, form)

  const seenIds = new Set<string>()
  const appendMessage = (msg: CollabChatMessage) => {
    if (seenIds.has(msg.id)) return
    seenIds.add(msg.id)
    const item = element('article', undefined, 'collab-chat-msg')
    const header = element('header')
    header.append(element('strong', msg.userName), element('span', new Date(msg.createdAt * 1000).toLocaleTimeString()))
    const text = element('p', msg.body)
    item.append(header, text)
    list.append(item)
    list.scrollTop = list.scrollHeight
  }

  try {
    const res = await listProjectChat(projectId)
    list.replaceChildren()
    if (!res.messages.length) list.append(element('p', 'No messages yet. Say hello!'))
    res.messages.forEach(appendMessage)
  } catch (error) {
    host.ui.report(error)
  }

  form.addEventListener('submit', async event => {
    event.preventDefault()
    const text = input.value.trim()
    if (!text) return
    input.disabled = true
    try {
      const res = await postProjectChat(projectId, text)
      if (!seenIds.size) list.replaceChildren()
      appendMessage(res.message)
      input.value = ''
    } catch (error) {
      host.ui.report(error)
    } finally {
      input.disabled = false
      input.focus()
    }
  })

  return appendMessage
}
