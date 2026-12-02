(function (win) {
  const doc = win.document;
  if (!doc) return;

  const SIDEBAR_SCROLL_KEY = 'agy-docs-sidebar-scroll';
  const NAV_GROUPS_KEY = 'agy-docs-nav-groups';

  function readSavedNavGroups() {
    try {
      const raw = win.sessionStorage?.getItem?.(NAV_GROUPS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function writeSavedNavGroups(map) {
    try {
      win.sessionStorage?.setItem?.(NAV_GROUPS_KEY, JSON.stringify(map));
    } catch {}
  }

  function setGroupOpenState(slug, isOpen) {
    for (const grp of Array.from(doc.querySelectorAll?.('[data-nav-group]') || [])) {
      if (grp.getAttribute('data-nav-group') !== slug) continue;
      const btn = grp.querySelector?.('[data-nav-toggle]');
      btn?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
  }

  function bindCollapsibleNavGroups() {
    const saved = readSavedNavGroups();
    const seenSlugs = new Set();
    for (const grp of Array.from(doc.querySelectorAll?.('[data-nav-group]') || [])) {
      const slug = grp.getAttribute('data-nav-group');
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      const hasCurrent = Boolean(grp.querySelector?.('[aria-current="page"]'));
      const defaultOpen = grp.getAttribute('data-default-open') === 'true';
      const initialOpen = hasCurrent ? true : Object.hasOwn(saved, slug) ? Boolean(saved[slug]) : defaultOpen;
      setGroupOpenState(slug, initialOpen);
    }

    for (const btn of Array.from(doc.querySelectorAll?.('[data-nav-toggle]') || [])) {
      btn.addEventListener?.('click', () => {
        const grp = btn.closest?.('[data-nav-group]');
        const slug = grp?.getAttribute?.('data-nav-group');
        if (!slug) return;
        const nextOpen = btn.getAttribute('aria-expanded') !== 'true';
        setGroupOpenState(slug, nextOpen);
        const map = readSavedNavGroups();
        map[slug] = nextOpen;
        writeSavedNavGroups(map);
      });
    }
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
      for (const item of sections) item.link.classList?.toggle?.('is-active', item.id === activeId);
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

  bindCollapsibleNavGroups();
  bindSidebarScrollAndToc();
})(typeof window !== 'undefined' ? window : globalThis);
