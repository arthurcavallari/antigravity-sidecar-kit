export default {
  id: 'components-context-menu',
  route: '/components/context-menu/',
  section: 'UI Components',
  title: 'Context Menu',
  description:
    'Opens a floating menu (`openContextMenu`, `closeContextMenu`) at the pointer or below an anchor element, with icons, checkmarks, separators, danger items and arrow-key navigation.',
  uiModules: ['overlays', 'tabs', 'controls'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['openContextMenu', 'closeContextMenu'],
  },
  demos: [
    {
      id: 'context-menu-live',
      heading: 'Context Menu Anatomy & Live Trigger',
      description:
        'Click the primary button to anchor below an element, or right-click the card surface to position at pointer coordinates.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<button id="actions-btn" type="button" class="agy-btn agy-btn-secondary">Actions</button>`,
        },
        {
          label: 'AgyUI.openContextMenu',
          lang: 'js',
          code: `const { openContextMenu } = window.AgyUI;

actionsBtn.addEventListener('click', (event) => {
  openContextMenu(event.currentTarget, [
    { id: 'pin', label: 'Pin Tab', icon: 'keep', checked: isPinned, onClick: togglePin },
    { id: 'open', label: 'Open in Browser', icon: 'open_in_new', onClick: openExternal },
    { separator: true },
    { id: 'stop', label: 'Stop Daemon', icon: 'delete', danger: true, onClick: stopDaemon },
  ]);
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'context-menu-api',
      heading: 'Context Menu API (`window.AgyUI`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['openContextMenu', 'openContextMenu(anchorOrEvent, items = []) -> HTMLElement | null', 'Closes any open menu, then appends a `role="menu"` `.agy-context-menu` to `document.body`. With a pointer event, positions at `clientX`/`clientY` and calls `preventDefault()` + `stopPropagation()` on it (suppresses the native menu). With an element, positions at its bottom-left + 4px. Clamps the position assuming a 196×180px menu, so taller menus can overflow near the bottom edge. Falsy items are skipped; returns `null` (and opens nothing) if none remain. Focuses the first enabled item.'],
        ['closeContextMenu', 'closeContextMenu(restoreFocus = false) -> void', 'Removes the active `.agy-context-menu`, detaches document listeners, and optionally restores focus to the element that had focus when the menu opened (falling back to the anchor or event target).'],
        ['MenuItem', '{ id?, label?, icon?, checked?, disabled?, danger?, separator?, onClick? }', '`label` is HTML-escaped. `icon` is an `iconSvg` name rendered at 15px. `checked: true` adds a trailing check icon (visual only). `disabled` sets `button.disabled` and skips the item in arrow-key order. `danger` adds `.danger` (`--agy-bad` text). `id` is written to `data-menu-id` and `data-menu-action`. `separator: true` renders a `role="separator"` rule and ignores the other keys. `onClick()` is called with no arguments after the menu closes.'],
      ],
    },
  ],
  a11y: [
    'Keys: `ArrowDown`/`ArrowUp` (wrap), `Home`, `End`, `Enter`/`Space` (activate the focused item), `Escape` (close and refocus the element that had focus when the menu opened). Navigation and activation keys only run while focus is inside the open menu; pressed elsewhere, they are left to the focused control.',
    'Activating an item does not restore focus, so move focus yourself in `onClick` if needed. `Tab` is not trapped and does not close the menu. A pointerdown outside the menu closes it.',
    '`checked` is visual only: items keep `role="menuitem"` and have no `aria-checked` or `menuitemcheckbox` role.',
  ],
};
