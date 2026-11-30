(function (win) {
  const gallery = (win.AgyDocsGallery = win.AgyDocsGallery || {});

  gallery['preview-tabs'] = function mountPreviewTabs(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    let activeId = 'overview';
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'overview', active: true },
      { id: 'mcp', label: 'MCP', badgeText: '3', active: false },
      { id: 'logs', label: 'Logs', statusDot: 'running', active: false },
    ];
    const render = () => {
      tabs.forEach((t) => {
        t.active = t.id === activeId;
      });
      AgyUI.reconcileTabStrip(strip, tabs, {
        onSelect: (id) => {
          activeId = id;
          render();
        },
      });
    };
    render();
    elRoot.appendChild(strip);
  };

  gallery['preview-toggle-group'] = function mountPreviewToggleGroup(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const host = AgyUI.el('div');
    AgyUI.createToggleGroup(
      host,
      [
        { id: 'full', label: 'Full' },
        { id: 'aux', label: 'Aux 340' },
        { id: 'side', label: '280px' },
      ],
      { activeId: 'aux' }
    );
    elRoot.appendChild(host);
  };

  gallery['preview-buttons'] = function mountPreviewButtons(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="docs-demo-row" inert style=${{ flexWrap: 'nowrap', gap: '6px' }}>
        <button type="button" class="agy-btn agy-btn-primary agy-btn-xs">Deploy</button>
        <button type="button" class="agy-btn agy-btn-secondary agy-btn-xs">Inspect</button>
        <button type="button" class="agy-btn agy-btn-outline agy-btn-xs">Logs</button>
      </div>`
    );
  };

  gallery['preview-switch'] = function mountPreviewSwitch(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    let enabled = true;
    const badge = AgyUI.el('span', { className: 'agy-badge running' }, 'Active');
    const row = AgyUI.html`<div class="docs-demo-row">
      <agy-switch
        checked
        aria-label="Toggle live sync"
        onChange=${(ev) => {
          enabled = Boolean(ev.detail?.checked);
          badge.className = enabled ? 'agy-badge running' : 'agy-badge';
          badge.textContent = enabled ? 'Active' : 'Paused';
        }}
      ></agy-switch>
      ${badge}
    </div>`;
    elRoot.appendChild(row);
  };

  gallery['preview-inputs'] = function mountPreviewInputs(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const box = AgyUI.el('div', { className: 'agy-search-box', style: { maxWidth: '210px' } });
    box.innerHTML = AgyUI.iconSvg('search', 14, 'agy-search-icon');
    box.appendChild(
      AgyUI.el('input', {
        type: 'search',
        className: 'agy-search-input',
        placeholder: 'Filter tools...',
        'aria-label': 'Filter tools preview',
      })
    );
    elRoot.appendChild(box);
  };

  gallery['preview-cards'] = function mountPreviewCards(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="agy-card" style=${{ margin: '0', width: '100%' }}>
        <div class="agy-card-header" style=${{ marginBottom: '0' }}>
          <div class="agy-card-title"><span>context-monitor</span></div>
        </div>
        <div class="agy-card-desc">Tracks active trajectories.</div>
      </div>`
    );
  };

  gallery['preview-badges'] = function mountPreviewBadges(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const ok = AgyUI.formatStatusBadge('RUNNING', true, false);
    const idle = AgyUI.formatStatusBadge('HIBERNATED', false, false);
    elRoot.appendChild(
      AgyUI.html`<div class="docs-demo-row">
        <span class="agy-badge ${ok.state}"><span class="agy-badge-dot"></span>${ok.label}</span>
        <span class="agy-badge ${idle.state}"><span class="agy-badge-dot"></span>${idle.label}</span>
        <span class="agy-status-dot running"></span>
        <span class="agy-count-pill">8</span>
      </div>`
    );
  };

  gallery['preview-empty-state'] = function mountPreviewEmptyState(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.el('div', {
        innerHTML: AgyUI.renderEmptyState({ icon: 'extension', message: 'No sidecars running yet.' }),
      })
    );
  };

  gallery['preview-context-menu'] = function mountPreviewContextMenu(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const wrap = AgyUI.el('div', {
      className: 'docs-inline-specimen',
      innerHTML: `<div class="agy-context-menu" role="menu" aria-label="Context menu preview">
        <button type="button" class="agy-context-menu-item" role="menuitem"><span class="agy-tab-icon">${AgyUI.iconSvg('keep', 15)}</span><span class="agy-context-menu-label">Pin Tab</span><span class="agy-tab-icon agy-context-menu-check">${AgyUI.iconSvg('check', 14)}</span></button>
        <div class="agy-context-menu-sep" role="separator"></div>
        <button type="button" class="agy-context-menu-item danger" role="menuitem"><span class="agy-tab-icon">${AgyUI.iconSvg('delete', 15)}</span><span class="agy-context-menu-label">Stop Sidecar</span></button>
      </div>`,
    });
    wrap.setAttribute('inert', '');
    elRoot.appendChild(wrap);
  };

  gallery['preview-toast'] = function mountPreviewToast(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="docs-inline-specimen">
        <div class="agy-toast">
          <div class="agy-toast-text">
            <div class="agy-toast-title">Snapshot exported</div>
          </div>
        </div>
      </div>`
    );
  };

  gallery['preview-modal'] = function mountPreviewModal(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="agy-modal agy-download-modal" inert style=${{ margin: '0' }}>
        <div class="agy-modal-header">
          <div class="agy-modal-title">Export Session</div>
        </div>
        <div class="agy-modal-actions">
          <button type="button" class="agy-btn agy-btn-secondary agy-btn-xs">Close</button>
          <span class="agy-btn agy-btn-primary agy-btn-xs agy-download-link">Download</span>
        </div>
      </div>`
    );
  };

  gallery['preview-banners'] = function mountPreviewBanners(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="agy-banner is-info" style=${{ margin: '0', fontSize: '12px', padding: '6px 10px' }}>
        <div><strong>Ready:</strong> Loopback synced</div>
      </div>`
    );
  };

  gallery['preview-layout'] = function mountPreviewLayout(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const frame = AgyUI.el('div', {
      style: { width: '100%', border: '1px solid var(--agy-rule)', borderRadius: '8px', overflow: 'hidden' },
    });
    const toolbar = AgyUI.html`<div class="agy-toolbar" inert>
      <span class="agy-badge running"><span class="agy-badge-dot"></span>Connected</span>
      <button type="button" class="agy-btn agy-btn-xs agy-btn-secondary">Clear</button>
    </div>`;
    const panes = AgyUI.el('div', { style: { display: 'flex', height: '40px' } });
    const left = AgyUI.el('div', { style: { width: '45%', background: 'var(--agy-card)' } });
    const right = AgyUI.el('div', { style: { flex: '1', background: 'var(--agy-sunken)' } });
    const sash = AgyUI.el('agy-split-sash', { direction: 'horizontal', 'aria-label': 'Resize preview panes' });
    sash.addEventListener('split-resize', (ev) => {
      if (typeof ev?.detail?.ratio === 'number') {
        left.style.width = `${Math.round(ev.detail.ratio * 100)}%`;
      }
    });
    panes.appendChild(left);
    panes.appendChild(sash);
    panes.appendChild(right);
    frame.appendChild(toolbar);
    frame.appendChild(panes);
    elRoot.appendChild(frame);
  };

  gallery['preview-icons'] = function mountPreviewIcons(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const row = AgyUI.el('div', { className: 'docs-demo-row' });
    for (const ic of ['terminal', 'extension', 'shield', 'verified', 'search', 'check']) {
      row.appendChild(AgyUI.iconEl(ic, 18));
    }
    elRoot.appendChild(row);
  };})(typeof window !== 'undefined' ? window : globalThis);
