export default {
  id: 'components-tabs',
  route: '/components/tabs/',
  section: 'UI Components',
  title: 'Tabs & Tab Strip',
  description:
    'Renders horizontal pill and underline tab strips (`<agy-tab-strip>`, which builds `<button class="agy-tab">` pills) and a standalone `<agy-tab>` element, with hover close masks, inline rename, an overflow menu, and pointer drag-to-reorder.',
  uiModules: ['tabs', 'tab-drag', 'layout', 'controls'],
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
        'Default 28px pill tabs (`<agy-tab-strip>`) support icons, count badges (`badgeText`), status dots (`statusDot`), pinned tabs (`isPinned: true`), external badges, and hover label-edge masking that reveals the close button without layout shift.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<agy-tab-strip id="main-tabs"></agy-tab-strip>
<script type="module">
  const strip = document.getElementById('main-tabs');
  let tabs = [
    { id: 'overview', label: 'Overview', icon: 'overview', active: true, isPinned: true },
    { id: 'network', label: 'Network Traffic', icon: 'globe', badgeText: '12', closable: true },
    {
      id: 'terminal',
      label: 'Sidecar Shell',
      icon: 'terminal',
      statusDot: 'running',
      closable: true,
    },
  ];
  const render = () => { strip.tabs = [...tabs]; };
  strip.options = {
    addButton: {
      title: 'New Tab',
      onClick: () => {
        tabs.push({ id: \`tab-\${Date.now()}\`, label: 'Untitled', closable: true });
        render();
      },
    },
    onSelect: (id) => { tabs.forEach((t) => { t.active = t.id === id; }); render(); },
    onClose: (id) => { tabs = tabs.filter((t) => t.id !== id); render(); },
  };
  render();
</script>`,
        },
        {
          label: 'AgyUI.html',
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
          label: 'HTML',
          lang: 'html',
          code: `<div id="sub-tabs" class="agy-tab-strip agy-tab-strip-sub" role="tablist"></div>`,
        },
        {
          label: 'JavaScript (AgyUI.*)',
          lang: 'js',
          code: `window.AgyUI.reconcileTabStrip(subStripEl, [
  { id: 'headers', label: 'Headers', badgeText: '8', active: true },
  { id: 'payload', label: 'Payload', active: false },
], { onSelect: setActiveSubTab });`,
        },
      ],
    },
    {
      id: 'tabs-rename-overflow',
      heading: 'Inline Rename, Scroll Masks & Hidden-Tab Overflow Menu',
      description:
        'Double-click a tab with `renamable: true` to rename it. At the default Aux 340px width the strip overflows: `mask-left`, `mask-right`, and `mask-both` fade the clipped edge, and the overflow button lists open and hidden tabs.',
      defaultWidth: 'aux',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<div class="agy-chrome-bar">
  <div id="strip" class="agy-tab-strip"></div>
  <button id="overflow-btn" type="button" class="agy-icon-btn" aria-label="All Tabs">
    <!-- AgyUI.iconSvg('expand_more', 16) -->
  </button>
</div>
<div id="overflow-menu" popover="auto"></div>`,
        },
        {
          label: 'JavaScript (AgyUI.*)',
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
  onSelect: selectTab,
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
          label: 'HTML',
          lang: 'html',
          code: `<!-- Requires uiModules: ['tabs', 'tab-drag'] -->
<div id="drag-strip" class="agy-tab-strip"></div>`,
        },
        {
          label: 'JavaScript (AgyUI.*)',
          lang: 'js',
          code: `const { bindTabDragController, reconcileTabStrip } = window.AgyUI;

bindTabDragController(dragStripEl, {
  onReorder: (orderedIds) => {
    tabs = orderedIds.map((id) => tabs.find((t) => t.id === id));
    // Reconcile manually; the drag controller does not mutate DOM order:
    reconcileTabStrip(dragStripEl, tabs, stripOpts);
    saveTabOrder(orderedIds);
  },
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
        ['<agy-tab-strip>', '.tabs, .closedTabs, .options', 'Sets `role="tablist"`. Assigning `.tabs` or `.options` re-runs `reconcileTabStrip(this, tabs, options)`. `.closedTabs` feeds the overflow menu\'s "Hidden Tabs" section. Scroll masks, wheel scrolling, and the overflow popover (`options.overflowBtn`, `options.popoverEl`) bind once the element is connected and `.tabs` is non-empty, and rebind if the element is removed and re-inserted.'],
        ['<agy-tab>', '.tab, .options, .startRename(opts?)', 'Standalone tab pill that you place yourself; `<agy-tab-strip>` does not render it. It has no observed attributes and renders nothing until `.tab` is set, then replaces all existing children. `.options` assignments merge into the previous value. Dispatches the events listed below.'],
        ['reconcileTabStrip', 'reconcileTabStrip(stripEl, items = [], opts = {})', 'Keyed in-place DOM reconciler. Sets `role="tablist"` if absent, reuses existing pill nodes, and removes pills whose ids are gone. Accepts the descriptor keys and options tables below.'],
        ['createTabPill', 'createTabPill(item, opts)', 'Returns a new `<button type="button" class="agy-tab" role="tab">` with icon, label, badge, pin, and close slots, built from a tab descriptor. Calls `opts.bindDrag(btn, item)` if provided.'],
        ['updateTabPill', 'updateTabPill(pillEl, item, opts)', 'Updates icon, label, badge (`item.badgeText`), status dot (`item.statusDot`), pin, and close controls on an existing pill node.'],
        ['startInlineRename', 'startInlineRename(pillEl, opts?) -> HTMLInputElement | null; startInlineRename(pillEl, labelEl, opts?)', 'Replaces the pill\'s `.agy-tab-label` with `input.agy-tab-rename-input.agy-rename-input`. Enter or blur commits: sets the label text, calls `opts.onCommit(value)`, and dispatches `tab-rename`. Escape cancels and calls `opts.onCancel()`. Options: `initialValue`, `labelSelector`, `inputClassName`, `onCommit`, `onCancel`.'],
        ['setupStripScroll', 'setupStripScroll(stripEl, opts)', 'Binds horizontal wheel scrolling, `mask-left`/`mask-right`/`mask-both` classes, and an optional Top-Layer overflow popover. Pass `onSelect` with `getItems`, otherwise clicking an open tab in the menu does nothing. The trigger button gets classes and ARIA but no icon; add one yourself.'],
        ['matchTabCycleShortcut', 'matchTabCycleShortcut(keyEvent) -> -1 | 0 | 1', 'Detects `Ctrl+Tab`, `Ctrl+Shift+Tab`, and `Cmd/Ctrl+Shift+.` / `,` tab-cycling shortcuts.'],
        ['cycleTabStrip', 'cycleTabStrip(stripEl, dir = 1) -> boolean', 'Clicks the next (`1`) or previous (`-1`) enabled direct-child `.agy-tab`, firing its `onSelect`/`tab-select`, and scrolls it into view. Returns `false` when there is no eligible pill. You re-render to move `active`.'],
        ['bindGlobalTabCycleKeydown', 'bindGlobalTabCycleKeydown(stripOrResolver, { root?, onCycle?, listenForwarded?, isTrustedMessage? }) -> cleanup', 'Capture-phase `keydown` on `root` (default `document.documentElement`) for `matchTabCycleShortcut`, plus window `message` events of type `agy:shortcut-forwarded`, which the kit\'s shell sync client posts to `window.parent` when a shortcut is pressed inside a sidecar iframe. Pass `isTrustedMessage` (for example, check `e.origin` and `e.source`); otherwise any frame can post these messages. `stripOrResolver` may be a function `(sourceWindow | null) => stripEl`. A second call on the same `root` replaces the first.'],
        ['bindTabDragController', 'bindTabDragController(rootEl, opts) -> undefined', 'Pointer drag for descendant `.agy-tab`/`[data-tab-id]` nodes (4px threshold). Pinned tabs (`data-pinned="true"`) reorder only within the leading pinned group; unpinned tabs cannot enter it. On drop inside the rail, calls `onReorder(ids, dragState, event)` and does not move DOM nodes. Call once per strip; there is no unbind. Other options: `tabSelector`, `canDrag`, `isBusy`, `thresholdPx`, `createGhost`, `onDragStart`, `onDrop`, `getReorderIds`.'],
        ['measureStrip', 'measureStrip(stripEl, draggedEl, clientX?, clientY?, itemSelector?, pinnedRole?) -> DragState', 'Snapshot of unshifted pill rects and centers, rail bounds (`minLeft`/`maxLeft`), and slot `step`. Called at drag start.'],
        ['setTabShift', 'setTabShift(tabEl, px)', 'Applies `translateX(px)` sibling slot displacement during live drag reorder.'],
        ['getUnshiftedRect', 'getUnshiftedRect(tabEl)', 'Returns `getBoundingClientRect()` compensated for any active `translateX` shift.'],
      ],
    },
    {
      id: 'tabs-descriptor',
      heading: 'Tab Descriptor Keys',
      columns: ['Key', 'Type', 'Description'],
      rows: [
        ['id', 'string', 'Stable key used for reconciliation and passed to every callback.'],
        ['label / title', 'string', 'Pill text, and the tooltip override.'],
        ['icon', 'string | null | false', 'Icon name (default `folder`); `null`, `false`, or an empty string hides the icon. `iconSize`, `iconElement`/`iconEl` customize it.'],
        ['active', 'boolean', 'Marks the selected tab. You re-render to move it.'],
        ['pinned / isPinned', 'boolean', 'Pinned tabs show the pin icon and cannot be closed.'],
        ['closable', 'boolean', 'Shows the close button; `Delete` and middle-click also close the tab.'],
        ['renamable', 'boolean', 'Required for double-click rename. `renameValue` sets the initial input text.'],
        ['badgeText', 'string', 'Count badge text. The pill ignores `badge`.'],
        ['statusDot', 'string', 'State class for the status dot, for example `running`. The overflow menu rows read `status` instead.'],
        ['externalBadge / externalTitle', 'boolean / string', 'External-link badge and its tooltip.'],
        ['closeTitle / dataset', 'string / object', 'Close button tooltip and extra `data-*` attributes.'],
      ],
    },
    {
      id: 'tabs-options',
      heading: 'Strip Options & Events',
      columns: ['Name', 'Payload', 'Description'],
      rows: [
        ['addButton', '{ title, ariaLabel, onClick, role, testId }', 'Adds the trailing "+" button.'],
        ['emptyHint / idDatasetKey / pinnedSelector', 'string', 'Hint text shown when there are no tabs, the dataset key that stores ids (default `tabId`), and a selector for extra pinned controls.'],
        ['pillClass / bindDrag / closeTitle / externalTitle', 'pill options', 'Passed through to `createTabPill`.'],
        ['onSelect / onClose / onUnpin', '(id, item, event)', 'Pill callbacks. `onContextMenu(id, item, event, pillEl)`, `onRename(id, value, item)`, `onRenameStart`, and `onRenameCancel` complete the set.'],
        ['tab-select', '{ id, item, originalEvent }', 'Click, or Enter/Space on non-`<button>` hosts.'],
        ['tab-close', '{ id, item, originalEvent }', 'Close button, middle-click, or `Delete` (closable and not pinned).'],
        ['tab-unpin', '{ id, item, originalEvent }', 'Pin icon click on a pinned tab.'],
        ['tab-contextmenu', '{ id, item, originalEvent }', 'Context menu on a pill.'],
        ['tab-rename', '{ id, value, item }', 'Rename commit.'],
      ],
    },
  ],
  a11y: [
    '`ArrowLeft`, `ArrowRight`, `Home`, and `End` move roving `tabindex` focus across `.agy-tab` buttons inside `role="tablist"` (ignored while an inline rename `<input>` has focus), and `Delete` closes a focused closable tab.',
    'Overflow popovers support `ArrowDown`, `ArrowUp`, `Home`, `End`, and `Escape` (restoring focus to the overflow trigger button).',
    'All `tab-*` events bubble and are not composed. Every pill dispatches them, including the pills inside `<agy-tab-strip>`, so you can listen on the strip.',
  ],
};
