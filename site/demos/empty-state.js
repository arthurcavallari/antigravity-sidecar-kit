(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['empty-state-cta'] = function mountEmptyState(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const markup = AgyUI.renderEmptyState({
      icon: 'extension',
      message: 'No active sidecar trajectories in this workspace yet.',
      actionHtml:
        '<button type="button" class="agy-btn agy-btn-primary agy-btn-xs" data-empty-cta="" style="margin-top: 6px;">Start Sidecar</button>',
    });
    const holder = AgyUI.el('div', { className: 'agy-card', style: { marginBottom: '0' }, innerHTML: markup });
    const ctaBtn = holder.querySelector?.('[data-empty-cta]');
    ctaBtn?.addEventListener?.('click', () => {
      AgyUI.showToast?.('Sidecar daemon launched on loopback', { durationMs: 1800 });
    });
    stageEl.appendChild(holder);
  };
})(typeof window !== 'undefined' ? window : globalThis);
