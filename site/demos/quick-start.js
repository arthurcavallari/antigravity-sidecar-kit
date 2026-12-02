(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['quickstart-starter-panel'] = function mountQuickstartStarterPanel(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    let activeTab = 'overview';
    let seq = 3;
    let events = [
      { id: 1, title: 'Workspace attached', meta: '127.0.0.1 · /api/events' },
      { id: 2, title: 'Theme synced (Onyx)', meta: 'postMessage · preload.js' },
    ];

    const root = AgyUI.el('div', {
      style: {
        border: '1px solid var(--agy-rule)',
        borderRadius: '10px',
        background: 'var(--agy-card)',
        overflow: 'hidden',
      },
    });
    const chromeBar = AgyUI.el('div', {
      className: 'agy-chrome-bar',
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 8px' },
    });
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    const statusBadge = AgyUI.html`<span class="agy-badge running"><span class="agy-badge-dot"></span>SSE synced</span>`;
    chromeBar.appendChild(strip);
    chromeBar.appendChild(statusBadge);

    const body = AgyUI.el('div', { style: { padding: '10px', display: 'grid', gap: '8px' } });
    root.appendChild(chromeBar);
    root.appendChild(body);

    function render() {
      AgyUI.reconcileTabStrip(
        strip,
        [
          { id: 'overview', label: 'Overview', icon: 'overview', active: activeTab === 'overview' },
          { id: 'events', label: 'Events', badgeText: String(events.length), active: activeTab === 'events' },
        ],
        {
          onSelect: (id) => {
            activeTab = id;
            render();
          },
        }
      );

      AgyUI.clear(body);
      const toolbar = AgyUI.html`<div class="docs-demo-row" style=${{ justifyContent: 'space-between' }}>
        <span style=${{ fontSize: 'var(--text-xs, 0.75rem)', color: 'var(--agy-ink-soft)' }}>
          ${activeTab === 'overview' ? 'Auxiliary Pane starter' : `${events.length} synced state items`}
        </span>
        <div class="docs-demo-row" style=${{ gap: '6px' }}>
          <button
            type="button"
            class="agy-btn agy-btn-primary agy-btn-xs"
            data-quickstart-add
            onClick=${() => {
              events = [{ id: seq++, title: `Agent ping #${seq - 1}`, meta: 'just now · POST /api/mutate' }, ...events];
              activeTab = 'events';
              render();
            }}
          >+ Record Event</button>
          <button
            type="button"
            class="agy-btn agy-btn-ghost agy-btn-xs"
            onClick=${() => {
              events = [];
              render();
            }}
          >Clear</button>
        </div>
      </div>`;
      body.appendChild(toolbar);

      if (!events.length) {
        body.appendChild(
          AgyUI.el('div', {
            innerHTML: AgyUI.renderEmptyState({ icon: 'bolt', message: 'No events recorded yet.' }),
          })
        );
        return;
      }

      for (const ev of events.slice(0, 3)) {
        body.appendChild(
          AgyUI.html`<div class="agy-card" style=${{ margin: '0', padding: '8px 10px' }}>
            <div class="agy-card-title" style=${{ fontSize: 'var(--text-compact, 0.8125rem)' }}>
              <span>${ev.title}</span>
            </div>
            <div class="agy-card-meta">${ev.meta}</div>
          </div>`
        );
      }
    }

    render();
    elRoot.appendChild(root);
  };
})(typeof window !== 'undefined' ? window : globalThis);
