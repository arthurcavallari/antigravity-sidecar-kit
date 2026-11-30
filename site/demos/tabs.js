(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['tabs-pill-strip'] = function mountTabsPill(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    let seq = 4;
    let items = [
      { id: 'overview', label: 'Overview', icon: 'overview', active: true, isPinned: true },
      { id: 'network', label: 'Network Traffic', icon: 'globe', badgeText: '12', closable: true, active: false },
      { id: 'terminal', label: 'Sidecar Shell', icon: 'terminal', statusDot: 'running', closable: true, active: false },
      { id: 'docs', label: 'External Spec', icon: 'folder', externalBadge: true, closable: true, active: false },
    ];
    const strip = AgyUI.el('agy-tab-strip');
    const panel = AgyUI.el('div', { className: 'agy-card', style: { marginTop: '8px', marginBottom: '0' } });

    function sync() {
      const cur = items.find((t) => t.active) || items[0];
      if (cur) cur.active = true;
      strip.options = {
        emptyHint: 'Click + to open a tab',
        addButton: {
          title: 'New Tab',
          onClick: () => {
            const id = `tab-${seq++}`;
            items.forEach((t) => (t.active = false));
            items.push({ id, label: `Session ${seq - 1}`, icon: 'chat', closable: true, active: true });
            sync();
          },
        },
        onSelect: (id) => {
          items.forEach((t) => (t.active = t.id === id));
          sync();
        },
        onClose: (id) => {
          items = items.filter((t) => t.id !== id);
          if (items.length && !items.some((t) => t.active)) items[0].active = true;
          sync();
        },
        onUnpin: (id) => {
          const hit = items.find((t) => t.id === id);
          if (hit) {
            hit.isPinned = false;
            hit.closable = true;
          }
          sync();
        },
      };
      strip.tabs = [...items];
      panel.textContent = cur ? `Active view: ${cur.label} (${cur.id})` : 'No open tabs.';
    }

    stageEl.appendChild(strip);
    stageEl.appendChild(panel);
    sync();
  };

  demos['tabs-sub-underline'] = function mountTabsSub(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    let active = 'headers';
    const tabs = [
      { id: 'headers', label: 'Headers', badgeText: '8' },
      { id: 'payload', label: 'Payload' },
      { id: 'timing', label: 'Timing' },
      { id: 'cookies', label: 'Cookies', badgeText: '2' },
    ];
    const strip = AgyUI.el('div', { className: 'agy-tab-strip agy-tab-strip-sub' });
    const content = AgyUI.el('div', { className: 'docs-demo-desc', style: { padding: '10px 8px 2px' } });

    function sync() {
      AgyUI.reconcileTabStrip(
        strip,
        tabs.map((t) => ({ ...t, active: t.id === active })),
        {
          onSelect: (id) => {
            active = id;
            sync();
          },
        }
      );
      content.textContent = `Inspecting ${active} sub-panel (.agy-tab-strip-sub).`;
    }

    sync();
    stageEl.appendChild(strip);
    stageEl.appendChild(content);
  };

  demos['tabs-rename-overflow'] = function mountTabsOverflow(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const doc = win.document;
    let openTabs = [
      { id: 't1', label: 'Double-click to rename', icon: 'terminal', active: true, renamable: true, closable: true },
      { id: 't2', label: 'Telemetry Stream', icon: 'bolt', active: false, renamable: true, closable: true, statusDot: 'running', status: 'running' },
      { id: 't3', label: 'Workspace Rules', icon: 'shield', active: false, renamable: true, closable: true },
      { id: 't4', label: 'Connect RPC Trace', icon: 'link', active: false, renamable: true, closable: true },
      { id: 't5', label: 'Model Catalog', icon: 'settings', active: false, renamable: true, closable: true },
    ];
    let hiddenTabs = [{ id: 'h1', label: 'Archived Session', icon: 'folder' }];

    const bar = AgyUI.el('div', { className: 'agy-chrome-bar' });
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    const overflowBtn = AgyUI.el('button', {
      type: 'button',
      className: 'agy-icon-btn agy-tab-overflow-btn',
      'aria-label': 'All Tabs',
      innerHTML: AgyUI.iconSvg('expand_more', 16),
    });
    const popover = doc.createElement('div');
    popover.setAttribute?.('popover', 'auto');

    function sync() {
      AgyUI.reconcileTabStrip(strip, openTabs, {
        onSelect: (id) => {
          openTabs.forEach((t) => (t.active = t.id === id));
          sync();
        },
        onRename: (id, nextTitle) => {
          const hit = openTabs.find((t) => t.id === id);
          if (hit && nextTitle.trim()) hit.label = nextTitle.trim();
          sync();
        },
        onClose: (id) => {
          const idx = openTabs.findIndex((t) => t.id === id);
          if (idx >= 0) {
            const [removed] = openTabs.splice(idx, 1);
            hiddenTabs.push({ id: removed.id, label: removed.label, icon: removed.icon });
            if (openTabs.length && !openTabs.some((t) => t.active)) openTabs[0].active = true;
            sync();
          }
        },
      });
      strip._updateOverflow?.();
    }

    bar.appendChild(strip);
    bar.appendChild(overflowBtn);
    stageEl.appendChild(bar);
    stageEl.appendChild(popover);
    sync();
    AgyUI.setupStripScroll(strip, {
      overflowBtn,
      popoverEl: popover,
      getItems: () => openTabs,
      getClosedItems: () => hiddenTabs,
      onSelect: (id) => {
        openTabs.forEach((t) => (t.active = t.id === id));
        sync();
      },
      onReopenClosed: (id) => {
        const idx = hiddenTabs.findIndex((t) => t.id === id);
        if (idx >= 0) {
          const [restored] = hiddenTabs.splice(idx, 1);
          openTabs.forEach((t) => (t.active = false));
          openTabs.push({ ...restored, active: true, renamable: true, closable: true });
          sync();
        }
      },
    });
  };

  demos['tabs-drag-reorder'] = function mountTabsDrag(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    let items = [
      { id: 'pin', label: 'Pinned Hub', icon: 'keep', isPinned: true, active: true },
      { id: 'alpha', label: 'Drag Alpha', icon: 'code_blocks', active: false },
      { id: 'beta', label: 'Drag Beta', icon: 'globe', active: false },
      { id: 'gamma', label: 'Drag Gamma', icon: 'bolt', active: false },
    ];
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    const status = AgyUI.el('div', { className: 'docs-demo-desc', style: { marginTop: '6px' } });

    function sync() {
      AgyUI.reconcileTabStrip(strip, items, {
        onSelect: (id) => {
          items.forEach((t) => (t.active = t.id === id));
          sync();
        },
      });
      status.textContent = `Order: ${items.map((t) => t.label).join(' → ')}`;
    }

    sync();
    AgyUI.bindTabDragController(strip, {
      onReorder: (nextIds) => {
        const byId = new Map(items.map((t) => [t.id, t]));
        items = nextIds.map((id) => byId.get(id)).filter(Boolean);
        sync();
      },
    });
    stageEl.appendChild(strip);
    stageEl.appendChild(status);
  };
})(typeof window !== 'undefined' ? window : globalThis);
