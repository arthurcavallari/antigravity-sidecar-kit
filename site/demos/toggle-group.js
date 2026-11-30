(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['toggle-inline-counts'] = function mountToggleInline(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const row = AgyUI.el('div', { className: 'docs-demo-row' });
    const group = AgyUI.el('agy-toggle-group');
    const readout = AgyUI.el('span', { className: 'agy-count-pill' }, 'filter: all');
    group.items = [
      { id: 'all', label: 'All', count: 18 },
      { id: 'running', label: 'Running', count: 5 },
      { id: 'errors', label: 'Errors', count: 1 },
      { id: 'locked', label: 'Enterprise', disabled: true },
    ];
    group.value = 'all';
    group.addEventListener?.('change', (e) => {
      readout.textContent = `filter: ${e.detail?.value || ''}`;
    });
    row.appendChild(group);
    row.appendChild(readout);
    stageEl.appendChild(row);
  };

  demos['toggle-grid-multi'] = function mountToggleGrid(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const wrap = AgyUI.el('div', { style: { maxWidth: '360px' } });
    const gridEl = AgyUI.el('div');
    AgyUI.createToggleGroup(
      gridEl,
      [
        { id: 'day', label: '24h' },
        { id: 'week', label: '7d' },
        { id: 'month', label: '30d' },
      ],
      { activeId: 'week', layout: 'grid' }
    );
    wrap.appendChild(gridEl);
    stageEl.appendChild(wrap);
  };
})(typeof window !== 'undefined' ? window : globalThis);
