(function (win) {
  const gallery = (win.AgyDocsGallery = win.AgyDocsGallery || {});

  gallery['preview-tabs'] = function mountPreviewTabs(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    let activeId = 'overview';
    const strip = AgyUI.el('div', { className: 'agy-tab-strip' });
    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'overview', active: true },
      { id: 'mcp', label: 'MCP', badge: '3', active: false },
      { id: 'logs', label: 'Logs', active: false },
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
      AgyUI.html`<div class="docs-demo-row" style=${{ flexWrap: 'nowrap', gap: '6px' }}>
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

  gallery['preview-cards-badges'] = function mountPreviewCardsBadges(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const ok = AgyUI.formatStatusBadge('RUNNING', true, false);
    const idle = AgyUI.formatStatusBadge('HIBERNATED', false, false);
    elRoot.appendChild(
      AgyUI.html`<div class="docs-demo-row">
        <span class="agy-badge ${ok.state}"><span class="agy-badge-dot"></span>${ok.label}</span>
        <span class="agy-badge ${idle.state}"><span class="agy-badge-dot"></span>${idle.label}</span>
        <span class="agy-count-pill">8</span>
      </div>`
    );
  };

  gallery['preview-overlays'] = function mountPreviewOverlays(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    elRoot.appendChild(
      AgyUI.html`<div class="docs-inline-specimen">
        <div class="agy-toast visible">
          <div class="agy-toast-content">
            <div class="agy-toast-title">Snapshot exported</div>
          </div>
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

  gallery['preview-layout-icons'] = function mountPreviewLayoutIcons(elRoot, { AgyUI }) {
    if (!AgyUI) return;
    const bar = AgyUI.el('div', { className: 'agy-toolbar', style: { borderRadius: '8px', border: '1px solid var(--agy-rule)' } });
    for (const ic of ['terminal', 'extension', 'shield', 'verified']) {
      const btn = AgyUI.el('button', { type: 'button', className: 'agy-icon-btn', 'aria-label': ic });
      btn.appendChild(AgyUI.iconEl(ic, 15));
      bar.appendChild(btn);
    }
    elRoot.appendChild(bar);
  };
})(typeof window !== 'undefined' ? window : globalThis);
