(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  const TOKEN_SWATCHES = [
    ['--agy-canvas', 'Canvas background'],
    ['--agy-card', 'Card surface'],
    ['--agy-sunken', 'Muted input/well'],
    ['--agy-control', 'Control fill'],
    ['--agy-ink', 'Primary ink'],
    ['--agy-ink-soft', 'Secondary 88% ink'],
    ['--agy-ink-faint', 'Muted label ink'],
    ['--agy-accent', 'Primary accent'],
    ['--agy-ok', 'Success status'],
    ['--agy-warn', 'Warning status'],
    ['--agy-err', 'Error status'],
    ['--agy-rule', 'Border rule'],
  ];

  function readPresetsFromMatrix() {
    const matrix = win.AGY_DOCS_THEMES || {};
    const rows = [];
    for (const key of Object.keys(matrix)) {
      if (!key.endsWith('::normal')) continue;
      const entry = matrix[key];
      const vars = entry?.cssVariables || {};
      rows.push([
        entry.mode,
        entry.preset,
        vars['--background'] || '#101010',
        vars['--foreground'] || '#ffffff',
        vars['--primary'] || '#2F71E3',
      ]);
    }
    return rows.length ? rows : [['dark', 'Default Dark', '#070708', '#FFFFFF', '#2F71E3']];
  }

  demos['themes-matrix'] = function mountThemesMatrix(stageEl, { AgyUI, applyPrefs }) {
    if (!AgyUI) return;
    const grid = AgyUI.el('div', { className: 'docs-swatch-grid' });
    for (const [mode, preset, bg, fg, pri] of readPresetsFromMatrix()) {
      const btn = AgyUI.html`<button
        type="button"
        class="agy-card docs-theme-tile"
        data-theme-swatch="${mode}::${preset}"
        onClick=${() => applyPrefs?.({ mode, preset, pinned: true }, true)}
      >
        <div class="docs-theme-dots">
          <span class="docs-color-dot" style=${{ background: bg }}></span>
          <span class="docs-color-dot" style=${{ background: fg }}></span>
          <span class="docs-color-dot" style=${{ background: pri }}></span>
        </div>
        <div class="docs-theme-tile-name">${preset}</div>
        <span class="agy-count-pill">${mode}</span>
      </button>`;
      grid.appendChild(btn);
    }
    stageEl.appendChild(grid);
  };

  demos['themes-tokens-live'] = function mountLiveTokens(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const grid = AgyUI.el('div', { className: 'docs-swatch-grid' });
    for (const [token, label] of TOKEN_SWATCHES) {
      grid.appendChild(
        AgyUI.html`<div class="agy-card docs-token-chip">
          <span class="docs-color-dot" style=${`background: var(${token})`}></span>
          <div>
            <div><code class="docs-inline-code">${token}</code></div>
            <div class="docs-demo-desc">${label}</div>
          </div>
        </div>`
      );
    }
    stageEl.appendChild(grid);
  };
})(typeof window !== 'undefined' ? window : globalThis);
