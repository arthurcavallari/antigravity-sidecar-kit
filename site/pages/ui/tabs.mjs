export default {
  id: 'components-tabs',
  route: '/components/tabs/',
  section: 'Components',
  title: 'Tabs & Tab Strip',
  description:
    'Horizontal pill and underline tab strips (`<agy-tab-strip>`, `<agy-tab>`) with hover close masks, inline rename, overflow popovers, and pointer drag-to-reorder.',
  uiModules: ['tabs', 'tab-drag'],
  subpaths: ['./ui'],
  coveredElements: ['agy-tab-strip', 'agy-tab'],
  coveredBrowserGlobals: {
    AgyUI: [
      'reconcileTabStrip',
      'createTabPill',
      'updateTabPill',
      'startInlineRename',
      'setupStripScroll',
      'matchTabCycleShortcut',
      'cycleTabStrip',
      'bindGlobalTabCycleKeydown',
      'measureStrip',
      'bindTabDragController',
      'setTabShift',
      'getUnshiftedRect',
    ],
  },
  demos: [
    {
      id: 'tabs-pill-strip',
      heading: 'Pill Tab Strip & Hover Close Mask',
      description:
        'Default 28px pill tabs (`<agy-tab-strip>`) support icons, count badges, pinned tabs (`isPinned: true`), external badges, and hover label-edge masking that reveals the close button without layout shift.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<agy-tab-strip id="main-tabs"></agy-tab-strip>
<script type="module">
  const strip = document.getElementById('main-tabs');
  strip.options = {
    addButton: { title: 'New Tab', onClick: () => openNewTab() },
    onSelect: (id) => setActiveTab(id),
    onClose: (id) => closeTab(id),
  };
  strip.tabs = [
    { id: 'overview', label: 'Overview', icon: 'overview', active: true, isPinned: true },
    { id: 'network', label: 'Network Traffic', icon: 'globe', badge: '12', closable: true },
  ];
</script>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const stripEl = html\`
  <agy-tab-strip
    .tabs=\${tabs}
    .options=\${{ onSelect: selectTab, onClose: closeTab }}
  ></agy-tab-strip>
\`;`,
        },
      ],
    },
    {
      id: 'tabs-sub-underline',
      heading: 'Secondary Underline Sub-Tabs (`.agy-tab-strip-sub`)',
      description:
        'Add `.agy-tab-strip-sub` for compact 30px secondary section tabs with a 2px active bottom indicator (`Highlight` in Forced Colors Mode).',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div id="sub-tabs" class="agy-tab-strip agy-tab-strip-sub" role="tablist"></div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `window.AgyUI.reconcileTabStrip(subStripEl, [
  { id: 'headers', label: 'Headers', badge: '8', active: true },
  { id: 'payload', label: 'Payload', active: false },
], { onSelect: setActiveSubTab });`,
        },
      ],
    },
    {
      id: 'tabs-rename-overflow',
      heading: 'Inline Rename, Scroll Masks & Hidden-Tab Overflow Menu',
      description:
        'Double-click any tab to trigger `startInlineRename`. Switch width to `Aux 340px` above to observe automatic `mask-left` / `mask-right` fade masks and the `setupStripScroll` overflow popover (including restoring closed tabs).',
      defaultWidth: 'aux',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-chrome-bar">
  <div id="strip" class="agy-tab-strip"></div>
  <button id="overflow-btn" type="button" class="agy-icon-btn" aria-label="All Tabs"></button>
</div>
<div id="overflow-menu" popover="auto"></div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { reconcileTabStrip, setupStripScroll } = window.AgyUI;

reconcileTabStrip(stripEl, openTabs, {
  onSelect: selectTab,
  onRename: (id, nextTitle) => renameTab(id, nextTitle),
  onClose: (id) => archiveTab(id),
});
setupStripScroll(stripEl, {
  overflowBtn,
  popoverEl: overflowMenu,
  getItems: () => openTabs,
  getClosedItems: () => closedTabs,
  onReopenClosed: (id) => restoreTab(id),
});`,
        },
      ],
    },
    {
      id: 'tabs-drag-reorder',
      heading: 'Pointer Drag-to-Reorder (`tab-drag`)',
      description:
        'Drag unpinned tabs horizontally to reorder in-rail; pinned tabs stay anchored in the leading pinned zone.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<!-- Requires uiModules: ['tabs', 'tab-drag'] -->
<div id="drag-strip" class="agy-tab-strip"></div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `window.AgyUI.bindTabDragController(dragStripEl, {
  onReorder: (orderedIds) => saveTabOrder(orderedIds),
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'tabs-elements-and-helpers',
      heading: 'Custom Elements & `window.AgyUI` Tab Strip API',
      columns: ['Symbol', 'Signature / Element', 'Description'],
      rows: [
        ['<agy-tab-strip>', '.tabs, .closedTabs, .options', 'Light-DOM tablist element managing in-place pill reconciliation and ResizeObserver/MutationObserver scroll masks.'],
        ['<agy-tab>', '.item, .options, .startRename()', 'Light-DOM tab pill dispatching `tab-select`, `tab-close`, `tab-unpin`, `tab-rename`, and `tab-contextmenu`.'],
        ['reconcileTabStrip', 'reconcileTabStrip(stripEl, items, opts)', 'Keyed in-place DOM reconciler preserving focus and active rename inputs across state updates.'],
        ['createTabPill', 'createTabPill(item, opts)', 'Creates a standalone `<agy-tab>` / `.agy-tab` node from a tab descriptor.'],
        ['updateTabPill', 'updateTabPill(pillEl, item, opts)', 'Updates icon, label, badge, status dot, pin, and close controls on an existing pill node.'],
        ['startInlineRename', 'startInlineRename(pillEl, currentTitle, onCommit, opts)', 'Swaps `.agy-tab-label` for `input.agy-rename-input`; commits on `Enter`/blur and cancels on `Escape`.'],
        ['setupStripScroll', 'setupStripScroll(stripEl, opts)', 'Binds horizontal wheel scrolling, `mask-left`/`mask-right`/`mask-both` classes, and optional Top-Layer overflow popover.'],
        ['matchTabCycleShortcut', 'matchTabCycleShortcut(keyEvent) -> -1 | 0 | 1', 'Detects `Ctrl+Tab`, `Ctrl+Shift+Tab`, and `Cmd/Ctrl+Shift+.` / `,` tab-cycling shortcuts.'],
        ['cycleTabStrip', 'cycleTabStrip(stripEl, dir = 1) -> boolean', 'Activates and scrolls the next (`1`) or previous (`-1`) enabled `.agy-tab` into view.'],
        ['bindGlobalTabCycleKeydown', 'bindGlobalTabCycleKeydown(stripOrResolver, opts) -> cleanupFn', 'Captures local keyboard shortcuts and forwarded `agy:shortcut-forwarded` host messages to cycle tabs.'],
        ['bindTabDragController', 'bindTabDragController(rootEl, opts)', 'Attaches pointer-capture tab dragging, floating `.agy-tab-drag-ghost`, pinned-slot clamping, and `onReorder(ids)`.'],
        ['measureStrip', 'measureStrip(stripEl, draggedEl, clientX, clientY)', 'Computes unshifted pill rects, centers, rail bounds, and slot step metrics before a drag gesture.'],
        ['setTabShift', 'setTabShift(tabEl, px)', 'Applies `translateX(px)` sibling slot displacement during live drag reorder.'],
        ['getUnshiftedRect', 'getUnshiftedRect(tabEl)', 'Returns `getBoundingClientRect()` compensated for any active `translateX` shift.'],
      ],
    },
  ],
  a11y: [
    '`ArrowLeft`, `ArrowRight`, `Home`, and `End` move roving `tabindex` focus across `.agy-tab` buttons inside `role="tablist"` (paused automatically while an inline rename `<input>` is active), and `Delete` closes a focused closable tab.',
    'Overflow popovers support `ArrowDown`, `ArrowUp`, `Home`, `End`, and `Escape` (restoring focus to the overflow trigger button).',
  ],
};
