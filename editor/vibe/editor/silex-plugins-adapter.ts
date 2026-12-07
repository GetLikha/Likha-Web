/**
 * @fileoverview Thin Likha adapter around read-only upstream Silex headless
 * GrapesJS plugins (`internal-links`, `img`, `flex`, `li`), keeping all
 * Likha-specific notification bridging and ordering outside `editor/grapesjs/*`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import flexPlugin from '~/editor/grapesjs/flex'
import imgPlugin from '~/editor/grapesjs/img'
import { internalLinksPlugin } from '~/editor/grapesjs/internal-links'
import liPlugin from '~/editor/grapesjs/li'

export interface SilexCorePluginsOptions {
  /** Bridges upstream Silex notification commands into Likha's toast UI. */
  onNotify?: (message: string) => void
}

interface NotificationCommandPayload {
  message?: unknown
}

/**
 * Registers the four upstream Silex core GrapesJS plugins in a deterministic,
 * non-conflicting order behind Likha's existing editor shell and inspector UI:
 *
 * 1. `internal-links`: URL / Email / Page link trait + automatic page-rename
 *    link rewriting and page-delete broken-link warnings.
 * 2. `img`: runs after `internal-links` so `<img>` components keep `<img>` tags
 *    (stripping `href` and `tag-name`), gain accessible `alt` + `decorative`
 *    (`alt=""`) traits, and show the contextual `Object` style sector.
 * 3. `flex`: dynamically toggles the `flex` Style Manager sector and its
 *    container vs. flex-item properties based on computed `display`.
 * 4. `li`: adds the contextual `List` style sector for `<ul>`, `<ol>`, `<li>`.
 */
export function createSilexCorePlugins(
  options: SilexCorePluginsOptions = {},
): Array<(editor: Editor) => void> {
  return [
    (editor: Editor) => {
      if (!editor.Commands.has('notifications:add')) {
        editor.Commands.add('notifications:add', {
          run(_ed: Editor, _sender: unknown, payload?: NotificationCommandPayload) {
            const message = typeof payload?.message === 'string' ? payload.message.trim() : ''
            if (message) options.onNotify?.(message)
          },
        })
      }
      internalLinksPlugin(editor, {})
    },
    (editor: Editor) => {
      imgPlugin(editor, {
        labelSrc: 'Image URL',
        placeholderSrc: 'https://…',
        labelDecorative: 'Decorative image',
      })
    },
    (editor: Editor) => {
      flexPlugin(editor)
    },
    (editor: Editor) => {
      liPlugin(editor)
    },
  ]
}
