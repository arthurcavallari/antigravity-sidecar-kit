(function (win) {
  const doc = win.document;
  if (!doc) return;

  const CURATED_EMPTY_ROUTES = [
    '/',
    '/getting-started/quick-start/',
    '/getting-started/llms/',
    '/ui/themes/',
    '/components/tabs/',
    '/sdk/server/',
  ];

  let searchEntriesCache = null;
  let selectedSearchIdx = 0;
  let lastSearchOpener = null;
  const fallbackEsc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  function openModalSafe(dlg) {
    if (!dlg) return;
    try {
      if (typeof dlg.showModal === 'function' && !dlg.hasAttribute('open')) dlg.showModal();
      else dlg.setAttribute('open', '');
    } catch {
      dlg.setAttribute?.('open', '');
    }
  }

  function closeModalSafe(dlg) {
    if (!dlg) return;
    try {
      dlg.close?.();
    } catch {}
    dlg.removeAttribute?.('open');
  }

  function resolveRouteHref(targetRoute = '/', hash = '') {
    const rootPrefix = doc.documentElement?.getAttribute?.('data-root-prefix') || './';
    const suffix = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
    if (!targetRoute || targetRoute === '/') return `${rootPrefix}index.html${suffix}`;
    const clean = String(targetRoute).replace(/^\/+|\/+$/g, '');
    return `${rootPrefix}${clean}/index.html${suffix}`;
  }

  async function ensureSearchIndex() {
    if (searchEntriesCache) return searchEntriesCache;
    const rootPrefix = doc.documentElement?.getAttribute?.('data-root-prefix') || './';
    try {
      const res = await win.fetch?.(`${rootPrefix}assets/search-index.json`);
      if (res?.ok) {
        searchEntriesCache = await res.json();
        return searchEntriesCache;
      }
    } catch {}
    return [];
  }

  function pickDisplayEntries(entries, q) {
    if (!q) {
      const curated = CURATED_EMPTY_ROUTES.map((r) =>
        entries.find((it) => it.route === r && !it.hash)
      ).filter(Boolean);
      return curated.length >= 2 ? curated : entries.slice(0, 8);
    }
    const scored = [];
    for (const item of entries) {
      const titleLow = String(item.title || '').toLowerCase();
      const hay = `${titleLow} ${String(item.tokens || '').toLowerCase()} ${String(item.summary || '').toLowerCase()}`;
      if (hay.includes(q)) {
        const score = titleLow.startsWith(q) ? 5 : titleLow.includes(q) ? 3 : !item.hash ? 2 : 1;
        scored.push({ item, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 16).map((s) => s.item);
  }

  function renderSearchHits(query = '') {
    const listEl = doc.querySelector?.('[data-docs-search-results]');
    const entries = searchEntriesCache || [];
    if (!listEl) return;
    const trimmed = query.trim();
    const q = trimmed.toLowerCase();
    const top = pickDisplayEntries(entries, q);
    selectedSearchIdx = 0;
    const esc = win.AgyUI?.escHtml || fallbackEsc;
    if (!top.length) {
      listEl.innerHTML = `<li class="docs-search-empty">No matching components or SDK exports for &ldquo;${esc(trimmed)}&rdquo;.</li>`;
      return;
    }
    const grouped = new Map();
    for (const it of top) {
      const sec = it.section || 'Documentation';
      if (!grouped.has(sec)) grouped.set(sec, []);
      grouped.get(sec).push(it);
    }
    let hitIdx = 0;
    const rows = [];
    for (const [sec, items] of grouped.entries()) {
      rows.push(`<li class="docs-search-group-label" aria-hidden="true">${esc(sec)}</li>`);
      for (const it of items) {
        const href = resolveRouteHref(it.route, it.hash);
        const cls = `docs-search-item${hitIdx === 0 ? ' is-selected' : ''}`;
        const prefix = it.hash ? '↳ ' : '';
        rows.push(
          `<li><a class="${cls}" href="${esc(href)}"><strong>${prefix}${esc(it.title)}</strong>${it.summary ? `<span class="docs-search-item-sum">${esc(it.summary)}</span>` : ''}</a></li>`
        );
        hitIdx += 1;
      }
    }
    listEl.innerHTML = rows.join('');
  }

  async function openSearch() {
    const dlg = doc.getElementById?.('docs-search-dialog');
    if (!dlg) return;
    if (!dlg.hasAttribute?.('open')) {
      lastSearchOpener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    }
    openModalSafe(dlg);
    await ensureSearchIndex();
    const input = doc.querySelector?.('[data-docs-search-input]');
    renderSearchHits(input?.value || '');
    input?.focus?.();
  }

  function bindSearchAndDrawer() {
    const dlg = doc.getElementById?.('docs-search-dialog');
    doc.querySelector?.('[data-docs-search-open]')?.addEventListener?.('click', openSearch);
    dlg?.addEventListener?.('close', () => {
      const prev = lastSearchOpener;
      lastSearchOpener = null;
      prev?.focus?.();
    });

    const drawer = doc.getElementById?.('docs-mobile-drawer');
    const drawerBtn = doc.querySelector?.('[data-docs-drawer-open]');
    drawerBtn?.addEventListener?.('click', () => {
      openModalSafe(drawer);
      drawerBtn.setAttribute?.('aria-expanded', 'true');
    });
    drawer?.addEventListener?.('close', () => drawerBtn?.setAttribute?.('aria-expanded', 'false'));
    drawer?.addEventListener?.('click', (e) => {
      if (e.target?.closest?.('.docs-nav-link')) {
        closeModalSafe(drawer);
        drawerBtn?.setAttribute?.('aria-expanded', 'false');
      }
    });

    const inlineToc = doc.querySelector?.('.docs-toc-inline');
    inlineToc?.addEventListener?.('click', (e) => {
      if (e.target?.closest?.('.docs-toc-link')) inlineToc.removeAttribute?.('open');
    });

    doc.querySelector?.('[data-docs-search-results]')?.addEventListener?.('click', (e) => {
      if (e.target?.closest?.('.docs-search-item')) {
        lastSearchOpener = null;
        closeModalSafe(dlg);
      }
    });

    const searchInput = doc.querySelector?.('[data-docs-search-input]');
    searchInput?.addEventListener?.('input', () => renderSearchHits(searchInput.value));
    searchInput?.addEventListener?.('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault?.();
        e.stopPropagation?.();
        closeModalSafe(dlg);
        const prev = lastSearchOpener;
        lastSearchOpener = null;
        prev?.focus?.();
        return;
      }
      const links = Array.from(doc.querySelectorAll?.('.docs-search-item') || []);
      if (!links.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault?.();
        const delta = e.key === 'ArrowDown' ? 1 : links.length - 1;
        selectedSearchIdx = (selectedSearchIdx + delta) % links.length;
        links.forEach((el, i) => el.classList?.toggle?.('is-selected', i === selectedSearchIdx));
        const listEl = doc.querySelector?.('[data-docs-search-results]');
        if (selectedSearchIdx === 0 && listEl) listEl.scrollTop = 0;
        else links[selectedSearchIdx]?.scrollIntoView?.({ block: 'nearest' });
      } else if (e.key === 'Enter' && links[selectedSearchIdx]) {
        e.preventDefault?.();
        const href = links[selectedSearchIdx].getAttribute('href');
        lastSearchOpener = null;
        closeModalSafe(dlg);
        if (href && win.location) win.location.href = href;
      }
    });

    win.addEventListener?.('keydown', (e) => {
      const tag = e.target?.tagName?.toLowerCase?.() || '';
      const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault?.();
        openSearch();
      } else if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault?.();
        openSearch();
      }
    });
  }

  function bindDialogLightDismissFallback() {
    const DialogProto = win.HTMLDialogElement?.prototype;
    if (DialogProto && 'closedBy' in DialogProto) return;
    const isOutside = (e, dlg) => {
      const r = dlg.getBoundingClientRect?.();
      if (!r) return false;
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dlg of Array.from(doc.querySelectorAll?.('dialog[closedby="any"]') || [])) {
      let downOutside = false;
      dlg.addEventListener?.('pointerdown', (e) => {
        downOutside = isOutside(e, dlg);
      });
      dlg.addEventListener?.('pointerup', (e) => {
        if (downOutside && isOutside(e, dlg)) dlg.close?.();
        downOutside = false;
      });
    }
  }

  bindDialogLightDismissFallback();
  bindSearchAndDrawer();

  win.AgyDocsClient = { ...(win.AgyDocsClient || {}), resolveRouteHref, openSearch };
})(typeof window !== 'undefined' ? window : globalThis);
