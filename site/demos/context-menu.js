(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['context-menu-live'] = function mountContextMenuDemo(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    let isPinned = true;
    const status = AgyUI.el('span', { className: 'agy-count-pill' }, 'last action: none');

    function showMenu(anchorOrEv) {
      AgyUI.openContextMenu(anchorOrEv, [
        {
          id: 'pin',
          label: 'Pin Tab',
          icon: 'keep',
          checked: isPinned,
          onClick: () => {
            isPinned = !isPinned;
            status.textContent = `last action: pin=${isPinned}`;
          },
        },
        {
          id: 'open-ext',
          label: 'Open in Browser',
          icon: 'open_in_new',
          onClick: () => {
            status.textContent = 'last action: open-ext';
          },
        },
        { id: 'locked', label: 'Enterprise Audit (Disabled)', icon: 'shield', disabled: true },
        { separator: true },
        {
          id: 'stop',
          label: 'Stop Sidecar Daemon',
          icon: 'delete',
          danger: true,
          onClick: () => {
            status.textContent = 'last action: stop';
          },
        },
      ]);
    }

    const specimen = AgyUI.el('div', { className: 'docs-inline-specimen', style: { marginBottom: '12px' } });
    specimen.innerHTML = `<div class="agy-context-menu" role="menu" aria-label="Static menu anatomy preview">
      <button type="button" class="agy-context-menu-item" role="menuitem"><span class="agy-tab-icon">${AgyUI.iconSvg('keep', 15)}</span><span class="agy-context-menu-label">Pin Tab</span><span class="agy-tab-icon agy-context-menu-check">${AgyUI.iconSvg('check', 14)}</span></button>
      <button type="button" class="agy-context-menu-item" role="menuitem"><span class="agy-tab-icon">${AgyUI.iconSvg('open_in_new', 15)}</span><span class="agy-context-menu-label">Open in Browser</span></button>
      <div class="agy-context-menu-sep" role="separator"></div>
      <button type="button" class="agy-context-menu-item danger" role="menuitem"><span class="agy-tab-icon">${AgyUI.iconSvg('delete', 15)}</span><span class="agy-context-menu-label">Stop Sidecar Daemon</span></button>
    </div>`;

    const controls = AgyUI.el('div', { className: 'docs-demo-row' });
    const openBtn = AgyUI.el(
      'button',
      {
        type: 'button',
        className: 'agy-btn agy-btn-primary',
        onClick: (e) => showMenu(e.currentTarget || openBtn),
      },
      'Open Live Context Menu'
    );
    const rightClickZone = AgyUI.el(
      'div',
      {
        className: 'agy-card',
        style: { marginBottom: '0', padding: '6px 12px', cursor: 'context-menu' },
        onContextmenu: (e) => showMenu(e),
      },
      'Right-click anywhere on this surface'
    );

    controls.appendChild(openBtn);
    controls.appendChild(rightClickZone);
    controls.appendChild(status);
    stageEl.appendChild(specimen);
    stageEl.appendChild(controls);
  };
})(typeof window !== 'undefined' ? window : globalThis);
