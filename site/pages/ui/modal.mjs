export default {
  id: 'components-modal',
  route: '/components/modal/',
  section: 'Components',
  title: 'Modal & Download Dialog',
  description:
    'Accessible modal surface (`.agy-modal`, `.agy-modal-backdrop`) and sandbox-safe file export dialog (`openDownloadModal`) with focus containment, `inert` background locking, and clipboard fallback.',
  uiModules: ['overlays'],
  subpaths: ['./ui', './shell'],
  coveredBrowserGlobals: {
    AgyUI: ['openDownloadModal'],
  },
  demos: [
    {
      id: 'modal-download-specimen',
      heading: 'Download Modal Specimen & Live Dialog Trigger',
      description:
        'Used automatically by `window.AgyShell.downloadFile()` when sandboxed sidecar iframes lack `allow-downloads` and block popups, or directly via `AgyUI.openDownloadModal()`.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-modal agy-download-modal" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
  <div class="agy-modal-header">
    <h2 id="dlg-title" class="agy-modal-title">Export Session Markdown</h2>
    <button type="button" class="agy-icon-btn agy-modal-close" aria-label="Close dialog">×</button>
  </div>
  <div class="agy-modal-body">
    <p class="agy-modal-desc">Save file directly or copy its contents.</p>
    <div class="agy-modal-file">trajectory-summary.md</div>
  </div>
  <div class="agy-modal-actions">
    <button type="button" class="agy-btn agy-btn-secondary">Close</button>
    <a class="agy-btn agy-btn-primary agy-download-link" download="trajectory-summary.md">Download</a>
  </div>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `// Recommended: let AgyShell.downloadFile try popup-escape first, falling back to openDownloadModal
await window.AgyShell.downloadFile({
  filename: 'trajectory-summary.md',
  mimeType: 'text/markdown;charset=utf-8',
  title: 'Export Session Markdown',
  produce: async () => buildMarkdownReport(),
});

// Or invoke openDownloadModal directly with a Blob:
const dialogEl = window.AgyUI.openDownloadModal({
  blob: new Blob(['{"ok":true}'], { type: 'application/json' }),
  filename: 'report.json',
  title: 'Export Diagnostic JSON',
  metaText: 'Save report.json or copy JSON to clipboard.',
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'modal-api',
      heading: '`openDownloadModal` & `.agy-modal` API',
      columns: ['Symbol / Class', 'Type / Signature', 'Description'],
      rows: [
        ['openDownloadModal', 'openDownloadModal({ blob, filename?, title?, metaText? }) -> HTMLElement | null', 'Mounts `.agy-modal-backdrop` on `document.body`, marks sibling body children `inert`, generates an Object URL (revoked on dismiss), renders a `Copy text` button for `text/*` and `application/json` blobs, and exposes `dialog.close()`.'],
        ['.agy-modal-backdrop', 'Fixed backdrop', '`z-index: 9200` blurred scrim (`overscroll-behavior: contain`) dismissing only when both `pointerdown` and `click` land on the backdrop.'],
        ['.agy-modal', 'Dialog card', '`max-width: 26rem` elevated `--agy-card` container with `.agy-modal-header`, `.agy-modal-body`, `.agy-modal-file`, and `.agy-modal-actions`.'],
      ],
    },
  ],
  a11y: [
    'Sets `inert` on sibling `document.body` elements while open, wraps `Tab` / `Shift+Tab` across dialog controls, closes on `Escape` or backdrop click, revokes `blob:` URLs, and restores focus to the previously focused trigger element.',
  ],
};
