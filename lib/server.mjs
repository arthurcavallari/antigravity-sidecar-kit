/**
 * @fileoverview Static UI asset and Antigravity stylesheet route factories for SidecarApp.
 */

import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchHostStylesheet } from './theme.mjs';
import { AGY_CLIENT_JS, AGY_SHELL_CSS } from './shell.mjs';
import {
  ALL_AGY_UI_MODULES,
  buildAgyUiCss,
  buildAgyUiJs,
  readModuleCss,
  readModuleJs,
} from './ui.mjs';
import {
  getCurrentRequestContext,
  isLoopbackOrigin,
  registerStateSyncRoutes,
  runAgentApiAsync,
  runWithRequestContext,
  verifySidecarToken,
} from './state-sync.mjs';
export { getCurrentRequestContext };

export function enforceSidecarToken(rawCtx = {}, expectedToken = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '') {
  const ctx = (rawCtx && (rawCtx.req || rawCtx.headers || rawCtx.query || rawCtx.url)) ? rawCtx : (getCurrentRequestContext() || rawCtx || {});
  const headers = ctx?.req?.headers || ctx?.headers;
  const origin = headers?.origin;
  if (!isLoopbackOrigin(origin)) return false;
  if (!expectedToken) return true;
  const rawHeaderTok = headers?.['x-sidecar-token'] ?? headers?.['X-Sidecar-Token'];
  const headerTok = Array.isArray(rawHeaderTok) ? rawHeaderTok[0] : rawHeaderTok;
  const reqUrl = ctx?.req?.url || (typeof ctx?.url === 'string' ? ctx.url : '');
  let urlTok = '';
  if (reqUrl) {
    try {
      urlTok = new URL(reqUrl, 'http://127.0.0.1').searchParams.get('token') || '';
    } catch {}
  }
  const provided =
    headerTok ||
    ctx?.query?.token ||
    ctx?.query?.get?.('token') ||
    urlTok ||
    '';
  return verifySidecarToken(String(provided), expectedToken);
}

export class FallbackResponse {
  constructor(body, { contentType = 'text/plain', status = 200, headers } = {}) {
    this.body = body;
    this.contentType = contentType;
    this.status = status;
    this.headers = headers;
  }
}

let SdkResponse = FallbackResponse;
try {
  const sdk = await import('sidecar_sdk');
  if (sdk?.Response) SdkResponse = sdk.Response;
} catch (err) {
  if (process.env.ANTIGRAVITY_SIDECAR_WEB_PORT) {
    console.warn(
      `[antigravity-sidecar-kit] Could not import sidecar_sdk (${err?.message || err}); ` +
        'pass { ResponseClass: Response } to createAssetHandler/createAgyCssHandler.'
    );
  }
}

const DEFAULT_BOOT_TS = Date.now();
const LOCAL_ASSET_ATTR = /(\s(?:src|href))=(["'])(\/(?!\/)[^"'?#]*)(\?[^"'#]*)?(#[^"']*)?\2/g;

function createSingleAssetHandler(uiDir, relPath, contentType = 'application/octet-stream', options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  const bootTs = options.bootTs ?? DEFAULT_BOOT_TS;
  const forbidden = () =>
    new ResponseClass('Forbidden', { status: 403, contentType: 'text/plain; charset=utf-8' });
  return (reqData = {}) => {
    const cleanRel = String(relPath ?? '');
    if (!cleanRel || cleanRel.includes('\0')) return forbidden();
    let canonicalRoot;
    try {
      canonicalRoot = realpathSync(resolve(uiDir));
    } catch {
      return new ResponseClass('Not Found', { status: 404, contentType: 'text/plain; charset=utf-8' });
    }
    const candidate = resolve(canonicalRoot, cleanRel);
    if (candidate !== canonicalRoot && !candidate.startsWith(canonicalRoot + sep)) {
      return forbidden();
    }
    let st;
    try {
      st = lstatSync(candidate);
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return new ResponseClass('Not Found', { status: 404, contentType: 'text/plain; charset=utf-8' });
      }
      return forbidden();
    }
    if (st.isSymbolicLink() || st.nlink !== 1 || !st.isFile()) {
      return forbidden();
    }
    let target;
    try {
      target = realpathSync(candidate);
      const targetStat = lstatSync(target);
      if (
        (target !== canonicalRoot && !target.startsWith(canonicalRoot + sep)) ||
        targetStat.isSymbolicLink() ||
        targetStat.nlink !== 1 ||
        !targetStat.isFile()
      ) {
        return forbidden();
      }
    } catch {
      return forbidden();
    }
    const uiToken = options.uiToken ?? process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ?? '';
    const convId =
      options.conversationId ?? reqData?.conversationId ?? reqData?.query?.conversationId ?? '';
    const raw = readFileSync(target, 'utf-8');
    const convQuery = convId ? `&conversationId=${encodeURIComponent(convId)}` : '';
    const tokenParams = `token=${encodeURIComponent(uiToken)}&v=${bootTs}${convQuery}`;
    const body =
      cleanRel.endsWith('.html') && uiToken
        ? raw.replace(LOCAL_ASSET_ATTR, (_, attr, quote, path, existingQuery = '', fragment = '') => {
            const sepChar = existingQuery ? `${existingQuery}&` : '?';
            return `${attr}=${quote}${path}${sepChar}${tokenParams}${fragment}${quote}`;
          })
        : raw;
    return new ResponseClass(body, { contentType, status: 200 });
  };
}

export function createAssetHandler(uiDir, relPathOrMap, contentType, options = {}) {
  if (relPathOrMap && typeof relPathOrMap === 'object' && !Array.isArray(relPathOrMap)) {
    const mapOptions = contentType && typeof contentType === 'object' ? contentType : options;
    const handlers = {};
    for (const [routePath, entry] of Object.entries(relPathOrMap)) {
      const [relPath, mime = 'application/octet-stream', itemOpts = {}] = Array.isArray(entry)
        ? entry
        : [entry?.relPath || entry?.file || '', entry?.contentType || 'application/octet-stream', entry || {}];
      handlers[routePath] = createSingleAssetHandler(uiDir, relPath, mime, {
        ...mapOptions,
        ...itemOpts,
      });
    }
    return handlers;
  }
  return createSingleAssetHandler(uiDir, relPathOrMap, contentType, options);
}

export function createAgyCssHandler(options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  return async () => {
    const css = await fetchHostStylesheet(options);
    return new ResponseClass(css, { contentType: 'text/css; charset=utf-8' });
  };
}

export function createShellCssHandler(options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  return () => new ResponseClass(AGY_SHELL_CSS, { contentType: 'text/css; charset=utf-8' });
}

export function createShellClientHandler(options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  return () => new ResponseClass(AGY_CLIENT_JS, { contentType: 'text/javascript; charset=utf-8' });
}

export function createUiCssHandler(options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  const defaultModules = options.modules || options.uiModules || 'all';
  return (reqData = {}) => {
    const reqModules = reqData?.modules || reqData?.query?.modules || defaultModules;
    return new ResponseClass(buildAgyUiCss(reqModules), {
      contentType: 'text/css; charset=utf-8',
    });
  };
}

export function createUiJsHandler(options = {}) {
  const ResponseClass = options.ResponseClass || SdkResponse;
  const defaultModules = options.modules || options.uiModules || 'all';
  return (reqData = {}) => {
    const reqModules = reqData?.modules || reqData?.query?.modules || defaultModules;
    return new ResponseClass(buildAgyUiJs(reqModules), {
      contentType: 'text/javascript; charset=utf-8',
    });
  };
}

export function registerUiRoutes(app, options = {}) {
  if (!app || typeof app.page !== 'function') return;
  const ResponseClass = options.ResponseClass || SdkResponse;
  app.page('/ui.css', createUiCssHandler(options));
  app.page('/ui.js', createUiJsHandler(options));
  for (const mod of ALL_AGY_UI_MODULES) {
    app.page(
      `/ui/${mod}.css`,
      () => new ResponseClass(readModuleCss(mod), { contentType: 'text/css; charset=utf-8' })
    );
    app.page(
      `/ui/${mod}.js`,
      () => new ResponseClass(readModuleJs(mod), { contentType: 'text/javascript; charset=utf-8' })
    );
  }
}

export function setupSidecarServer(
  app,
  {
    uiDir = join(process.cwd(), 'ui'),
    assets,
    registerUi = true,
    enableUiRoutes,
    uiModules,
    corsOrigins,
    host,
    bodyLimitBytes,
    enableStateSync,
    stateSyncOptions,
    ...options
  } = {}
) {
  if (!app || typeof app.page !== 'function') return { app, sync: null };
  if (corsOrigins !== undefined) app.corsOrigins = corsOrigins;
  if (host !== undefined) app.host = host;
  if (bodyLimitBytes !== undefined) app.bodyLimitBytes = bodyLimitBytes;

  const uiOpts = uiModules !== undefined ? { ...options, modules: uiModules } : options;
  const agyCssHandler = createAgyCssHandler(options);
  app.page('/agy.css', agyCssHandler);
  app.page('/compiled_tailwind.css', agyCssHandler);
  app.page('/shell.css', createShellCssHandler(options));
  app.page('/shell.js', createShellClientHandler(options));
  if (enableUiRoutes ?? registerUi) {
    registerUiRoutes(app, uiOpts);
  }
  const effectiveAssets =
    assets !== undefined
      ? assets
      : {
          '/': ['index.html', 'text/html; charset=utf-8'],
          '/ui.html': ['index.html', 'text/html; charset=utf-8'],
        };
  if (uiDir && effectiveAssets && typeof effectiveAssets === 'object') {
    const assetOpts =
      options.uiToken !== undefined || !app?.uiToken ? options : { ...options, uiToken: app.uiToken };
    const assetHandlers = createAssetHandler(uiDir, effectiveAssets, assetOpts);
    for (const [routePath, handler] of Object.entries(assetHandlers)) {
      app.page(routePath, handler);
    }
  }
  let sync = null;
  const shouldEnableSync = enableStateSync !== undefined ? Boolean(enableStateSync) : Boolean(stateSyncOptions);
  if (shouldEnableSync && typeof app.api === 'function') {
    sync = registerStateSyncRoutes(app, stateSyncOptions || {});
  }
  return { app, sync };
}

const DEFAULT_BODY_LIMIT_BYTES = 10 * 1024 * 1024;
export const FALLBACK_PRELOAD_JS = `(function(){
  const boot = typeof window.__ANTIGRAVITY_SIDECAR_CONFIG__ === 'object' && window.__ANTIGRAVITY_SIDECAR_CONFIG__ !== null ? window.__ANTIGRAVITY_SIDECAR_CONFIG__ : null;
  const rawQs = typeof window.__ANTIGRAVITY_SIDECAR_SEARCH__ === 'string' && window.__ANTIGRAVITY_SIDECAR_SEARCH__ ? window.__ANTIGRAVITY_SIDECAR_SEARCH__ : ((typeof location === 'object' && location && location.search) || '');
  const p = new URLSearchParams(rawQs && !rawQs.startsWith('?') ? '?' + rawQs : rawQs);
  const t = (boot && typeof boot.token === 'string' ? boot.token : null) ?? p.get('token');
  const c = (boot && typeof boot.conversationId === 'string' ? boot.conversationId : null) ?? p.get('conversationId');
  const remoteHost = Boolean(boot && boot.remoteHost === true);
  let wsUris = [];
  let hasWs = false;
  let resolveInitWs;
  let syncedHostKeybindings = null;
  const wsListeners = new Set();
  const commentRemovedListeners = new Set();
  const pendingHostRoutes = new Map();
  let hostRouteSeq = 0;
  const initWsPromise = new Promise((r) => { resolveInitWs = r; });
  const pm = (msg) => { if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*'); };
  const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const MAX_EXTERNAL_URL_LEN = 8192;
  const MAX_HOST_ROUTE_LEN = 8192;
  const HOST_ROUTE_TIMEOUT_MS = 400;
  const MAX_CONNECT_PLUGINS = 4;
  function normalizeHostRoutePath(raw) {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_HOST_ROUTE_LEN) return '';
    if (raw !== raw.trim() || !raw.startsWith('/') || raw.startsWith('//')) return '';
    if (/[#\\\\\\x00-\\x1f\\x7f]/.test(raw)) return '';
    return raw;
  }
  function normalizeExternalUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > MAX_EXTERNAL_URL_LEN) return '';
    let parsed;
    try { parsed = new URL(trimmed); } catch { return ''; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (parsed.href.length > MAX_EXTERNAL_URL_LEN) return '';
    return parsed.href;
  }
  function normalizePluginIds(input) {
    const list = typeof input === 'string' ? [input] : Array.isArray(input) ? input : [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const clean = item.trim();
      if (!PLUGIN_ID_RE.test(clean) || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= MAX_CONNECT_PLUGINS) break;
    }
    return out;
  }
  if (typeof document !== 'undefined' && typeof location === 'object' && location) {
    const locProto = String(location.protocol || '').toLowerCase();
    const locOrigin = String(location.origin || '');
    const locHref = String(location.href || '');
    const pluginHostMatch = locProto === 'plugin:' ? locHref.match(/^plugin:\\/\\/([^/?#]+)/i) : null;
    const pluginHost = locProto === 'plugin:' ? String(location.host || (pluginHostMatch ? pluginHostMatch[1] : '')).toLowerCase() : '';
    const canRetryStylesheets =
      locProto === 'plugin:'
        ? Boolean(pluginHost)
        : (locProto === 'http:' || locProto === 'https:') && Boolean(locOrigin && locOrigin !== 'null');
    if (canRetryStylesheets) {
      const RETRY_DELAYS = [500, 1500, 3000];
      const MAX_RETRIES = RETRY_DELAYS.length;
      const isLocalHost = locProto === 'plugin:' || /^(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|::1)$/i.test(String(location.hostname || ''));
      const activeTimers = new WeakMap();
      const pendingOffline = new Set();
      const retryAttempts = new WeakMap();
      const isStylesheetLink = (el) => {
        if (!el || typeof el !== 'object' || el.disabled) return false;
        const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
        if (tag !== 'LINK') return false;
        const rel = typeof el.rel === 'string' ? el.rel : (typeof el.getAttribute === 'function' ? el.getAttribute('rel') || '' : '');
        return rel.toLowerCase().split(/\\s+/).includes('stylesheet');
      };
      const resolveSameOriginUrl = (link, attempt) => {
        const attrHref = typeof link.getAttribute === 'function' ? link.getAttribute('href') : null;
        if (typeof attrHref !== 'string') return null;
        const rawHref = attrHref.trim();
        if (!rawHref) return null;
        const baseHref = (typeof document.baseURI === 'string' && document.baseURI) ? document.baseURI : (locHref || (locProto === 'plugin:' ? 'plugin://' + pluginHost + '/' : locOrigin + '/'));
        if (locProto === 'plugin:') {
          if (rawHref.startsWith('//')) return null;
          if (/^[a-z][a-z0-9+.-]*:/i.test(rawHref) && !/^plugin:\\/\\//i.test(rawHref)) return null;
          const synthBase = baseHref.replace(/^plugin:\\/\\//i, 'http://');
          const synthHref = /^plugin:\\/\\//i.test(rawHref) ? rawHref.replace(/^plugin:\\/\\//i, 'http://') : rawHref;
          let parsed;
          try { parsed = new URL(synthHref, synthBase); } catch { return null; }
          if (parsed.protocol !== 'http:' || parsed.host.toLowerCase() !== pluginHost) return null;
          const prevRetry = parsed.searchParams.get('_sidecar_retry');
          if (attempt !== undefined) parsed.searchParams.set('_sidecar_retry', String(attempt));
          return { href: parsed.href.replace(/^http:\\/\\//i, 'plugin://'), prevRetry };
        }
        let parsed;
        try { parsed = new URL(rawHref, baseHref); } catch { return null; }
        if (parsed.origin !== locOrigin) return null;
        const prevRetry = parsed.searchParams.get('_sidecar_retry');
        if (attempt !== undefined) parsed.searchParams.set('_sidecar_retry', String(attempt));
        return { href: parsed.href, prevRetry };
      };
      const clearLinkTimer = (link) => {
        const tid = activeTimers.get(link);
        if (tid !== undefined) {
          clearTimeout(tid);
          activeTimers.delete(link);
        }
        pendingOffline.delete(link);
      };
      const replaceStylesheet = (link, attempt) => {
        if (!link || !link.isConnected || link.disabled || link.sheet) return;
        const resolved = resolveSameOriginUrl(link, attempt);
        if (!resolved) return;
        const clone = typeof link.cloneNode === 'function' ? link.cloneNode(false) : (typeof document.createElement === 'function' ? document.createElement('link') : null);
        if (!clone) return;
        if (!clone.rel) clone.rel = link.rel || 'stylesheet';
        const nonce = link.nonce || (typeof link.getAttribute === 'function' ? link.getAttribute('nonce') : '');
        if (nonce) {
          clone.nonce = nonce;
          if (typeof clone.setAttribute === 'function') clone.setAttribute('nonce', nonce);
        }
        if (typeof clone.setAttribute === 'function') clone.setAttribute('href', resolved.href);
        clone.href = resolved.href;
        retryAttempts.set(clone, attempt);
        if (typeof link.replaceWith === 'function') link.replaceWith(clone);
        else if (link.parentNode && typeof link.parentNode.replaceChild === 'function') link.parentNode.replaceChild(clone, link);
      };
      const scheduleStylesheetRetry = (link) => {
        if (!isStylesheetLink(link) || !link.isConnected || link.sheet || activeTimers.has(link)) return;
        const resolved = resolveSameOriginUrl(link);
        if (!resolved) return;
        const fromParam = Number.parseInt(resolved.prevRetry || '0', 10);
        const curAttempt = Math.max(retryAttempts.get(link) || 0, Number.isFinite(fromParam) && fromParam > 0 ? fromParam : 0);
        if (curAttempt >= MAX_RETRIES) return;
        const nextAttempt = curAttempt + 1;
        if (!isLocalHost && typeof navigator === 'object' && navigator && navigator.onLine === false) {
          for (const existing of [...pendingOffline]) {
            if (!existing || !existing.isConnected) pendingOffline.delete(existing);
          }
          pendingOffline.add(link);
          return;
        }
        const delay = RETRY_DELAYS[nextAttempt - 1] ?? 3000;
        const tid = setTimeout(() => {
          activeTimers.delete(link);
          replaceStylesheet(link, nextAttempt);
        }, delay);
        activeTimers.set(link, tid);
      };
      const sweepFailedStylesheets = () => {
        if (typeof document.querySelectorAll !== 'function') return;
        for (const link of document.querySelectorAll('link[href]')) {
          if (isStylesheetLink(link) && !link.sheet) scheduleStylesheetRetry(link);
        }
      };
      if (typeof document.addEventListener === 'function') {
        document.addEventListener('error', (ev) => {
          if (ev && ev.target) scheduleStylesheetRetry(ev.target);
        }, true);
        document.addEventListener('load', (ev) => {
          if (ev && ev.target && isStylesheetLink(ev.target)) clearLinkTimer(ev.target);
        }, true);
      }
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('load', sweepFailedStylesheets);
        window.addEventListener('online', () => {
          for (const link of [...pendingOffline]) {
            pendingOffline.delete(link);
            if (link && link.isConnected) scheduleStylesheetRetry(link);
          }
        });
      }
      if (document.readyState === 'complete') sweepFailedStylesheets();
    }
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('message', (ev) => {
      if (!window.parent || window.parent === window || !ev || ev.source !== window.parent) return;
      const d = ev && ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'theme-change' && d.payload && d.payload.cssVariables && document.documentElement) {
        for (const [k, v] of Object.entries(d.payload.cssVariables)) {
          if (typeof k === 'string' && k.startsWith('--') && typeof v === 'string') {
            document.documentElement.style.setProperty(k, v);
          }
        }
      } else if (d.type === 'workspace-change') {
        const pl = d.payload || {};
        const next = Array.isArray(pl.workspaceUris) ? [...pl.workspaceUris] : Array.isArray(pl.uris) ? [...pl.uris] : [];
        const changed = !hasWs || next.length !== wsUris.length || next.some((u, i) => u !== wsUris[i]);
        wsUris = next;
        hasWs = true;
        resolveInitWs();
        if (changed) {
          for (const fn of wsListeners) {
            try { fn([...wsUris]); } catch {}
          }
        }
      } else if (d.type === 'artifact-comment-removed') {
        const id = d.payload && d.payload.id;
        if (typeof id !== 'string') return;
        for (const fn of [...commentRemovedListeners]) {
          try { fn(id); } catch {}
        }
      } else if (d.type === 'host-keybindings-change') {
        const pl = d.payload;
        if (pl && Array.isArray(pl.keybindings)) syncedHostKeybindings = pl.keybindings;
      } else if (d.type === 'open-host-route-result') {
        const pl = d.payload;
        const reqId = pl && typeof pl.requestId === 'string' ? pl.requestId : '';
        const done = reqId ? pendingHostRoutes.get(reqId) : null;
        if (done) done(pl.handled === true);
      }
    });
    if (window.parent && window.parent !== window) {
      const tracked = new Set();
      const matchesHostKb = (e, kb) => {
        if (!kb || typeof kb !== 'object') return false;
        if (typeof kb.key === 'string' && kb.key) {
          const ek = e.key === ' ' ? 'space' : e.key.toLowerCase();
          if (ek !== kb.key) return false;
        } else if (typeof kb.code === 'string' && kb.code) {
          if (e.code !== kb.code) return false;
        } else {
          return false;
        }
        if (kb.looseMatch) {
          return (
            (!kb.ctrl || Boolean(e.ctrlKey)) &&
            (!kb.shift || Boolean(e.shiftKey)) &&
            (!kb.alt || Boolean(e.altKey)) &&
            (!kb.meta || Boolean(e.metaKey))
          );
        }
        return (
          Boolean(e.ctrlKey) === Boolean(kb.ctrl) &&
          Boolean(e.shiftKey) === Boolean(kb.shift) &&
          Boolean(e.altKey) === Boolean(kb.alt) &&
          Boolean(e.metaKey) === Boolean(kb.meta)
        );
      };
      const matchesAnyHostKb = (e) =>
        Array.isArray(syncedHostKeybindings) && syncedHostKeybindings.some((kb) => matchesHostKb(e, kb));
      const postKey = (e) => pm({
        type: 'sidecar-key-event',
        payload: {
          eventType: e.type,
          key: e.key,
          code: e.code || '',
          ctrlKey: Boolean(e.ctrlKey),
          metaKey: Boolean(e.metaKey),
          altKey: Boolean(e.altKey),
          shiftKey: Boolean(e.shiftKey),
          repeat: Boolean(e.repeat),
        },
      });
      const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
      const EDIT_NAV_KEYS = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end']);
      const isCeTarget = (tgt) => {
        if (!tgt || typeof tgt !== 'object') return false;
        if (tgt.isContentEditable) return true;
        if (typeof tgt.closest !== 'function') return false;
        const ce = tgt.closest('[contenteditable]');
        return Boolean(ce && ce.getAttribute('contenteditable') !== 'false');
      };
      const isEditTarget = (tgt) => {
        if (!tgt || typeof tgt !== 'object') return false;
        const tag = typeof tgt.tagName === 'string' ? tgt.tagName.toUpperCase() : '';
        if (tag === 'TEXTAREA' || tag === 'SELECT') return !tgt.disabled && !tgt.readOnly;
        if (tag === 'INPUT') {
          const it = typeof tgt.type === 'string' ? tgt.type.toLowerCase() : 'text';
          return !NON_TEXT_INPUTS.has(it) && !tgt.disabled && !tgt.readOnly;
        }
        if (isCeTarget(tgt)) return true;
        if (typeof tgt.closest === 'function') {
          const tb = tgt.closest('[role="textbox"]');
          if (tb && tb.getAttribute('aria-disabled') !== 'true') return true;
        }
        return false;
      };
      window.addEventListener('keydown', (e) => {
        if (!e || e.defaultPrevented || e.isComposing || e.keyCode === 229 || typeof e.key !== 'string') return;
        if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
        if (e.key === 'Control' || e.key === 'Meta' || e.key === 'Alt' || e.key === 'Shift' || e.key === 'AltGraph') return;
        if (typeof e.getModifierState === 'function' && e.getModifierState('AltGraph')) return;
        const kl = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && ((!e.shiftKey && (kl === 'c' || kl === 'x')) || kl === 'v')) return;
        const tgt = (typeof e.composedPath === 'function' && e.composedPath()[0]) || e.target;
        if (isEditTarget(tgt)) {
          if (!e.ctrlKey && !e.metaKey && (!e.altKey || e.key.length <= 1)) return;
          if (EDIT_NAV_KEYS.has(kl) || (!e.shiftKey && (kl === 'backspace' || kl === 'delete'))) return;
          if ((e.ctrlKey || e.metaKey) && !e.altKey && ((!e.shiftKey && (kl === 'a' || kl === 'y')) || kl === 'z' || kl === 'enter')) return;
        }
        if (isCeTarget(tgt) && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (kl === 'b' || kl === 'i' || kl === 'u')) return;
        if (matchesAnyHostKb(e)) e.preventDefault();
        const id = e.code || kl;
        if (id) tracked.add(id);
        postKey(e);
      });
      window.addEventListener('keyup', (e) => {
        if (!e || e.isComposing || e.keyCode === 229 || typeof e.key !== 'string') return;
        const id = e.code || e.key.toLowerCase();
        if ((id && tracked.delete(id)) || (tracked.size > 0 && e.key === 'Meta')) {
          if (e.key === 'Meta') tracked.clear();
          postKey(e);
        }
      });
      window.addEventListener('blur', () => {
        tracked.clear();
      });
    }
  }
  function sf(u, o = {}) {
    const h = new Headers(o.headers || {});
    if (!h.has('Content-Type') && o.body !== undefined) h.set('Content-Type', 'application/json');
    if (t) h.set('X-Sidecar-Token', t);
    return fetch(u, { ...o, headers: h });
  }
  const post = (u, b) => sf(u, { method: 'POST', body: JSON.stringify(b) }).then(async (r) => {
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  });
  let projPromise = null;
  async function loadProjectId() {
    if (!c || typeof fetch !== 'function') return '';
    try {
      const r = await sf('/_sidecar/get-conversation-metadata', { method: 'POST', body: JSON.stringify({ conversationId: c }) });
      if (!r.ok) return null;
      const d = await r.json();
      if (d && d.error) return null;
      const ev = d && d.response && (d.response.conversationMetadata || d.response.conversation_metadata);
      const md = ev && ev.metadata;
      return (md && (md.projectId || md.project_id)) || '';
    } catch {
      return null;
    }
  }
  function resolveProjectId() {
    if (projPromise === null) {
      const cur = loadProjectId().then((id) => {
        if (id !== null) return id;
        if (projPromise === cur) projPromise = null;
        return '';
      });
      projPromise = cur;
    }
    return projPromise;
  }
  if (!remoteHost && c && typeof fetch === 'function') resolveProjectId();
  async function getWorkspaceUris() {
    if (!window.parent || window.parent === window) return [];
    if (!hasWs && typeof setTimeout === 'function') {
      await Promise.race([initWsPromise, new Promise((r) => setTimeout(r, 150))]);
    }
    return [...wsUris];
  }
  window.sidecar = {
    conversationId: c,
    fetch: sf,
    getWorkspaceUris,
    onWorkspaceChange(fn) {
      if (typeof fn !== 'function') return () => {};
      wsListeners.add(fn);
      if (hasWs && typeof queueMicrotask === 'function') {
        queueMicrotask(() => { if (wsListeners.has(fn)) { try { fn([...wsUris]); } catch {} } });
      }
      return () => { wsListeners.delete(fn); };
    },
    agent: {
      async sendMessage(m, id) {
        const pid = await resolveProjectId();
        return post('/_sidecar/send-message', { conversationId: id || c, message: m, ...(pid ? { projectId: pid } : {}) });
      },
      async startConversation(m, title) {
        const pid = await resolveProjectId();
        return post('/_sidecar/new-conversation', { message: m, title, ...(pid ? { projectId: pid } : {}) });
      },
      getConversationMetadata: (id) => post('/_sidecar/get-conversation-metadata', { conversationId: id }),
    },
    ui: {
      toggleAuxPane(request) { pm({ type: 'toggle-aux-pane', payload: request }); },
      toggleConversation(conversationId, options) {
        const payload = options && typeof options === 'object' ? { conversationId, ...options } : { conversationId };
        pm({ type: 'toggle-conversation', payload });
      },
      newConversation() { pm({ type: 'new-conversation' }); },
      closeConversation() { pm({ type: 'close-conversation' }); },
      addArtifactComment({ id, uri, comment, selection, pageTitle, sidecarViewLink, fallbackConversationId } = {}) {
        pm({
          type: 'add-artifact-comment',
          payload: {
            ...(id !== undefined ? { id } : {}),
            uri,
            comment,
            selection,
            pageTitle,
            ...(sidecarViewLink !== undefined ? { sidecarViewLink } : {}),
            ...(fallbackConversationId !== undefined ? { fallbackConversationId } : {}),
          },
        });
      },
      replaceArtifactComment({ id, uri, comment, selection, pageTitle, sidecarViewLink } = {}) {
        pm({
          type: 'replace-artifact-comment',
          payload: {
            id,
            uri,
            comment,
            selection,
            pageTitle,
            ...(sidecarViewLink !== undefined ? { sidecarViewLink } : {}),
          },
        });
      },
      removeArtifactComment(id) {
        if (typeof id !== 'string' || !id.trim() || id.length > 128) return;
        pm({ type: 'remove-artifact-comment', payload: { id } });
      },
      onArtifactCommentRemoved(fn) {
        if (typeof fn !== 'function') return () => {};
        commentRemovedListeners.add(fn);
        return () => { commentRemovedListeners.delete(fn); };
      },
      setTabTitle(title) {
        pm({ type: 'set-tab-title', payload: { title: typeof title === 'string' ? title : null } });
      },
      openExternal(url) {
        const safeUrl = normalizeExternalUrl(url);
        if (!safeUrl) return;
        if (window.parent && window.parent !== window) {
          pm({ type: 'open-external', payload: { url: safeUrl } });
        } else if (typeof window.open === 'function') {
          window.open(safeUrl, '_blank', 'noopener,noreferrer');
        }
      },
      connectPlugin(pluginIds) {
        const clean = normalizePluginIds(pluginIds);
        if (clean.length === 0) return;
        pm({ type: 'connect-plugin', payload: { pluginIds: clean } });
      },
      openHostRoute(path) {
        const safePath = normalizeHostRoutePath(path);
        if (!safePath || !window.parent || window.parent === window) return Promise.resolve(false);
        const requestId = 'ohr-' + (++hostRouteSeq) + '-' + Math.random().toString(36).slice(2, 10);
        return new Promise((resolve) => {
          let settled = false;
          let timer = null;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            pendingHostRoutes.delete(requestId);
            if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer);
            resolve(Boolean(ok));
          };
          pendingHostRoutes.set(requestId, finish);
          if (typeof setTimeout === 'function') {
            timer = setTimeout(() => finish(false), HOST_ROUTE_TIMEOUT_MS);
          }
          try {
            window.parent.postMessage({ type: 'open-host-route', payload: { requestId, path: safePath } }, '*');
          } catch {
            finish(false);
          }
        });
      },
    },
    auth: {
      requestCredentialRefresh() {
        pm({ type: 'request-credential-refresh' });
      },
    },
  };
})();\n`;

const preloadCache = new Map();

function isStrictPlatformAbsolutePath(raw, platform = process.platform) {
  if (typeof raw !== 'string' || !raw || raw.trim() !== raw || /[\0,;]/.test(raw)) return false;
  if (platform === 'win32') {
    if (!/^(?:[A-Za-z]:[\\/]|\\\\[^\\/?]+[\\/][^\\/?]+)/.test(raw)) return false;
    const rest = /^[A-Za-z]:[\\/]/.test(raw) ? raw.slice(2) : raw;
    return !rest.includes(':');
  }
  return posix.isAbsolute(raw);
}

export function resolvePreloadJs(env = process.env, { platform = process.platform } = {}) {
  const safeEnv = env || {};
  const cacheKey = `${platform}\0${safeEnv.ANTIGRAVITY_SIDECAR_APP_DATA_DIR || ''}\0${safeEnv.ANTIGRAVITY_APP_DATA_DIR || ''}\0${safeEnv.ANTIGRAVITY_PATH || ''}\0${safeEnv.ANTIGRAVITY_EXECUTABLE_DATA_DIR || ''}\0${safeEnv.USERPROFILE || ''}\0${safeEnv.HOME || ''}`;
  if (preloadCache.has(cacheKey)) return preloadCache.get(cacheKey);
  const candidates = [];
  if (isStrictPlatformAbsolutePath(safeEnv.ANTIGRAVITY_SIDECAR_APP_DATA_DIR, platform)) {
    const sidecarAppData = safeEnv.ANTIGRAVITY_SIDECAR_APP_DATA_DIR;
    candidates.push(
      join(sidecarAppData, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
      join(sidecarAppData, 'sidecar_sdk', 'preload.js')
    );
  }
  try {
    const sdkUrl = import.meta.resolve('sidecar_sdk');
    const sdkDir = dirname(fileURLToPath(sdkUrl));
    candidates.push(join(sdkDir, 'preload.js'), join(sdkDir, '..', 'preload.js'));
  } catch {}
  const legacyAppData = safeEnv.ANTIGRAVITY_APP_DATA_DIR ? String(safeEnv.ANTIGRAVITY_APP_DATA_DIR).trim() : '';
  if (isStrictPlatformAbsolutePath(legacyAppData, platform)) {
    candidates.push(
      join(legacyAppData, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
      join(legacyAppData, 'sidecar_sdk', 'preload.js')
    );
  }
  if (safeEnv.ANTIGRAVITY_PATH) {
    const agyBase = String(safeEnv.ANTIGRAVITY_PATH).trim();
    if (isStrictPlatformAbsolutePath(agyBase, platform)) {
      for (const root of [agyBase, dirname(agyBase)]) {
        candidates.push(
          join(root, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
          join(root, 'sidecar_sdk', 'preload.js'),
          join(root, 'resources', 'app', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
          join(root, 'resources', 'app', 'extensions', 'antigravity', 'sidecar_sdk', 'preload.js')
        );
      }
    }
  }
  if (safeEnv.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    const execData = String(safeEnv.ANTIGRAVITY_EXECUTABLE_DATA_DIR).trim();
    if (isStrictPlatformAbsolutePath(execData, platform)) {
      candidates.push(
        join(execData, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
        join(execData, 'sidecar_sdk', 'preload.js')
      );
    }
  }
  const cachePreload = (key, val) => {
    if (!preloadCache.has(key) && preloadCache.size >= 64) {
      const oldestKey = preloadCache.keys().next().value;
      if (oldestKey !== undefined) preloadCache.delete(oldestKey);
    }
    preloadCache.set(key, val);
    return val;
  };
  const homeRoot =
    [safeEnv.USERPROFILE, safeEnv.HOME].find((v) => isStrictPlatformAbsolutePath(v, platform)) ||
    homedir();
  candidates.push(join(homeRoot, '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'));
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const content = readFileSync(p, 'utf8');
        return cachePreload(cacheKey, content);
      } catch {}
    }
  }
  return cachePreload(cacheKey, FALLBACK_PRELOAD_JS);
}

const badReq = (msg) => Object.assign(new Error(msg), { status: 400, clientMessage: msg });
const attachErrStatus = (res) => {
  if (res && typeof res === 'object' && res.error && res.status === undefined) {
    Object.defineProperty(res, 'status', { value: 502, enumerable: false, configurable: true, writable: true });
  }
  return res;
};

function readBoundedJsonBody(req, res, limitBytes) {
  return new Promise((resolvePromise) => {
    const chunks = [];
    let byteLength = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) {
        if (byteLength + chunk.length > limitBytes + 65536) req.destroy();
        return;
      }
      byteLength += chunk.length;
      if (byteLength > limitBytes) {
        settled = true;
        chunks.length = 0;
        if (!res.headersSent) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' });
          res.end(JSON.stringify({ error: 'Payload Too Large' }), () => req.destroy());
        }
        if (byteLength > limitBytes + 65536) req.destroy();
        resolvePromise({ aborted: true });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolvePromise({ ok: true, body: null });
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          resolvePromise({ ok: false, status: 400, error: 'JSON body must be an object' });
          return;
        }
        resolvePromise({ ok: true, body: parsed });
      } catch {
        resolvePromise({ ok: false, status: 400, error: 'Invalid JSON' });
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      resolvePromise({ ok: false, status: 400, error: err?.message || 'Request stream error' });
    });
  });
}

export class StandaloneSidecarApp {
  #pages = new Map();
  #apis = new Map();
  #server = null;
  #hasExplicitToken = false;
  #configOverrides;
  #preloadJs;

  constructor(options = {}) {
    const rawPort = options.port !== undefined ? Number(options.port) : Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0);
    this.port = Number.isInteger(rawPort) && rawPort >= 0 ? rawPort : 0;
    this.host = options.host || '127.0.0.1';
    this.#hasExplicitToken = options.uiToken !== undefined || options.authToken !== undefined;
    this.uiToken = this.#hasExplicitToken
      ? String(options.uiToken ?? options.authToken ?? '')
      : (process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '');
    this.bodyLimitBytes = options.bodyLimitBytes ?? DEFAULT_BODY_LIMIT_BYTES;
    this.corsOrigins = Array.isArray(options.corsOrigins) ? options.corsOrigins : null;
    this.defaultModel = options.defaultModel || 'flash';
    this.agentApiFn = options.agentApiFn || runAgentApiAsync;
    this.#preloadJs = typeof options.preloadJs === 'string' ? options.preloadJs : null;
    this.#configOverrides = {
      projectId: options.projectId,
      conversationId: options.conversationId,
      workspace: options.workspace,
    };
  }

  get config() {
    return {
      projectId: this.#configOverrides.projectId ?? process.env.ANTIGRAVITY_PROJECT_ID,
      conversationId: this.#configOverrides.conversationId ?? process.env.ANTIGRAVITY_CONVERSATION_ID,
      workspace: this.#configOverrides.workspace ?? process.env.ANTIGRAVITY_WORKSPACE ?? '',
    };
  }

  getHttpServer() {
    return this.#server;
  }

  page(routePath, handler) {
    this.#pages.set(routePath, handler);
    return this;
  }

  api(routePath, handler, method = 'POST') {
    if (!this.#apis.has(routePath)) this.#apis.set(routePath, new Map());
    this.#apis.get(routePath).set(String(method || 'POST').toUpperCase(), handler);
    return this;
  }

  async sendMessage(conversationId, message, { title, projectId } = {}) {
    if (typeof conversationId !== 'string' || !conversationId.trim() || conversationId.trim().startsWith('-')) {
      throw badReq('Invalid or missing conversationId');
    }
    if (typeof message !== 'string' || !message.trim()) {
      throw badReq('Invalid or missing message');
    }
    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : '';
    if (cleanTitle.startsWith('-')) throw badReq('Invalid title');
    const args = ['send-message'];
    if (cleanTitle) args.push('--title', cleanTitle);
    if (message.startsWith('-')) args.push('--');
    args.push(conversationId.trim(), message);
    const resolvedPid = typeof projectId === 'string' && projectId.trim() ? projectId.trim() : this.config.projectId;
    return attachErrStatus(await this.agentApiFn(args, { projectId: resolvedPid }));
  }

  async startConversation(message, { model = this.defaultModel, title, workspace, projectId } = {}) {
    if (typeof message !== 'string' || !message.trim()) {
      throw badReq('Invalid or missing message');
    }
    const mdl = model !== undefined && model !== null ? String(model).trim() : '';
    if (mdl.startsWith('-')) throw badReq('Invalid model');
    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : '';
    if (cleanTitle.startsWith('-')) throw badReq('Invalid title');
    const ws = workspace !== undefined && workspace !== null ? String(workspace).trim() : '';
    if (ws.startsWith('-')) throw badReq('Invalid workspace');
    const args = ['new-conversation'];
    if (mdl) args.push('--model', mdl);
    if (cleanTitle) args.push('--title', cleanTitle);
    if (message.startsWith('-')) args.push('--');
    args.push(message);
    const resolvedPid = typeof projectId === 'string' && projectId.trim() ? projectId.trim() : this.config.projectId;
    return attachErrStatus(
      await this.agentApiFn(args, {
        projectId: resolvedPid,
        ...(ws ? { workspace: ws } : {}),
      })
    );
  }

  async getConversationMetadata(conversationId, { projectId } = {}) {
    if (typeof conversationId !== 'string' || !conversationId.trim() || conversationId.trim().startsWith('-')) {
      throw badReq('Invalid or missing conversationId');
    }
    const resolvedPid = typeof projectId === 'string' && projectId.trim() ? projectId.trim() : this.config.projectId;
    return attachErrStatus(
      await this.agentApiFn(['get-conversation-metadata', conversationId.trim()], {
        projectId: resolvedPid,
      })
    );
  }

  #expectedToken() {
    if (this.#hasExplicitToken || this.uiToken) return this.uiToken;
    return process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '';
  }

  #isOriginAllowed(origin) {
    return isLoopbackOrigin(origin) || (Array.isArray(this.corsOrigins) && this.corsOrigins.includes(origin));
  }

  #writeResponseObject(res, method, value) {
    if (
      value instanceof SdkResponse ||
      value instanceof FallbackResponse ||
      (value && typeof value === 'object' && value.contentType && value.body !== undefined)
    ) {
      const status = value.status || 200;
      const body = typeof value.body === 'string' || Buffer.isBuffer(value.body) ? value.body : Buffer.from(value.body);
      res.writeHead(status, { 'Content-Type': value.contentType, ...value.headers });
      res.end(method === 'HEAD' ? undefined : body);
      return true;
    }
    return false;
  }

  run() {
    if (this.#server) return Promise.resolve(this.#server);
    if (!this.#pages.has('/preload.js')) {
      this.#pages.set(
        '/preload.js',
        () => new FallbackResponse(this.#preloadJs ?? resolvePreloadJs(), { contentType: 'text/javascript; charset=utf-8' })
      );
    }
    if (!this.#apis.get('/_sidecar/send-message')?.has('POST')) {
      this.api('/_sidecar/send-message', (data) =>
        this.sendMessage(data.conversationId, data.message, { title: data.title, projectId: data.projectId })
      );
    }
    if (!this.#apis.get('/_sidecar/new-conversation')?.has('POST')) {
      this.api('/_sidecar/new-conversation', (data) =>
        this.startConversation(data.message, {
          model: data.model,
          title: data.title,
          workspace: data.workspace,
          projectId: data.projectId,
        })
      );
    }
    if (!this.#apis.get('/_sidecar/get-conversation-metadata')?.has('POST')) {
      this.api('/_sidecar/get-conversation-metadata', (data) =>
        this.getConversationMetadata(data.conversationId, { projectId: data.projectId })
      );
    }

    const server = createServer(async (req, res) => {
      const method = String(req.method || 'GET').toUpperCase();
      let parsedUrl;
      try {
        parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      } catch {
        parsedUrl = new URL('/', 'http://127.0.0.1');
      }
      const pathname = parsedUrl.pathname;

      if (!this.#isOriginAllowed(req.headers?.origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: 'Forbidden origin' }));
        return;
      }

      if (req.headers?.origin) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Vary', 'Origin');
      }

      if (method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers':
            'Content-Type, X-Sidecar-Token, X-Sidecar-Conversation, X-Sidecar-Background-Poll',
        });
        res.end();
        return;
      }

      if ((method === 'GET' || method === 'HEAD') && pathname === '/_sidecar/health' && !this.#pages.has(pathname)) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(method === 'HEAD' ? undefined : JSON.stringify({ ok: true, status: 'ok', pid: process.pid }));
        return;
      }

      const isSafeParamKey = (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
      const fullEntries = [];
      const cleanEntries = [];
      for (const [k, v] of parsedUrl.searchParams.entries()) {
        if (!isSafeParamKey(k)) continue;
        fullEntries.push([k, v]);
        if (k.toLowerCase() !== 'token') cleanEntries.push([k, v]);
      }
      const fullQuery = Object.fromEntries(fullEntries);
      const cleanQuery = Object.fromEntries(cleanEntries);
      const ctx = { req, res, headers: req.headers, url: req.url, query: fullQuery };

      if ((method === 'GET' || method === 'HEAD') && this.#pages.has(pathname)) {
        try {
          const handler = this.#pages.get(pathname);
          const content = await runWithRequestContext(ctx, () => handler(cleanQuery, ctx));
          if (res.headersSent || res.writableEnded) return;
          if (this.#writeResponseObject(res, method, content)) return;
          const isJs = pathname.endsWith('.js');
          res.writeHead(200, { 'Content-Type': isJs ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8' });
          res.end(method === 'HEAD' ? undefined : content);
        } catch {
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: 'Internal Server Error' }));
          }
        }
        return;
      }

      if (this.#apis.has(pathname)) {
        const expected = this.#expectedToken();
        if (expected) {
          const rawHeader = req.headers?.['x-sidecar-token'] ?? req.headers?.['X-Sidecar-Token'];
          const headerTok = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
          const provided = String(headerTok || fullQuery.token || parsedUrl.searchParams.get('token') || '');
          if (!verifySidecarToken(provided, expected)) {
            res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: 'Unauthorized' }));
            return;
          }
        }

        const methodMap = this.#apis.get(pathname);
        const handler = methodMap.get(method) || (method === 'HEAD' ? methodMap.get('GET') : null);
        if (!handler) {
          res.writeHead(405, {
            'Content-Type': 'application/json; charset=utf-8',
            Allow: [...methodMap.keys()].join(', '),
          });
          res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }

        const limit = Number(this.bodyLimitBytes) > 0 ? Number(this.bodyLimitBytes) : DEFAULT_BODY_LIMIT_BYTES;
        const bodyRes = await readBoundedJsonBody(req, res, limit);
        if (bodyRes.aborted) return;
        if (!bodyRes.ok) {
          if (!res.headersSent) {
            res.writeHead(bodyRes.status || 400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: bodyRes.error }));
          }
          return;
        }

        const bodyEntries = bodyRes.body
          ? Object.entries(bodyRes.body).filter(([k]) => isSafeParamKey(k))
          : [];
        const data = Object.fromEntries([...cleanEntries, ...bodyEntries]);

        try {
          const result = await runWithRequestContext(ctx, () => handler(data, ctx));
          if (res.headersSent || res.writableEnded) return;
          if (this.#writeResponseObject(res, method, result)) return;
          const status =
            result && typeof result === 'object' && Number.isInteger(result.status) && result.status >= 100 && result.status < 600
              ? result.status
              : 200;
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(method === 'HEAD' ? undefined : JSON.stringify(result ?? null));
        } catch (err) {
          if (!res.headersSent) {
            const errStatus = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
            const safeError =
              errStatus < 500 && typeof err?.clientMessage === 'string'
                ? err.clientMessage
                : errStatus === 400
                  ? 'Bad Request'
                  : 'Internal Server Error';
            res.writeHead(errStatus, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(method === 'HEAD' ? undefined : JSON.stringify({ error: safeError }));
          }
        }
        return;
      }

      if (this.#pages.has(pathname)) {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD' });
        res.end(JSON.stringify({ error: 'Method Not Allowed' }));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(method === 'HEAD' ? undefined : 'Not found');
    });

    const bindHost = this.host || '127.0.0.1';
    return new Promise((resolvePromise, rejectPromise) => {
      server.once('error', rejectPromise);
      this.#server = server.listen(this.port, bindHost, () => {
        server.removeListener('error', rejectPromise);
        const boundPort = server.address?.()?.port;
        if (boundPort) this.port = boundPort;
        resolvePromise(server);
      });
    });
  }

  close() {
    if (!this.#server) return Promise.resolve();
    const srv = this.#server;
    this.#server = null;
    return new Promise((resolvePromise) => {
      srv.close(() => resolvePromise());
      srv.closeAllConnections?.();
    });
  }
}

export function createSidecarApp(options = {}) {
  return new StandaloneSidecarApp(options);
}

/**
 * Bounds active SSE responses below Chromium's 6-connection HTTP/1.1 pool per `plugin://` authority
 * (mitigating Electron `redirects.js` stream-cancel socket leaks) with clientId replacement, FIFO
 * eviction, and periodic `: ping` keepalive comments.
 */
export function createSseStreamGuard({ maxClients = 4, heartbeatMs = 15_000 } = {}) {
  const cap = Math.max(1, Math.floor(Number(maxClients) || 4));
  const pingMs = Math.max(0, Math.floor(Number(heartbeatMs) ?? 15_000));
  const active = new Map();
  let timer = null;

  const stopTimerIfIdle = () => {
    if (active.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const evict = (key, sendLeaseExpired = false) => {
    const rec = active.get(key);
    if (!rec) return false;
    active.delete(key);
    stopTimerIfIdle();
    try {
      rec.onEvict?.();
    } catch {}
    try {
      if (sendLeaseExpired && !rec.res.writableEnded && !rec.res.destroyed) {
        rec.res.write('event: sse_lease_expired\ndata: {"retryMs":15000}\n\n');
      }
      rec.res.end();
    } catch {}
    return true;
  };

  const ensureHeartbeat = () => {
    if (pingMs <= 0 || timer !== null || active.size === 0) return;
    timer = setInterval(() => {
      for (const [key, rec] of active) {
        if (rec.res.writableEnded || rec.res.destroyed) {
          evict(key, false);
          continue;
        }
        try {
          rec.res.write(': ping\n\n');
        } catch {
          evict(key, false);
        }
      }
    }, pingMs);
    timer.unref?.();
  };

  function register(res, { clientId = '', onClose } = {}) {
    const cleanId =
      typeof clientId === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(clientId.trim())
        ? clientId.trim()
        : '';
    if (cleanId && active.has(cleanId)) {
      evict(cleanId, false);
    }
    while (active.size >= cap) {
      const oldest = active.keys().next().value;
      if (oldest === undefined) break;
      evict(oldest, true);
    }
    const key = cleanId || Symbol('sse');
    active.set(key, { res, clientId: cleanId, onEvict: onClose });
    ensureHeartbeat();
    const cleanup = () => {
      if (active.get(key)?.res === res) {
        active.delete(key);
        stopTimerIfIdle();
        try {
          onClose?.();
        } catch {}
      }
    };
    res.once?.('close', cleanup);
    res.once?.('error', cleanup);
    return () => evict(key, false);
  }

  return {
    register,
    closeClient: (clientId) =>
      typeof clientId === 'string' && clientId.trim() ? evict(clientId.trim(), false) : false,
    closeAll: () => {
      for (const key of [...active.keys()]) evict(key, false);
    },
    size: () => active.size,
  };
}
