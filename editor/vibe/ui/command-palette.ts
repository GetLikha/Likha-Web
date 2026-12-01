// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
export interface Command {
  id: string
  label: string
  section: string
  keywords?: string
  disabled?: () => boolean
  run: () => unknown
}
export function searchCommands(commands: Command[], query: string): Command[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return commands.filter(command => terms.every(term => `${command.label} ${command.section} ${command.keywords || ''}`.toLocaleLowerCase().includes(term)))
    .sort((a, b) => Number(b.label.toLocaleLowerCase().startsWith(query.trim().toLocaleLowerCase())) - Number(a.label.toLocaleLowerCase().startsWith(query.trim().toLocaleLowerCase())))
    .slice(0, 40)
}
export function createCommandPalette(commands: () => Command[], onError: (error: unknown) => void) {
  const dialog = document.createElement('dialog'); dialog.className = 'vibe-command-palette'
  dialog.setAttribute('aria-label', 'Search pages, tools and settings')
  const top = document.createElement('div'); top.className = 'command-search'
  const label = document.createElement('label'); label.textContent = 'Search pages, tools and settings'; label.className = 'command-label'; label.htmlFor = 'vibe-command-input'
  const input = document.createElement('input'); input.id = 'vibe-command-input'; input.type = 'search'; input.placeholder = 'Where would you like to go?'
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', 'vibe-command-results'); input.setAttribute('aria-expanded', 'false')
  const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Esc'; close.setAttribute('aria-label', 'Close command search')
  const results = document.createElement('div'); results.id = 'vibe-command-results'; results.setAttribute('role', 'listbox'); results.setAttribute('aria-label', 'Search results')
  const status = document.createElement('p'); status.className = 'command-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite')
  const hint = document.createElement('p'); hint.className = 'command-hint'; hint.textContent = '↑ ↓ to navigate · Enter to open · Esc to close'
  top.append(label, input, close); dialog.append(top, results, status, hint); document.body.append(dialog)
  let matches: Command[] = []
  let active = -1
  let restoreFocus: HTMLElement | null = null
  const select = (index: number) => {
    active = index
    Array.from(results.children).forEach((node, position) => node.setAttribute('aria-selected', String(position === active)))
    if (active >= 0) { input.setAttribute('aria-activedescendant', `vibe-command-${active}`); results.children[active]?.scrollIntoView?.({ block: 'nearest' }) }
    else input.removeAttribute('aria-activedescendant')
  }
  const dismiss = () => { if (dialog.open) dialog.close(); input.setAttribute('aria-expanded', 'false'); restoreFocus?.focus() }
  const execute = (index: number) => {
    const command = matches[index]
    if (!command || command.disabled?.()) return
    dismiss()
    Promise.resolve().then(command.run).catch(onError)
  }
  const render = () => {
    matches = searchCommands(commands(), input.value)
    results.replaceChildren()
    matches.forEach((command, index) => {
      const item = document.createElement('div'); item.id = `vibe-command-${index}`; item.setAttribute('role', 'option'); item.setAttribute('aria-disabled', String(!!command.disabled?.()))
      const name = document.createElement('span'); name.textContent = command.label
      const section = document.createElement('small'); section.textContent = command.section
      item.append(name, section)
      item.addEventListener('click', () => execute(index))
      results.append(item)
    })
    status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}` : 'No results. Try a page name, tool or style property.'
    select(matches.findIndex(command => !command.disabled?.()))
  }
  const open = () => {
    if (dialog.open) { dismiss(); return }
    restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    input.value = ''; render(); dialog.showModal(); input.setAttribute('aria-expanded', 'true'); input.focus()
  }
  const shortcut = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); event.stopPropagation(); open() }
  }
  input.addEventListener('input', render)
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); execute(active) }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const enabled = matches.map((command, index) => command.disabled?.() ? -1 : index).filter(index => index >= 0)
      if (!enabled.length) return
      const at = enabled.indexOf(active)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length
      select(enabled[next])
    }
  })
  close.addEventListener('click', dismiss)
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss() })
  dialog.addEventListener('click', event => { if (event.target === dialog) dismiss() })
  document.addEventListener('keydown', shortcut, true)
  return { open, shortcut, dispose() { document.removeEventListener('keydown', shortcut, true); dialog.remove() } }
}
