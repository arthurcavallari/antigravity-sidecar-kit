(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['layout-chrome-toolbar'] = function mountChromeToolbar(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const frame = AgyUI.el('div', {
      style: { border: '1px solid var(--agy-rule)', borderRadius: '12px', overflow: 'hidden' },
    });
    const chrome = AgyUI.el('div', { className: 'agy-chrome-bar' });
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    AgyUI.reconcileTabStrip(strip, [
      { id: 'main', label: 'Cockpit', icon: 'dock_to_right', active: true },
      { id: 'events', label: 'Events', icon: 'bolt', badgeText: '4', active: false },
    ]);
    const actions = AgyUI.el(
      'div',
      { className: 'agy-chrome-actions' },
      AgyUI.el('button', {
        type: 'button',
        className: 'agy-icon-btn',
        'aria-label': 'Restart daemon',
        innerHTML: AgyUI.iconSvg('restart_alt', 16),
      }),
      AgyUI.el('button', {
        type: 'button',
        className: 'agy-icon-btn',
        'aria-label': 'Open externally',
        innerHTML: AgyUI.iconSvg('open_in_new', 15),
      })
    );
    chrome.appendChild(strip);
    chrome.appendChild(actions);

    const toolbar = AgyUI.html`<div class="agy-toolbar">
      <span class="agy-badge running"><span class="agy-badge-dot"></span>Connected to LS</span>
      <button type="button" class="agy-btn agy-btn-xs agy-btn-secondary">Clear Buffer</button>
    </div>`;

    frame.appendChild(chrome);
    frame.appendChild(toolbar);
    stageEl.appendChild(frame);
  };

  demos['layout-split-sash'] = function mountSplitSash(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    let ratio = 0.45;
    const container = AgyUI.el('div', {
      style: {
        display: 'flex',
        height: '150px',
        border: '1px solid var(--agy-rule)',
        borderRadius: '12px',
        overflow: 'hidden',
      },
    });
    const leftPane = AgyUI.el('div', {
      style: { width: '45%', padding: '12px', background: 'var(--agy-card)' },
    });
    const rightPane = AgyUI.el('div', {
      style: { flex: '1', padding: '12px', background: 'var(--agy-sunken)' },
    });
    const sash = AgyUI.el('agy-split-sash', {
      direction: 'horizontal',
      'min-ratio': '0.2',
      'max-ratio': '0.8',
      'aria-label': 'Resize split panes',
    });

    function syncLabels() {
      const pct = Math.round(ratio * 100);
      leftPane.textContent = `Left Pane (${pct}%)`;
      rightPane.textContent = `Right Pane (${100 - pct}%): drag the sash or use Arrow keys`;
      leftPane.style.width = `${pct}%`;
    }

    sash.addEventListener?.('split-resize', (e) => {
      ratio = e.detail?.ratio ?? ratio;
      syncLabels();
    });

    syncLabels();
    container.appendChild(leftPane);
    container.appendChild(sash);
    container.appendChild(rightPane);
    stageEl.appendChild(container);
  };
})(typeof window !== 'undefined' ? window : globalThis);
