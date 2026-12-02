export default {
  id: 'components-toast',
  route: '/components/toast/',
  section: 'UI Components',
  title: 'Toast Notifications',
  description:
    'Shows one toast at a time with `showToast()`, styled after Antigravity 2.29: title, optional description, error variant, an auto-dismiss timer that pauses on hover or focus, and a separate live region for screen readers.',
  uiModules: ['overlays'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['showToast'],
  },
  demos: [
    {
      id: 'toast-live-and-specimen',
      heading: 'Static Specimens & Live Viewport Toast',
      description:
        'Click "Show Live Toast" or "Show Error Toast" to mount a real toast at bottom-right. Hovering or focusing the toast pauses its 5-second auto-dismiss timer. The static specimens above the buttons show the markup `showToast()` generates; do not hand-author it, because `.agy-toast` is `position: fixed` and hand-written markup has no dismiss or live-region wiring.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'AgyUI.showToast',
          lang: 'js',
          code: `const { showToast } = window.AgyUI;

// Standard 5s notification
showToast('Configuration saved', {
  description: 'Preserved sidecars.my-sidecar.projectId in config.json.',
});

// Persistent error notification (durationMs: 0 disables auto-dismiss)
showToast('Language Server unreachable', {
  description: 'Verify Antigravity is running and try again.',
  error: true,
  durationMs: 0,
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'toast-api',
      heading: '`showToast` Options & Behavior',
      columns: ['Option / Parameter', 'Type', 'Default', 'Description'],
      rows: [
        ['showToast(message, opts?)', 'Function → HTMLElement', '—', 'Removes the previous `showToast` toast immediately (no exit transition), appends the new one to `opts.container`, announces "title. description" via `#agy-toast-live-status` or `#agy-toast-live-alert` on `document.body` after 50ms, and returns the toast element. There is no dismiss method; to close with the exit transition, call `toast.querySelector(".agy-toast-close").click()`.'],
        ['message', 'string', '—', 'Toast title (`.agy-toast-title`); coerced with `String(message ?? "")`.'],
        ['opts.description', 'string', '""', 'Optional multiline secondary body rendered in `.agy-toast-description`.'],
        ['opts.error', 'boolean', 'false', 'Adds `.error` (red-tinted border) and announces through the assertive `role="alert"` region.'],
        ['opts.variant', '"error"', 'undefined', 'Same as `error: true`; no other values are recognized.'],
        ['opts.durationMs', 'number', '5000', 'Auto-dismiss delay in ms. `0` or a negative value keeps the toast until closed. The timer pauses on `pointerenter`/`focusin` and resumes with the remaining time on `pointerleave`/`focusout`.'],
        ['opts.container', 'HTMLElement', 'document.body', 'DOM parent for the toast. Position is still `fixed` to the viewport; live regions stay on `document.body`.'],
      ],
    },
  ],
  a11y: [
    'Announces text from a dedicated visually-hidden `#agy-toast-live-status` (`polite`) or `#agy-toast-live-alert` (`assertive`) region rather than the toast container itself so screen readers do not read out the "Dismiss notification" button label mid-sentence.',
    'Respects `@media (prefers-reduced-motion: reduce)` by transitioning `opacity` only without vertical `translateY` motion, and dismisses on `Escape` when focused.',
  ],
};
