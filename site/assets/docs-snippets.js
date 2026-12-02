(function (win) {
  const doc = win.document;
  if (!doc) return;

  const SYNC_TAB_PREFIX = 'agy-docs-tab-sync:';

  async function writeClipboardText(raw) {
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
    return copied;
  }

  function flashButtonLabel(btn, nextLabel, restoreLabel, toastMsg = '') {
    btn.textContent = nextLabel;
    btn.classList?.add?.('active');
    if (btn._flashTimer) clearTimeout(btn._flashTimer);
    btn._flashTimer = setTimeout(() => {
      btn._flashTimer = null;
      btn.textContent = restoreLabel;
      btn.classList?.remove?.('active');
    }, 1500);
    btn._flashTimer?.unref?.();
    if (toastMsg) win.AgyUI?.showToast?.(toastMsg, { durationMs: 1800 });
  }

  function setDemoCodeExpanded(codeBody, toggleBtn, expanded) {
    if (!codeBody || !toggleBtn) return;
    if (expanded) codeBody.removeAttribute('hidden');
    else codeBody.setAttribute('hidden', 'until-found');
    toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    toggleBtn.textContent = expanded ? 'Collapse code' : 'Expand code';
  }

  function activateGroupTab(group, targetTab, focusTab = false) {
    const idx = targetTab?.getAttribute?.('data-snippet-tab');
    if (idx === null || idx === undefined) return;
    const tabs = Array.from(group.querySelectorAll?.('[data-snippet-tab]') || []);
    const panels = Array.from(group.querySelectorAll?.('[data-snippet-panel]') || []);
    const copyBtn = group.querySelector?.('[data-snippet-copy]');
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

  function findByAttr(root, attr, val) {
    if (!root || !val) return null;
    for (const el of Array.from(root.querySelectorAll?.(`[${attr}]`) || [])) {
      if (el.getAttribute(attr) === val) return el;
    }
    return null;
  }

  function syncMatchingTabGroups(syncKey, syncId, originGroup) {
    if (!syncKey || !syncId) return;
    try {
      win.sessionStorage?.setItem?.(`${SYNC_TAB_PREFIX}${syncKey}`, syncId);
    } catch {}
    for (const grp of Array.from(doc.querySelectorAll?.('[data-sync-key]') || [])) {
      if (grp === originGroup || grp.getAttribute('data-sync-key') !== syncKey) continue;
      const match = findByAttr(grp, 'data-sync-id', syncId);
      if (match) activateGroupTab(grp, match, false);
    }
  }

  function bindDemoAndSnippetControls() {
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

      const resetBtn = card.querySelector?.('[data-demo-reset]');
      resetBtn?.addEventListener?.('click', () => {
        const demoId = resetBtn.getAttribute('data-demo-reset');
        const stageEl = findByAttr(card, 'data-demo-mount', demoId);
        const fn = demoId ? win.AgyDocsDemos?.[demoId] : null;
        if (stageEl && typeof fn === 'function') {
          stageEl._demoCleanup?.();
          stageEl._demoCleanup = null;
          for (const strip of Array.from(stageEl.querySelectorAll?.('.agy-tab-strip') || [])) {
            strip._disconnectScroll?.();
          }
          win.AgyUI?.closeContextMenu?.(false);
          if (typeof stageEl.replaceChildren === 'function') stageEl.replaceChildren();
          else stageEl.innerHTML = '';
          const cleanup = fn(stageEl, win.AgyDocsClient?.getDemoContext?.() || {});
          stageEl._demoCleanup = typeof cleanup === 'function' ? cleanup : null;
          flashButtonLabel(resetBtn, 'Reset ✓', 'Reset');
        }
      });
    }

    for (const group of Array.from(doc.querySelectorAll?.('[data-snippet-group]') || [])) {
      const tabs = Array.from(group.querySelectorAll?.('[data-snippet-tab]') || []);
      const panels = Array.from(group.querySelectorAll?.('[data-snippet-panel]') || []);
      const codeBody = group.querySelector?.('[data-demo-code-body]');
      const toggleBtn = group.querySelector?.('[data-demo-code-toggle]');
      const syncKey = group.getAttribute?.('data-sync-key') || '';

      if (syncKey) {
        try {
          const savedSyncId = win.sessionStorage?.getItem?.(`${SYNC_TAB_PREFIX}${syncKey}`);
          const savedTab = findByAttr(group, 'data-sync-id', savedSyncId);
          if (savedTab) activateGroupTab(group, savedTab, false);
        } catch {}
      }

      toggleBtn?.addEventListener?.('click', () => {
        const isOpen = toggleBtn.getAttribute('aria-expanded') === 'true';
        setDemoCodeExpanded(codeBody, toggleBtn, !isOpen);
      });
      codeBody?.addEventListener?.('beforematch', () => setDemoCodeExpanded(codeBody, toggleBtn, true));

      const selectTab = (tab, focusTab) => {
        activateGroupTab(group, tab, focusTab);
        if (codeBody && toggleBtn && toggleBtn.getAttribute('aria-expanded') === 'false') {
          setDemoCodeExpanded(codeBody, toggleBtn, true);
        }
        if (syncKey) syncMatchingTabGroups(syncKey, tab.getAttribute('data-sync-id') || '', group);
      };

      for (const tab of tabs) {
        tab.addEventListener?.('click', () => selectTab(tab, false));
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
          selectTab(tabs[nextIdx], true);
        });
      }

      for (const panel of panels) {
        panel.addEventListener?.('beforematch', () => {
          const idx = panel.getAttribute('data-snippet-panel');
          const matchTab = tabs.find((t) => t.getAttribute('data-snippet-tab') === idx);
          if (matchTab) activateGroupTab(group, matchTab, false);
          if (codeBody && toggleBtn) setDemoCodeExpanded(codeBody, toggleBtn, true);
        });
      }
    }

    for (const copyBtn of Array.from(doc.querySelectorAll?.('[data-snippet-copy]') || [])) {
      copyBtn.addEventListener?.('click', async () => {
        const raw = decodeURIComponent(copyBtn.getAttribute('data-raw-code') || '');
        if (await writeClipboardText(raw)) flashButtonLabel(copyBtn, 'Copied', 'Copy', 'Copied snippet to clipboard');
      });
    }

    for (const mdBtn of Array.from(doc.querySelectorAll?.('[data-copy-page-md]') || [])) {
      mdBtn.addEventListener?.('click', async () => {
        const mdUrl = mdBtn.getAttribute('data-copy-page-md') || './index.md';
        let mdText = mdBtn._cachedMd || '';
        if (!mdText) {
          try {
            const res = await win.fetch?.(mdUrl);
            if (res?.ok) {
              mdText = await res.text();
              mdBtn._cachedMd = mdText;
            }
          } catch {}
        }
        if (mdText && (await writeClipboardText(mdText))) {
          flashButtonLabel(mdBtn, 'Copied', 'Copy Markdown', 'Copied page Markdown to clipboard');
        } else {
          win.AgyUI?.showToast?.('Failed to copy page Markdown', { error: true, durationMs: 2200 });
        }
      });
    }
  }

  bindDemoAndSnippetControls();
})(typeof window !== 'undefined' ? window : globalThis);
