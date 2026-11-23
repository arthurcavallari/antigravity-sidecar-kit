(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  const PRESET_LIST = [
    ['dark', 'Onyx Dark', '#070708', '#FFFFFF', '#2F71E3'],
    ['dark', 'Default Dark', '#101010', '#cccccc', '#007acc'],
    ['dark', 'Legacy Dark', '#101010', '#cccccc', '#007acc'],
    ['dark', 'Catppuccin', '#24273A', '#CAD3F5', '#C6A0F6'],
    ['dark', 'Dracula', '#282A36', '#F8F8F2', '#BD93F9'],
    ['dark', 'Gruvbox Material', '#141617', '#d4be98', '#e78a4e'],
    ['dark', 'Monokai', '#272822', '#F8F8F2', '#F92672'],
    ['dark', 'One Dark Pro', '#282C34', '#ABB2BF', '#61AFEF'],
    ['dark', 'Tokyo Night', '#1A1B26', '#A9B1D6', '#7AA2F7'],
    ['dark', 'Solarized Dark', '#002B36', '#93A1A1', '#268BD2'],
    ['dark', 'Vesper', '#101010', '#FFFFFF', '#FFC799'],
    ['light', 'Onyx Light', '#FFFFFF', '#0A0A0C', '#2F75C3'],
    ['light', 'Default Light', '#F9F9F9', '#101010', '#007acc'],
    ['light', 'Legacy Light', '#F9F9F9', '#101010', '#007acc'],
    ['light', 'Catppuccin', '#EAECF0', '#4C4F69', '#8839EF'],
    ['light', 'Gruvbox Material', '#f9f5d7', '#4f3829', '#c35e0a'],
    ['light', 'One Light', '#F5F5F5', '#383A42', '#4078F2'],
    ['light', 'Solarized Light', '#FAF4E5', '#435155', '#CB4B16'],
  ];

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

  demos['themes-matrix'] = function mountThemesMatrix(stageEl, { AgyUI, applyPrefs }) {
    if (!AgyUI) return;
    const grid = AgyUI.el('div', { className: 'docs-swatch-grid' });
    for (const [mode, preset, bg, fg, pri] of PRESET_LIST) {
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
