(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['icons-gallery'] = function mountIconsGallery(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const doc = win.document;
    const names = Object.keys(AgyUI.ICONS || {});
    let iconSize = 18;

    const toolbar = AgyUI.el('div', { className: 'docs-demo-row', style: { marginBottom: '12px' } });
    const searchWrap = AgyUI.el('div', { className: 'agy-search-box' });
    searchWrap.innerHTML = AgyUI.iconSvg('search', 15, 'agy-search-icon');
    const searchInput = AgyUI.el('input', {
      type: 'search',
      className: 'agy-search-input',
      placeholder: `Filter ${names.length} built-in icons...`,
      'aria-label': 'Filter built-in icons',
      'data-icon-filter': '',
    });
    searchWrap.appendChild(searchInput);

    const sizeToggle = AgyUI.el('div');
    const grid = AgyUI.el('div', { className: 'docs-icon-grid' });
    const emptyEl = AgyUI.el('div', { className: 'agy-empty-state', 'data-icon-empty': '' });
    emptyEl.setAttribute('hidden', '');

    function renderGrid() {
      const rawQuery = String(searchInput.value || '').trim();
      const q = rawQuery.toLowerCase();
      let visibleCount = 0;
      for (const card of Array.from(grid.children || [])) {
        const name = card.getAttribute('data-icon-card') || '';
        card.setAttribute('title', `Copy AgyUI.iconSvg('${name}', ${iconSize})`);
        const isMatch = !q || name.toLowerCase().includes(q);
        if (isMatch) {
          card.removeAttribute('hidden');
          visibleCount++;
        } else {
          card.setAttribute('hidden', '');
        }
        const slot = card.querySelector?.('.docs-icon-preview');
        if (slot) slot.innerHTML = AgyUI.iconSvg(name, iconSize);
      }
      if (visibleCount === 0) {
        emptyEl.innerHTML = `${AgyUI.iconSvg('search', 22)}<span>No built-in icons matching "${AgyUI.escHtml(rawQuery)}".</span>`;
        emptyEl.removeAttribute('hidden');
      } else {
        emptyEl.setAttribute('hidden', '');
      }
    }

    for (const name of names) {
      const labelEl = AgyUI.el('span', { className: 'docs-icon-label' }, name);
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
            if (!copied && typeof doc?.execCommand === 'function') {
              const ta = doc.createElement('textarea');
              ta.value = snippet;
              ta.setAttribute?.('readonly', '');
              if (ta.style) ta.style.position = 'fixed';
              doc.body?.appendChild?.(ta);
              try {
                ta.select?.();
                copied = Boolean(doc.execCommand('copy'));
              } catch {}
              ta.remove?.();
            }
            if (copied) {
              labelEl.textContent = 'Copied!';
              if (card._copyTimer) clearTimeout(card._copyTimer);
              card._copyTimer = setTimeout(() => {
                card._copyTimer = null;
                labelEl.textContent = name;
              }, 1200);
              card._copyTimer?.unref?.();
              AgyUI.showToast?.(`Copied ${snippet}`, { durationMs: 1600 });
            }
          },
        },
        AgyUI.el('span', { className: 'docs-icon-preview', innerHTML: AgyUI.iconSvg(name, iconSize) }),
        labelEl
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
    stageEl.appendChild(emptyEl);
  };
})(typeof window !== 'undefined' ? window : globalThis);
