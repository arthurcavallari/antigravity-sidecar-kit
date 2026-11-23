export default {
  id: 'components-context-menu',
  route: '/components/context-menu/',
  section: 'Components',
  title: 'Context Menu',
  description:
    'Viewport-clamped floating menu (`openContextMenu`, `closeContextMenu`) supporting pointer coordinates or anchor elements, checkmarks, icons, separators, danger items, and full keyboard navigation.',
  uiModules: ['overlays'],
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
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<button id="actions-btn" type="button" class="agy-btn agy-btn-secondary">Actions</button>`,
        },
        {
          label: 'AgyUI.html (JSX)',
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
        ['openContextMenu', 'openContextMenu(anchorOrEvent, items) -> HTMLElement | null', 'Closes any existing menu, renders `role="menu"`, clamps `left`/`top` inside viewport bounds, and focuses the first enabled `menuitem`.'],
        ['closeContextMenu', 'closeContextMenu(restoreFocus = false) -> void', 'Removes the active `.agy-context-menu`, detaches document listeners, and optionally restores focus to the trigger control.'],
        ['MenuItem', '{ id?, label?, icon?, checked?, disabled?, danger?, separator?, onClick? }', 'Item descriptor passed in the `items` array of `openContextMenu`.'],
      ],
    },
  ],
  a11y: [
    'Supports `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Space`, and `Escape` (`Escape` calls `closeContextMenu(true)` to return focus to the invoking control).',
  ],
};
