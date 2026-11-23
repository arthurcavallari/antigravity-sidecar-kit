(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['badges-all-states'] = function mountBadges(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html, formatStatusBadge, formatBadgeLabel, renderCountPill } = AgyUI;
    const mapped = formatStatusBadge('HIBERNATED', false, false);
    const pidLabel = formatBadgeLabel('PID 4192');

    const wrap = html`<div style=${{ display: 'grid', gap: '12px' }}>
      <div class="docs-demo-row">
        <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
        <span class="agy-badge hibernated"><span class="agy-badge-dot"></span>${mapped.label}</span>
        <span class="agy-badge stopped"><span class="agy-badge-dot"></span>Stopped</span>
        <span class="agy-badge errored"><span class="agy-badge-dot"></span>Errored</span>
        <span class="agy-badge starting"><span class="agy-badge-dot"></span>Starting</span>
        <span class="agy-badge builtin">Built-in</span>
      </div>
      <div class="docs-demo-row">
        <span class="agy-status-dot running" title="running"></span>
        <span class="agy-status-dot hibernated" title="hibernated"></span>
        <span class="agy-status-dot" title="stopped"></span>
        <span class="agy-status-dot errored" title="errored"></span>
        <span class="agy-status-dot update" title="update"></span>
        <span class="agy-count-pill">${pidLabel}</span>
      </div>
    </div>`;
    const pillProbe = AgyUI.el('span', { innerHTML: renderCountPill('42 items') });
    if (pillProbe.firstElementChild) wrap.lastElementChild.appendChild(pillProbe.firstElementChild);
    stageEl.appendChild(wrap);
  };
})(typeof window !== 'undefined' ? window : globalThis);
