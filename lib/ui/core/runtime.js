(function (win) {
  const ui = (win.AgyUI = win.AgyUI || {});

  ui.VISIBILITY_MESSAGE_TYPE = 'sidecar-visibility';

  function resolveAssetToken(w) {
    try {
      const doc = w.document || (typeof document !== 'undefined' ? document : null);
      const nodes = doc?.querySelectorAll?.('script[src*="token="], link[href*="token="]') || [];
      for (const el of nodes) {
        const ref = el.getAttribute?.('src') || el.getAttribute?.('href') || '';
        const tok = new URL(ref, 'http://127.0.0.1').searchParams.get('token');
        if (tok) return (w.__AGY_TOKEN__ = tok);
      }
    } catch {}
    return '';
  }

  ui.apiCall = async function apiCall(path, body = {}, init = {}) {
    const fn = win.sidecar?.fetch || (typeof win.fetch === 'function' ? win.fetch.bind(win) : fetch);
    const cfgTok =
      typeof win.__ANTIGRAVITY_SIDECAR_CONFIG__?.token === 'string' && win.__ANTIGRAVITY_SIDECAR_CONFIG__.token
        ? win.__ANTIGRAVITY_SIDECAR_CONFIG__.token
        : '';
    const rawSearch =
      typeof win.__ANTIGRAVITY_SIDECAR_SEARCH__ === 'string' && win.__ANTIGRAVITY_SIDECAR_SEARCH__
        ? win.__ANTIGRAVITY_SIDECAR_SEARCH__
        : win.location?.search || '';
    const normSearch = rawSearch && !rawSearch.startsWith('?') ? `?${rawSearch}` : rawSearch;
    const searchTok = normSearch ? new URLSearchParams(normSearch).get('token') : '';
    const urlToken =
      cfgTok ||
      searchTok ||
      win.__AGY_TOKEN__ ||
      win.AgyShell?.getUiToken?.() ||
      resolveAssetToken(win) ||
      '';
    const res = await fn(path, {
      method: 'POST',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(urlToken ? { 'X-Sidecar-Token': urlToken } : {}),
        ...(init.headers || {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data;
  };

  ui.formatStatusBadge = function formatStatusBadge(rawBadge = '', isRunning = false, isErrored = false) {
    if (isRunning || rawBadge === 'RUNNING') return { label: 'Running', state: 'running' };
    if (isErrored || rawBadge === 'ERRORED') return { label: 'Error', state: 'errored' };
    if (rawBadge === 'HIBERNATED') return { label: 'Hibernated', state: 'hibernated' };
    if (rawBadge === 'STOPPED') return { label: 'Stopped', state: 'stopped' };
    if (rawBadge === 'STARTING') return { label: 'Starting', state: 'starting' };
    return {
      label: rawBadge ? rawBadge.charAt(0).toUpperCase() + rawBadge.slice(1).toLowerCase() : 'Stopped',
      state: 'stopped',
    };
  };

  ui.formatBadgeLabel = function formatBadgeLabel(rawBadge = '') {
    const s = String(rawBadge || '').trim();
    if (!s) return '';
    if (/^PID\b/i.test(s)) return s;
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  };

  ui.readHostVisibility = function readHostVisibility(msgData) {
    if (!msgData || msgData.type !== ui.VISIBILITY_MESSAGE_TYPE) return null;
    const v = msgData.payload?.visible;
    return typeof v === 'boolean' ? v : null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
