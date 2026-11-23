export default {
  id: 'components-toast',
  route: '/components/toast/',
  section: 'Components',
  title: 'Toast Notifications',
  description:
    'Antigravity 2.29+ glass toast (`showToast`) with title, secondary description, error variant, `@starting-style` slide-up, hover/focus timer pause, and dedicated screen-reader live region.',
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
        'Click "Show Live Toast" or "Show Error Toast" to mount a real toast at bottom-right. Hovering or focusing the toast pauses its 5-second auto-dismiss timer.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-toast">
  <div class="agy-toast-text">
    <div class="agy-toast-title">Configuration saved</div>
    <div class="agy-toast-description">Preserved projectId in config.json.</div>
  </div>
  <button type="button" class="agy-toast-close" aria-label="Dismiss notification">×</button>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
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
        ['showToast(message, opts?)', 'Function', '—', 'Replaces any active `.agy-toast`, announces message in `#agy-toast-live-status` / `#agy-toast-live-alert`, and returns the toast element.'],
        ['opts.description', 'string', '""', 'Optional multiline secondary body rendered in `.agy-toast-description`.'],
        ['opts.error / opts.variant', 'boolean | "error"', 'false', 'Applies `.agy-toast.error` red border tint and switches announcement to `role="alert"` (`aria-live="assertive"`).'],
        ['opts.durationMs', 'number', '5000', 'Auto-dismiss timeout in milliseconds (`0` keeps the toast open until dismissed); pauses automatically on `pointerenter` or `focusin`.'],
        ['opts.container', 'HTMLElement', 'document.body', 'Custom mount container for scoped previews or tests.'],
      ],
    },
  ],
  a11y: [
    'Announces text from a dedicated visually-hidden `#agy-toast-live-status` (`polite`) or `#agy-toast-live-alert` (`assertive`) region rather than the toast container itself so screen readers do not read out the "Dismiss notification" button label mid-sentence.',
    'Respects `@media (prefers-reduced-motion: reduce)` by transitioning `opacity` only without vertical `translateY` motion, and dismisses on `Escape` when focused.',
  ],
};
