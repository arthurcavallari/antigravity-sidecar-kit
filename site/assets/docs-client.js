(function (win) {
  const doc = win.document;
  if (!doc) return;

  const STORAGE_KEY = 'agy-docs-prefs';
  const FONT_SCALES = [0.9, 1, 1.1, 1.25, 1.4];
  const ONYX_EXTRA_KEYS = [
    '--onyx-frame',
    '--onyx-well',
    '--onyx-raised',
    '--onyx-selected',
    '--onyx-key',
    '--nux-radius-md',
    '--nux-radius-lg',
    '--nux-radius-xl',
    '--nux-radius-2xl',
    '--nux-radius-pill',
  ];

  function readSavedPrefs() {
    try {
      const raw = win.localStorage?.getItem?.(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeSavedPrefs(prefs) {
    try {
      win.localStorage?.setItem?.(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function getSystemMode() {
    try {
      return win.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  const normalizePreset = (preset, mode) => {
    if (preset === 'Onyx Dark') return 'Default Dark';
    if (preset === 'Onyx Light') return 'Default Light';
    return preset || (mode === 'light' ? 'Default Light' : 'Default Dark');
  };

  const normalizeFontScale = (val) => (FONT_SCALES.includes(val) ? val : 1);

  let state = (() => {
    const saved = readSavedPrefs();
    const sysMode = getSystemMode();
    const pinned = Boolean(saved?.pinned);
    const mode = pinned && (saved?.mode === 'light' || saved?.mode === 'dark') ? saved.mode : sysMode;
    return {
      mode,
      preset: normalizePreset(pinned ? saved?.preset : '', mode),
      contrast: saved?.contrast === 'high' ? 'high' : 'normal',
      fontScale: normalizeFontScale(saved?.fontScale),
      pinned,
    };
  })();

  let themeSwitchTimer = null;

  function applyPrefs(next, persist = false) {
    state = { ...state, ...next };
    state.preset = normalizePreset(state.preset, state.mode);
    state.fontScale = normalizeFontScale(state.fontScale);
    const isOnyx = state.preset === 'Default Dark' || state.preset === 'Default Light';
    const root = doc.documentElement;
    if (root) {
      root.setAttribute('data-theme-switching', '');
      root.setAttribute('data-theme', state.mode);
      root.setAttribute('data-follow-host', 'true');
      root.style.setProperty('--docs-font-scale', String(state.fontScale));
      for (const k of ONYX_EXTRA_KEYS) root.style.removeProperty?.(k);
      const key = `${state.mode}::${state.preset}::${state.contrast}`;
      const entry = win.AGY_DOCS_THEMES?.[key];
      if (entry?.cssVariables) {
        for (const [k, v] of Object.entries(entry.cssVariables)) root.style.setProperty(k, v);
      }
      if (themeSwitchTimer) clearTimeout(themeSwitchTimer);
      themeSwitchTimer = setTimeout(() => {
        themeSwitchTimer = null;
        root.removeAttribute?.('data-theme-switching');
      }, 32);
      themeSwitchTimer?.unref?.();
    }
    const meta = doc.querySelector?.('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', state.pinned ? state.mode : 'light dark');
    if (doc.body) {
      if (isOnyx) doc.body.setAttribute('data-newux-theme', 'onyx');
      else doc.body.removeAttribute('data-newux-theme');
    }
    const targetVal = `${state.mode}::${state.preset}`;
    for (const sel of Array.from(doc.querySelectorAll?.('[data-docs-theme-select]') || [])) {
      for (const opt of Array.from(sel.querySelectorAll?.('option') || [])) {
        const isMatch = opt.getAttribute?.('value') === targetVal;
        if (isMatch) opt.setAttribute?.('selected', '');
        else opt.removeAttribute?.('selected');
        try {
          opt.selected = isMatch;
        } catch {}
      }
      try {
        sel.value = targetVal;
      } catch {}
    }
    const isHc = state.contrast === 'high';
    for (const hcBtn of Array.from(doc.querySelectorAll?.('[data-docs-contrast-toggle]') || [])) {
      hcBtn.classList?.toggle?.('active', isHc);
      hcBtn.setAttribute('aria-pressed', isHc ? 'true' : 'false');
    }
    const scaleIdx = FONT_SCALES.indexOf(state.fontScale);
    const pctText = `${Math.round(state.fontScale * 100)}%`;
    for (const rBtn of Array.from(doc.querySelectorAll?.('[data-docs-font-reset]') || [])) {
      rBtn.textContent = pctText;
      rBtn.classList?.toggle?.('active', state.fontScale !== 1);
      rBtn.setAttribute('aria-label', `Reset font size (currently ${pctText})`);
    }
    for (const sBtn of Array.from(doc.querySelectorAll?.('[data-docs-font-step]') || [])) {
      const dir = Number(sBtn.getAttribute('data-docs-font-step'));
      const atBound = (dir < 0 && scaleIdx <= 0) || (dir > 0 && scaleIdx >= FONT_SCALES.length - 1);
      if (atBound) sBtn.setAttribute('disabled', '');
      else sBtn.removeAttribute('disabled');
      try {
        sBtn.disabled = atBound;
      } catch {}
    }
    if (persist) writeSavedPrefs(state);
    if (typeof win.CustomEvent === 'function') {
      win.dispatchEvent?.(new win.CustomEvent('agy-docs-theme-change', { detail: { ...state } }));
    }
  }

  function getDemoContext() {
    return { AgyUI: win.AgyUI, AgyShell: win.AgyShell, getPrefs: () => ({ ...state }), applyPrefs };
  }

  function hydrateDemos() {
    const ctx = getDemoContext();
    const demos = win.AgyDocsDemos || {};
    for (const stageEl of Array.from(doc.querySelectorAll?.('[data-demo-mount]') || [])) {
      const id = stageEl.getAttribute('data-demo-mount');
      const fn = id ? demos[id] : null;
      if (typeof fn === 'function') {
        const cleanup = fn(stageEl, ctx);
        stageEl._demoCleanup = typeof cleanup === 'function' ? cleanup : null;
      }
    }
    const gallery = win.AgyDocsGallery || {};
    for (const prevEl of Array.from(doc.querySelectorAll?.('[data-gallery-preview]') || [])) {
      const id = prevEl.getAttribute('data-gallery-preview');
      const fn = id ? gallery[id] : null;
      if (typeof fn === 'function') fn(prevEl, ctx);
    }
  }

  function bindThemeToolbar() {
    for (const sel of Array.from(doc.querySelectorAll?.('[data-docs-theme-select]') || [])) {
      sel.addEventListener?.('change', () => {
        const rawVal = sel.value || sel.querySelector?.('option[selected]')?.getAttribute?.('value') || '';
        const [mode, preset] = String(rawVal).split('::');
        if (mode && preset) {
          const pinned = mode !== getSystemMode() || preset !== (mode === 'light' ? 'Default Light' : 'Default Dark');
          applyPrefs({ mode, preset, pinned }, true);
        }
      });
    }
    for (const hcBtn of Array.from(doc.querySelectorAll?.('[data-docs-contrast-toggle]') || [])) {
      hcBtn.addEventListener?.('click', () => applyPrefs({ contrast: state.contrast === 'high' ? 'normal' : 'high' }, true));
    }
    for (const stepBtn of Array.from(doc.querySelectorAll?.('[data-docs-font-step]') || [])) {
      stepBtn.addEventListener?.('click', () => {
        const dir = Number(stepBtn.getAttribute('data-docs-font-step')) || 0;
        const curIdx = FONT_SCALES.indexOf(state.fontScale);
        const nextIdx = Math.max(0, Math.min(FONT_SCALES.length - 1, curIdx + dir));
        if (FONT_SCALES[nextIdx] !== state.fontScale) applyPrefs({ fontScale: FONT_SCALES[nextIdx] }, true);
      });
    }
    for (const resetBtn of Array.from(doc.querySelectorAll?.('[data-docs-font-reset]') || [])) {
      resetBtn.addEventListener?.('click', () => applyPrefs({ fontScale: 1 }, true));
    }
    win.addEventListener?.('storage', (e) => {
      if (e?.key === STORAGE_KEY) {
        const next = readSavedPrefs();
        if (next) applyPrefs(next, false);
      }
    });
    win.matchMedia?.('(prefers-color-scheme: light)')?.addEventListener?.('change', () => {
      if (!state.pinned) {
        const sys = getSystemMode();
        applyPrefs({ mode: sys, preset: sys === 'light' ? 'Default Light' : 'Default Dark' }, false);
      }
    });
  }

  applyPrefs(state, false);
  hydrateDemos();
  bindThemeToolbar();

  win.AgyDocsClient = { ...(win.AgyDocsClient || {}), applyPrefs, getDemoContext };
})(typeof window !== 'undefined' ? window : globalThis);
