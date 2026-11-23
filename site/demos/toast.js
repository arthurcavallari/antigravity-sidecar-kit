(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['toast-live-and-specimen'] = function mountToastDemo(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const specimens = AgyUI.el('div', {
      className: 'docs-inline-specimen',
      style: { display: 'grid', gap: '10px', marginBottom: '12px' },
    });
    specimens.innerHTML = `
      <div class="agy-toast">
        <div class="agy-toast-text">
          <div class="agy-toast-title">Configuration saved</div>
          <div class="agy-toast-description">Preserved sidecars.my-sidecar.projectId in config.json.</div>
        </div>
        <button type="button" class="agy-toast-close" aria-label="Dismiss specimen">${AgyUI.iconSvg('close', 16)}</button>
      </div>
      <div class="agy-toast error">
        <div class="agy-toast-text">
          <div class="agy-toast-title">Language Server unreachable</div>
          <div class="agy-toast-description">Falling back to cached runtime.json credentials.</div>
        </div>
        <button type="button" class="agy-toast-close" aria-label="Dismiss error specimen">${AgyUI.iconSvg('close', 16)}</button>
      </div>
    `;

    const actions = AgyUI.html`<div class="docs-demo-row">
      <button
        type="button"
        class="agy-btn agy-btn-primary"
        onClick=${() =>
          AgyUI.showToast('Sidecar restarted', {
            description: 'Hover or focus the toast to pause its 5s timer.',
          })}
      >
        Show Live Toast
      </button>
      <button
        type="button"
        class="agy-btn agy-btn-danger"
        onClick=${() =>
          AgyUI.showToast('Connect RPC 503 Unavailable', {
            description: 'Retrying GetCascadeTrajectorySteps in 2s.',
            error: true,
          })}
      >
        Show Error Toast
      </button>
    </div>`;

    stageEl.appendChild(specimens);
    stageEl.appendChild(actions);
  };
})(typeof window !== 'undefined' ? window : globalThis);
