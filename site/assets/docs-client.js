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
      for (const k of ONYX_EXTRA_KEYS) {
        root.style.removeProperty?.(k);
      }
      const key = `${state.mode}::${state.preset}::${state.contrast}`;
      const entry = win.AGY_DOCS_THEMES?.[key];
      if (entry?.cssVariables) {
        for (const [k, v] of Object.entries(entry.cssVariables)) {
          root.style.setProperty(k, v);
        }
      }
      if (themeSwitchTimer) clearTimeout(themeSwitchTimer);
      themeSwitchTimer = setTimeout(() => {
        themeSwitchTimer = null;
        root.removeAttribute?.('data-theme-switching');
      }, 32);
      themeSwitchTimer?.unref?.();
    }
    const meta = doc.querySelector?.('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', state.pinned ? state.mode : 'light dark');
    }
    if (doc.body) {
      if (isOnyx) doc.body.setAttribute('data-newux-theme', 'onyx');
      else doc.body.removeAttribute('data-newux-theme');
    }
    const sel = doc.querySelector?.('[data-docs-theme-select]');
    if (sel) {
      const targetVal = `${state.mode}::${state.preset}`;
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

  function hydrateDemos() {
    const ctx = { AgyUI: win.AgyUI, AgyShell: win.AgyShell, getPrefs: () => ({ ...state }), applyPrefs };
    const demos = win.AgyDocsDemos || {};
    for (const stageEl of Array.from(doc.querySelectorAll?.('[data-demo-mount]') || [])) {
      const id = stageEl.getAttribute('data-demo-mount');
      const fn = id ? demos[id] : null;
      if (typeof fn === 'function') fn(stageEl, ctx);
    }
    const gallery = win.AgyDocsGallery || {};
    for (const prevEl of Array.from(doc.querySelectorAll?.('[data-gallery-preview]') || [])) {
      const id = prevEl.getAttribute('data-gallery-preview');
      const fn = id ? gallery[id] : null;
      if (typeof fn === 'function') fn(prevEl, ctx);
    }
  }

  function activateSnippetTab(tabs, panels, copyBtn, targetTab, focusTab = false) {
    const idx = targetTab?.getAttribute?.('data-snippet-tab');
    if (idx === null || idx === undefined) return;
    for (const t of tabs) {
      const active = t === targetTab;
      t.classList?.toggle?.('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.setAttribute('tabindex', active ? '0' : '-1');
      if (active && focusTab) t.focus?.();
    }
    for (const p of panels) {
      const match = p.getAttribute('data-snippet-panel') === idx;
      if (match) {
        p.removeAttribute('hidden');
        p.setAttribute('tabindex', '0');
        if (copyBtn) copyBtn.setAttribute('data-raw-code', p.getAttribute('data-raw-code') || '');
      } else {
        p.setAttribute('hidden', 'until-found');
        p.removeAttribute('tabindex');
      }
    }
  }

  function bindDemoControls() {
    for (const card of Array.from(doc.querySelectorAll?.('[data-demo-card]') || [])) {
      const viewport = card.querySelector?.('.docs-demo-viewport');
      const widthBtns = Array.from(card.querySelectorAll?.('[data-demo-width]') || []);
      for (const btn of widthBtns) {
        btn.addEventListener?.('click', () => {
          const w = btn.getAttribute('data-demo-width') || 'full';
          viewport?.setAttribute('data-width', w);
          for (const b of widthBtns) {
            const on = b === btn;
            b.classList?.toggle?.('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          }
          for (const strip of Array.from(card.querySelectorAll?.('.agy-tab-strip') || [])) {
            strip._updateOverflow?.();
          }
        });
      }

      const group = card.querySelector?.('[data-snippet-group]');
      if (!group) continue;
      const tabs = Array.from(group.querySelectorAll?.('[data-snippet-tab]') || []);
      const panels = Array.from(group.querySelectorAll?.('[data-snippet-panel]') || []);
      const copyBtn = group.querySelector?.('[data-snippet-copy]');
      for (const tab of tabs) {
        tab.addEventListener?.('click', () => activateSnippetTab(tabs, panels, copyBtn, tab, false));
        tab.addEventListener?.('keydown', (e) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key) || tabs.length < 2) return;
          e.preventDefault?.();
          const curIdx = Math.max(0, tabs.indexOf(tab));
          const nextIdx =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? tabs.length - 1
                : e.key === 'ArrowRight'
                  ? (curIdx + 1) % tabs.length
                  : (curIdx - 1 + tabs.length) % tabs.length;
          activateSnippetTab(tabs, panels, copyBtn, tabs[nextIdx], true);
        });
      }
      for (const panel of panels) {
        panel.addEventListener?.('beforematch', () => {
          const idx = panel.getAttribute('data-snippet-panel');
          const matchTab = tabs.find((t) => t.getAttribute('data-snippet-tab') === idx);
          if (matchTab) activateSnippetTab(tabs, panels, copyBtn, matchTab, false);
        });
      }
    }

    for (const copyBtn of Array.from(doc.querySelectorAll?.('[data-snippet-copy]') || [])) {
      copyBtn.addEventListener?.('click', async () => {
        const encoded = copyBtn.getAttribute('data-raw-code') || '';
        const raw = decodeURIComponent(encoded);
        let copied = false;
        const clip = win.navigator?.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
        try {
          if (typeof clip?.writeText === 'function') {
            await clip.writeText(raw);
            copied = true;
          }
        } catch {}
        if (!copied && typeof doc.execCommand === 'function') {
          const ta = doc.createElement('textarea');
          ta.value = raw;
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
          copyBtn.textContent = 'Copied';
          copyBtn.classList?.add?.('active');
          if (copyBtn._copyTimer) clearTimeout(copyBtn._copyTimer);
          copyBtn._copyTimer = setTimeout(() => {
            copyBtn._copyTimer = null;
            copyBtn.textContent = 'Copy';
            copyBtn.classList?.remove?.('active');
          }, 1500);
          copyBtn._copyTimer?.unref?.();
          win.AgyUI?.showToast?.('Copied snippet to clipboard', { durationMs: 1800 });
        }
      });
    }
  }

  function bindThemeToolbar() {
    const sel = doc.querySelector?.('[data-docs-theme-select]');
    sel?.addEventListener?.('change', () => {
      const [mode, preset] = String(sel.value || '').split('::');
      if (mode && preset) {
        const pinned = mode !== getSystemMode() || preset !== (mode === 'light' ? 'Default Light' : 'Default Dark');
        applyPrefs({ mode, preset, pinned }, true);
      }
    });
    for (const hcBtn of Array.from(doc.querySelectorAll?.('[data-docs-contrast-toggle]') || [])) {
      hcBtn.addEventListener?.('click', () => {
        applyPrefs({ contrast: state.contrast === 'high' ? 'normal' : 'high' }, true);
      });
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
  bindDemoControls();
  bindThemeToolbar();

  win.AgyDocsClient = { ...(win.AgyDocsClient || {}), applyPrefs };
})(typeof window !== 'undefined' ? window : globalThis);
