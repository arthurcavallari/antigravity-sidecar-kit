(function (win) {
  const doc = win.document;
  if (!doc) return;

  const SIDEBAR_SCROLL_KEY = 'agy-docs-sidebar-scroll';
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
      searchEntriesCache = res?.ok ? await res.json() : [];
    } catch {
      searchEntriesCache = [];
    }
    return searchEntriesCache;
  }

  function renderSearchHits(query = '') {
    const listEl = doc.querySelector?.('[data-docs-search-results]');
    if (!listEl || !searchEntriesCache) return;
    const trimmed = query.trim();
    const q = trimmed.toLowerCase();
    const scored = [];
    for (const item of searchEntriesCache) {
      const titleLow = String(item.title || '').toLowerCase();
      const hay = `${titleLow} ${String(item.tokens || '').toLowerCase()} ${String(item.summary || '').toLowerCase()}`;
      if (!q || hay.includes(q)) {
        const score = !q ? 1 : titleLow.startsWith(q) ? 4 : titleLow.includes(q) ? 3 : 1;
        scored.push({ item, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 16).map((s) => s.item);
    selectedSearchIdx = 0;
    const esc = win.AgyUI?.escHtml || fallbackEsc;
    if (!top.length) {
      listEl.innerHTML = `<li class="docs-search-empty">No matching components or SDK exports for &ldquo;${esc(trimmed)}&rdquo;.</li>`;
      return;
    }
    listEl.innerHTML = top
      .map((it, idx) => {
        const href = resolveRouteHref(it.route, it.hash);
        const cls = `docs-search-item${idx === 0 ? ' is-selected' : ''}`;
        return `<li><a class="${cls}" href="${esc(href)}"><span class="docs-search-item-sec">${esc(it.section)}</span><strong>${esc(it.title)}</strong>${it.summary ? `<span class="docs-search-item-sum">${esc(it.summary)}</span>` : ''}</a></li>`;
      })
      .join('');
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
    drawer?.addEventListener?.('close', () => {
      drawerBtn?.setAttribute?.('aria-expanded', 'false');
    });
    drawer?.addEventListener?.('click', (e) => {
      if (e.target?.closest?.('.docs-nav-link')) {
        closeModalSafe(drawer);
        drawerBtn?.setAttribute?.('aria-expanded', 'false');
      }
    });

    const inlineToc = doc.querySelector?.('.docs-toc-inline');
    inlineToc?.addEventListener?.('click', (e) => {
      if (e.target?.closest?.('.docs-toc-link')) {
        inlineToc.removeAttribute?.('open');
      }
    });

    doc.querySelector?.('[data-docs-search-results]')?.addEventListener?.('click', (e) => {
      const link = e.target?.closest?.('.docs-search-item');
      if (link) {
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
        links[selectedSearchIdx]?.scrollIntoView?.({ block: 'nearest' });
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

  function bindSidebarScrollAndToc() {
    const sidebar = doc.querySelector?.('.docs-sidebar');
    if (sidebar) {
      try {
        const savedScroll = win.sessionStorage?.getItem?.(SIDEBAR_SCROLL_KEY);
        if (savedScroll) sidebar.scrollTop = Number(savedScroll) || 0;
      } catch {}
      sidebar.addEventListener?.(
        'scroll',
        () => {
          try {
            win.sessionStorage?.setItem?.(SIDEBAR_SCROLL_KEY, String(Math.round(sidebar.scrollTop || 0)));
          } catch {}
        },
        { passive: true }
      );
    }

    const tocLinks = Array.from(doc.querySelectorAll?.('.docs-toc .docs-toc-link') || []);
    if (!tocLinks.length) return;
    const sections = [];
    for (const link of tocLinks) {
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) continue;
      const id = href.slice(1);
      const sec = doc.getElementById?.(id);
      if (sec) sections.push({ id, link, sec });
    }
    if (!sections.length) return;

    const setActiveId = (activeId) => {
      for (const item of sections) {
        item.link.classList?.toggle?.('is-active', item.id === activeId);
      }
    };

    const syncActiveOnScroll = () => {
      const scrollY = win.scrollY ?? win.pageYOffset ?? 0;
      const vh = win.innerHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      if (scrollY > 0 && vh > 0 && docH > 0 && scrollY + vh >= docH - 12) {
        setActiveId(sections[sections.length - 1].id);
        return;
      }
      let activeId = sections[0].id;
      for (const item of sections) {
        const top = item.sec.getBoundingClientRect?.()?.top ?? Infinity;
        if (top <= 96) activeId = item.id;
      }
      setActiveId(activeId);
    };

    syncActiveOnScroll();
    win.addEventListener?.('scroll', syncActiveOnScroll, { passive: true });
    win.addEventListener?.('resize', syncActiveOnScroll, { passive: true });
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
  bindSidebarScrollAndToc();

  win.AgyDocsClient = { ...(win.AgyDocsClient || {}), resolveRouteHref, openSearch };
})(typeof window !== 'undefined' ? window : globalThis);
