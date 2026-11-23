(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['buttons-variants'] = function mountButtonVariants(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html } = AgyUI;
    stageEl.appendChild(html`<div class="docs-demo-row">
      <button type="button" class="agy-btn agy-btn-primary">Primary</button>
      <button type="button" class="agy-btn agy-btn-secondary">Secondary</button>
      <button type="button" class="agy-btn agy-btn-outline">Outline</button>
      <button type="button" class="agy-btn agy-btn-danger">Danger</button>
      <button type="button" class="agy-btn agy-btn-ghost">Ghost</button>
      <button type="button" class="agy-btn agy-btn-primary" disabled>Disabled</button>
    </div>`);
  };

  demos['buttons-sizes-icons'] = function mountButtonSizes(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { el, iconEl, iconSvg } = AgyUI;
    const row = el('div', { className: 'docs-demo-row' });
    row.appendChild(el('button', { type: 'button', className: 'agy-btn agy-btn-xs agy-btn-secondary' }, 'Extra Small (24px)'));
    row.appendChild(
      el('button', { type: 'button', className: 'agy-btn agy-btn-primary has-icon' }, iconEl('play_arrow', 15), 'Default (28px)')
    );
    row.appendChild(el('button', { type: 'button', className: 'agy-btn agy-btn-md agy-btn-outline' }, 'Medium (32px)'));
    row.appendChild(
      el('button', { type: 'button', className: 'agy-btn agy-btn-lg agy-btn-primary has-icon' }, iconEl('download', 16), 'Large (36px)')
    );

    const spinBtn = el('button', {
      type: 'button',
      className: 'agy-icon-btn spinning',
      'aria-label': 'Refresh telemetry (click to pause spin)',
      title: 'Click to toggle .spinning',
      innerHTML: iconSvg('refresh', 16),
      onClick: () => spinBtn.classList.toggle('spinning'),
    });
    const settingsBtn = el('button', {
      type: 'button',
      className: 'agy-icon-btn',
      'aria-label': 'Open settings',
      innerHTML: iconSvg('settings', 16),
    });
    row.appendChild(spinBtn);
    row.appendChild(settingsBtn);
    stageEl.appendChild(row);
  };
})(typeof window !== 'undefined' ? window : globalThis);
