/**
 * @fileoverview Shared modal dialog, toast notification, and button-action
 * helpers for the Likha Web visual editor (`editor/vibe/index.ts` and
 * `editor/vibe/editor/*`).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { $, element } from '../shared/dom'
import { renderErrorWithSupport } from '../ui/error-banner'

const NOTICE_AUTO_DISMISS_MS = 7_000

export interface DialogUi {
  modal: HTMLDialogElement
  notify: (message: string, persistent?: boolean) => void
  report: (error: unknown) => void
  action: (target: HTMLElement, run: () => unknown) => void
  button: (text: string, run: () => unknown, primary?: boolean) => HTMLButtonElement
  openDialog: (title: string) => HTMLElement
  closeDialog: () => void
  field: (label: string, value?: string) => { wrapper: HTMLLabelElement; input: HTMLInputElement }
  askName: (title: string, initial: string, next: (name: string) => unknown) => void
  confirmAction: (title: string, message: string, next: () => unknown) => void
}

/**
 * Binds toast notifications, error reporting, and accessible `<dialog>` helpers
 * to the editor shell DOM.
 */
export function createDialogUi(): DialogUi {
  const modal = $<HTMLDialogElement>('modal')
  let noticeTimer: ReturnType<typeof setTimeout> | undefined

  const notify = (message: string, persistent = false): void => {
    clearTimeout(noticeTimer)
    $('notice').textContent = message
    $('notice').hidden = false
    if (!persistent) {
      noticeTimer = setTimeout(() => { $('notice').hidden = true }, NOTICE_AUTO_DISMISS_MS)
    }
  }

  const report = (error: unknown): void => {
    clearTimeout(noticeTimer)
    renderErrorWithSupport($('notice'), error, { surface: 'editor' })
    $('notice').hidden = false
    if (modal.open) {
      let notice = $('modal-body').querySelector<HTMLElement>('.vibe-inline-error')
      if (!notice) {
        notice = element('p', '', 'vibe-inline-error')
        notice.setAttribute('role', 'alert')
        $('modal-body').prepend(notice)
      }
      renderErrorWithSupport(notice, error, { surface: 'editor', action: $('modal-title').textContent || undefined })
    }
  }

  const action = (target: HTMLElement, run: () => unknown): void => {
    target.addEventListener('click', () => { Promise.resolve().then(run).catch(report) })
  }

  const button = (text: string, run: () => unknown, primary = false): HTMLButtonElement => {
    const btn = element('button', text, primary ? 'primary' : '')
    action(btn, run)
    return btn
  }

  const openDialog = (title: string): HTMLElement => {
    if (modal.open) modal.close()
    $('modal-title').textContent = title
    $('modal-body').replaceChildren()
    modal.showModal()
    return $('modal-body')
  }

  const closeDialog = (): void => {
    if (modal.open) modal.close()
  }

  const field = (label: string, value = ''): { wrapper: HTMLLabelElement; input: HTMLInputElement } => {
    const wrapper = element('label', label)
    const input = element('input')
    input.value = value
    input.maxLength = 120
    wrapper.append(input)
    return { wrapper, input }
  }

  const askName = (title: string, initial: string, next: (name: string) => unknown): void => {
    const body = openDialog(title)
    const form = element('form')
    const { wrapper, input } = field('Name', initial)
    input.required = true
    const submit = element('button', 'Continue', 'primary')
    submit.type = 'submit'
    form.append(wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      const name = input.value.trim()
      if (!name) {
        input.setCustomValidity('Enter a name.')
        input.reportValidity()
        return
      }
      modal.close()
      Promise.resolve().then(() => next(name)).catch(report)
    })
    input.oninput = () => input.setCustomValidity('')
    body.append(form)
    input.focus()
    input.select()
  }

  const confirmAction = (title: string, message: string, next: () => unknown): void => {
    const body = openDialog(title)
    body.append(
      element('p', message),
      button('Confirm', () => { modal.close(); return next() }, true),
      button('Cancel', () => modal.close()),
    )
  }

  return { modal, notify, report, action, button, openDialog, closeDialog, field, askName, confirmAction }
}
