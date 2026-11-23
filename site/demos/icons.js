(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['icons-gallery'] = function mountIconsGallery(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const names = Object.keys(AgyUI.ICONS || {});
    let iconSize = 18;

    const toolbar = AgyUI.el('div', { className: 'docs-demo-row', style: { marginBottom: '12px' } });
    const searchWrap = AgyUI.el('div', { className: 'agy-search-box' });
    searchWrap.innerHTML = AgyUI.iconSvg('search', 15, 'agy-search-icon');
    const searchInput = AgyUI.el('input', {
      type: 'search',
      className: 'agy-search-input',
      placeholder: `Filter ${names.length} built-in icons...`,
      'data-icon-filter': '',
    });
    searchWrap.appendChild(searchInput);

    const sizeToggle = AgyUI.el('div');
    const grid = AgyUI.el('div', { className: 'docs-icon-grid' });

    function renderGrid() {
      const q = String(searchInput.value || '').trim().toLowerCase();
      for (const card of Array.from(grid.children || [])) {
        const name = card.getAttribute('data-icon-card') || '';
        card.setAttribute('title', `Copy AgyUI.iconSvg('${name}', ${iconSize})`);
        if (!q || name.toLowerCase().includes(q)) card.removeAttribute('hidden');
        else card.setAttribute('hidden', '');
        const slot = card.querySelector?.('.docs-icon-preview');
        if (slot) slot.innerHTML = AgyUI.iconSvg(name, iconSize);
      }
    }

    for (const name of names) {
      const card = AgyUI.el(
        'button',
        {
          type: 'button',
          className: 'agy-card docs-icon-tile',
          'data-icon-card': name,
          title: `Copy AgyUI.iconSvg('${name}', ${iconSize})`,
          onClick: async () => {
            const snippet = `AgyUI.iconSvg('${name}', ${iconSize})`;
            let copied = false;
            try {
              const clip = win.navigator?.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
              if (typeof clip?.writeText === 'function') {
                await clip.writeText(snippet);
                copied = true;
              }
            } catch {}
            if (copied) {
              AgyUI.showToast?.(`Copied ${snippet}`, { durationMs: 1600 });
            }
          },
        },
        AgyUI.el('span', { className: 'docs-icon-preview', innerHTML: AgyUI.iconSvg(name, iconSize) }),
        AgyUI.el('span', { className: 'docs-icon-label' }, name)
      );
      grid.appendChild(card);
    }

    AgyUI.createToggleGroup(
      sizeToggle,
      [
        { id: '14', label: '14px' },
        { id: '18', label: '18px' },
        { id: '24', label: '24px' },
      ],
      {
        activeId: '18',
        onChange: (val) => {
          iconSize = Number(val) || 18;
          renderGrid();
        },
      }
    );

    searchInput.addEventListener?.('input', renderGrid);
    toolbar.appendChild(searchWrap);
    toolbar.appendChild(sizeToggle);
    stageEl.appendChild(toolbar);
    stageEl.appendChild(grid);
  };
})(typeof window !== 'undefined' ? window : globalThis);
