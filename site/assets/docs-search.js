(function (win) {
  const doc = win.document;
  if (!doc) return;

  const SIDEBAR_SCROLL_KEY = 'agy-docs-sidebar-scroll';
  let searchEntriesCache = null;
  let selectedSearchIdx = 0;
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
    const q = query.trim().toLowerCase();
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
    openModalSafe(dlg);
    await ensureSearchIndex();
    const input = doc.querySelector?.('[data-docs-search-input]');
    renderSearchHits(input?.value || '');
    input?.focus?.();
  }

  function bindSearchAndDrawer() {
    const dlg = doc.getElementById?.('docs-search-dialog');
    doc.querySelector?.('[data-docs-search-open]')?.addEventListener?.('click', openSearch);
    const drawer = doc.getElementById?.('docs-mobile-drawer');
    doc.querySelector?.('[data-docs-drawer-open]')?.addEventListener?.('click', () => {
      openModalSafe(drawer);
    });

    doc.querySelector?.('[data-docs-search-results]')?.addEventListener?.('click', (e) => {
      const link = e.target?.closest?.('.docs-search-item');
      if (link) {
        dlg?.close?.();
        dlg?.removeAttribute?.('open');
      }
    });

    const searchInput = doc.querySelector?.('[data-docs-search-input]');
    searchInput?.addEventListener?.('input', () => renderSearchHits(searchInput.value));
    searchInput?.addEventListener?.('keydown', (e) => {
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
        dlg?.close?.();
        dlg?.removeAttribute?.('open');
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

    const IO = win.IntersectionObserver || (typeof IntersectionObserver === 'function' ? IntersectionObserver : null);
    const tocLinks = Array.from(doc.querySelectorAll?.('.docs-toc-link') || []);
    if (!IO || !tocLinks.length) return;
    const byId = new Map();
    for (const link of tocLinks) {
      const href = link.getAttribute('href') || '';
      if (href.startsWith('#')) byId.set(href.slice(1), link);
    }
    const obs = new IO(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target?.id) {
            for (const [id, link] of byId.entries()) {
              link.classList?.toggle?.('is-active', id === entry.target.id);
            }
            break;
          }
        }
      },
      { rootMargin: '-64px 0px -70% 0px' }
    );
    for (const id of byId.keys()) {
      const sec = doc.getElementById?.(id);
      if (sec) obs.observe(sec);
    }
  }

  bindSearchAndDrawer();
  bindSidebarScrollAndToc();

  win.AgyDocsClient = { ...(win.AgyDocsClient || {}), resolveRouteHref, openSearch };
})(typeof window !== 'undefined' ? window : globalThis);
