(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['hero-mosaic'] = function mountHeroMosaic(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html, el, reconcileTabStrip } = AgyUI;
    let activeTab = 'overview';
    let autoReload = true;

    const strip = el('div', { className: 'agy-tab-strip' });
    const body = el('div', { style: { marginTop: '10px' } });

    const tabs = [
      { id: 'overview', label: 'Sidecar Status', icon: 'overview', active: true },
      { id: 'mcp', label: 'MCP Tools', icon: 'extension', badge: '3', active: false },
      { id: 'logs', label: 'Daemon Logs', icon: 'terminal', isPinned: true, active: false },
    ];

    function renderPanel() {
      tabs.forEach((t) => {
        t.active = t.id === activeTab;
      });
      reconcileTabStrip(strip, tabs, {
        onSelect: (id) => {
          activeTab = id;
          renderPanel();
        },
      });
      AgyUI.clear(body);
      const card = html`<div class="agy-card">
        <div class="agy-card-header">
          <div class="agy-card-title">
            <span class="agy-status-dot running"></span>
            <span>${activeTab === 'overview' ? 'antigravity-context-monitor' : activeTab === 'mcp' ? 'startStdioMcpBridge' : 'sidecar.log'}</span>
            <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
          </div>
          <div class="agy-card-actions">
            <agy-switch
              ?checked=${autoReload}
              size="sm"
              title="Auto-sync SSE state"
              onChange=${(ev) => {
                autoReload = Boolean(ev.detail?.checked);
              }}
            ></agy-switch>
            <button
              type="button"
              class="agy-btn agy-btn-primary agy-btn-xs"
              onClick=${() => AgyUI.showToast('Sidecar pinged via X-Sidecar-Token', { description: 'Loopback latency: 1.2ms', durationMs: 2400 })}
            >
              Ping API
            </button>
          </div>
        </div>
        <div class="agy-card-desc">
          ${activeTab === 'overview'
            ? 'Zero-dependency Auxiliary Pane shell adapting automatically across all 18 Antigravity IDE themes.'
            : activeTab === 'mcp'
              ? '3 JSON-RPC tools synced live over SSE and offline atomic state.json fallback.'
              : '127.0.0.1 loopback server bound with language-server orphan exit guard.'}
        </div>
        <div class="agy-card-meta">
          <span>port: 54120</span>
          <span>•</span>
          <span>0 external deps</span>
        </div>
      </div>`;
      body.appendChild(card);
    }

    renderPanel();
    stageEl.appendChild(strip);
    stageEl.appendChild(body);
  };
})(typeof window !== 'undefined' ? window : globalThis);
