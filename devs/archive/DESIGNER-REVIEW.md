# Designer sidebar and icon review

The fork owner authorized publishing this update without waiting for manual review on 2026-11-29. These scenarios remain recommended acceptance checks. GitHub tracking: [designer review issue](https://github.com/Asensado/Silex-Vibe/issues/1).

## What changed

The designer now uses an original vertical icon rail with persistent access to Add, Navigator, Pages, Components, CMS, Assets and Site tools. The rail remains available when the adjacent panel is collapsed. The inspector has actual Style and Settings tabs; element attributes and arrange actions are separated from styling. Spacing and size controls use native GrapesJS property models, so existing CSS and responsive overrides are preserved. A current-page selector and searchable properties/layers improve navigation.

The missing inherited icons came from the engine's default Font Awesome CDN stylesheet being blocked by the platform CSP. The Vibe entry explicitly disables that request. An original inline-SVG registry covers every legacy font-icon class referenced by the installed engine and updates newly rendered carets and visibility controls. Block cards and homepage features also use local SVGs. No new icon font, third-party asset, dependency or weaker CSP was introduced.

Reference interaction patterns: [Webflow's Navigator](https://help.webflow.com/hc/en-us/articles/33961320786451-Navigator) and [Style panel overview](https://help.webflow.com/hc/en-us/articles/33961362040723-Style-panel-overview). Silex Vibe retains its own branding and original icons; this is not a copy of proprietary artwork or a claim of feature parity.

## Manual checks requested

1. Refresh the editor at `http://127.0.0.1:6806/editor`. Open each rail panel, close/reopen it, and change pages through the top selector. Confirm the workspace feels clear and the canvas remains usable.
2. Select text, a container and an image. Switch between Style and Settings; check native attributes, duplicate/delete and movement actions. Try the keyboard arrows on inspector tabs and the tool rail.
3. Inspect layer carets, visibility controls, element-card icons, Save/Preview/Export and undo/redo in light and dark themes. Expand/collapse a layer and toggle its visibility; the icon should update rather than disappear.
4. Search style properties for `padding`, clear the search, then search `no-such-property`. Try a layer name and an unknown layer name. Check that clearing restores the normal controls/hierarchy.
5. Try spacing values `0`, an empty field, `abc`, and `100000`. Confirm the engine gives understandable behavior and does not lose unrelated work. Switch breakpoints and confirm edits remain scoped as expected.
6. On a phone, open and close the insert/inspector panels, insert an element, edit text and styles, save, and reopen. Export an editable backup before trying destructive operations.

For future upstream contributions, the repository's AGENTS.md states: **“Do not push anything until your user has tested these cases by hand, on your last change.”** The owner superseded this publication gate for the fork in this session. Automated checks and agent-driven screenshots do not establish human review. If contributing upstream later, follow its contribution policy, understand the submitted source, and use the [Silex documentation](https://docs.silex.me/) as needed.
