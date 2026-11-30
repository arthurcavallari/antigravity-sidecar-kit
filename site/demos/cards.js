(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['cards-standard-and-pulse'] = function mountCardsPulse(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html, iconEl } = AgyUI;
    let cardEl = null;
    const view = html`<div
      class="agy-card agy-card-highlight"
      ref=${(el) => {
        cardEl = el;
      }}
    >
      <div class="agy-card-header">
        <div class="agy-card-title">
          ${iconEl('verified', 16)}
          <span>my-sidecar</span>
          <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
        </div>
        <div class="agy-card-actions">
          <button
            type="button"
            class="agy-btn agy-btn-xs agy-btn-secondary"
            onClick=${() => {
              if (!cardEl) return;
              cardEl.classList.remove('agy-card-highlight', 'agy-card-highlight-settled');
              void cardEl.offsetWidth;
              cardEl.classList.add('agy-card-highlight');
            }}
          >
            Replay Highlight Pulse
          </button>
        </div>
      </div>
      <div class="agy-card-desc">
        Lists sidecars from the registry and scans them before install.
      </div>
      <div class="agy-card-meta">
        <span>v1.4.2</span>
        <span>•</span>
        <span>PID 28410</span>
        <span>•</span>
        <span>0 external deps</span>
      </div>
    </div>`;
    stageEl.appendChild(view);
  };

  demos['cards-title-ellipsis'] = function mountCardsEllipsis(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html } = AgyUI;
    stageEl.appendChild(html`<div
      class="agy-card"
      style=${{ width: '280px', maxWidth: '100%', marginBottom: '0' }}
    >
      <div class="agy-card-header" style=${{ marginBottom: '0' }}>
        <div class="agy-card-title">
          <span>my-sidecar-with-a-very-long-package-name</span>
          <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
        </div>
      </div>
    </div>`);
  };

  demos['cards-section-list'] = function mountCardsSection(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html } = AgyUI;
    stageEl.appendChild(html`<div style=${{ display: 'grid', gap: '8px' }}>
      <div class="agy-card-section-bar">
        <span>Active Daemons</span>
        <span class="agy-count-pill">2</span>
      </div>
      <div class="agy-card" style=${{ marginBottom: '0' }}>
        <div class="agy-card-header" style=${{ marginBottom: '0' }}>
          <div class="agy-card-title">
            <span class="agy-status-dot running"></span>
            <span>context-monitor</span>
          </div>
          <span class="agy-badge accent">Aux Pane</span>
        </div>
      </div>
      <div class="agy-card" style=${{ marginBottom: '0' }}>
        <div class="agy-card-header" style=${{ marginBottom: '0' }}>
          <div class="agy-card-title">
            <span class="agy-status-dot hibernated"></span>
            <span>compose-preview</span>
          </div>
          <span class="agy-badge hibernated">Hibernated</span>
        </div>
      </div>
    </div>`);
  };
})(typeof window !== 'undefined' ? window : globalThis);
