(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['modal-download-specimen'] = function mountModalDemo(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const specimen = AgyUI.el('div', { style: { marginBottom: '12px' } });
    specimen.innerHTML = `<div class="agy-modal agy-download-modal">
      <div class="agy-modal-header">
        <h3 class="agy-modal-title">Export Session Markdown</h3>
        <button type="button" class="agy-icon-btn agy-modal-close" aria-label="Specimen close">${AgyUI.iconSvg('close', 16)}</button>
      </div>
      <div class="agy-modal-body">
        <p class="agy-modal-desc">Fallback dialog shown when sandboxed iframes block popups and direct downloads.</p>
        <div class="agy-modal-file">trajectory-summary.md</div>
      </div>
      <div class="agy-modal-actions">
        <button type="button" class="agy-btn agy-btn-secondary">Close</button>
        <button type="button" class="agy-btn agy-btn-secondary">Copy text</button>
        <span class="agy-btn agy-btn-primary">Download trajectory-summary.md</span>
      </div>
    </div>`;

    const triggerRow = AgyUI.html`<div class="docs-demo-row">
      <button
        type="button"
        class="agy-btn agy-btn-primary"
        data-trigger-download-modal=""
        onClick=${() => {
          const payload = '# Trajectory Export\n\n- Steps: 18\n- Status: DONE\n';
          const blob =
            typeof Blob === 'function'
              ? new Blob([payload], { type: 'text/markdown;charset=utf-8' })
              : { type: 'text/markdown', text: async () => payload };
          AgyUI.openDownloadModal({
            blob,
            filename: 'trajectory-summary.md',
            title: 'Export Session Markdown',
            metaText: 'Save trajectory-summary.md directly or copy its Markdown text.',
          });
        }}
      >
        Open Live Download Modal
      </button>
    </div>`;

    stageEl.appendChild(specimen);
    stageEl.appendChild(triggerRow);
  };
})(typeof window !== 'undefined' ? window : globalThis);
