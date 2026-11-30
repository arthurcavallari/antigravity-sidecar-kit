(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['switch-sizes-states'] = function mountSwitches(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html, syncSwitchState } = AgyUI;
    let mdState = true;
    const labelEl = AgyUI.el('span', { className: 'agy-count-pill' }, 'checked: true');
    const mdSwitch = AgyUI.el('agy-switch', {
      checked: true,
      title: 'Medium switch (44x24px)',
      onChange: (e) => {
        mdState = Boolean(e.detail?.checked);
        labelEl.textContent = `checked: ${mdState}`;
      },
    });

    const row = html`<div class="docs-demo-row">
      ${mdSwitch}
      ${labelEl}
      <agy-switch size="sm" checked title="Small switch (28x16px)"></agy-switch>
      <agy-switch disabled title="Disabled off"></agy-switch>
      <agy-switch checked disabled size="sm" title="Disabled on"></agy-switch>
      <button
        type="button"
        class="agy-btn agy-btn-xs agy-btn-outline"
        onClick=${() => {
          mdState = !mdState;
          syncSwitchState(mdSwitch, mdState);
          labelEl.textContent = `checked: ${mdState}`;
        }}
      >
        Toggle via syncSwitchState()
      </button>
    </div>`;
    stageEl.appendChild(row);
  };
})(typeof window !== 'undefined' ? window : globalThis);
