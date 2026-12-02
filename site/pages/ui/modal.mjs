export default {
  id: 'components-modal',
  route: '/components/modal/',
  section: 'UI Components',
  title: 'Modal & Download Dialog',
  description:
    'Styles modal dialogs (`.agy-modal`, `.agy-modal-backdrop`) and opens a file-export dialog with `openDownloadModal()`, which adds focus wrapping, Escape and backdrop dismissal, `inert` background and a clipboard fallback. The classes style only; there is no general modal helper.',
  uiModules: ['overlays', 'controls'],
  subpaths: ['./ui', './shell'],
  coveredBrowserGlobals: {
    AgyUI: ['openDownloadModal'],
  },
  demos: [
    {
      id: 'modal-download-specimen',
      heading: 'Download Modal Specimen & Live Dialog Trigger',
      description:
        '`AgyShell.downloadFile()` downloads directly when the frame allows downloads. Inside a sandboxed iframe without `allow-downloads`, it delivers the file through a popup, and if the popup is blocked it opens this dialog. You can also call `AgyUI.openDownloadModal()` yourself.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<!-- Styling reference. Focus trap, Escape, inert and dismissal are implemented only by AgyUI.openDownloadModal(). -->
<div class="agy-modal-backdrop">
  <div class="agy-modal agy-download-modal" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
    <div class="agy-modal-header">
      <h2 id="dlg-title" class="agy-modal-title">Export Session Markdown</h2>
      <button type="button" class="agy-icon-btn agy-modal-close" aria-label="Close dialog">×</button>
    </div>
    <div class="agy-modal-body">
      <p class="agy-modal-desc">Save trajectory-summary.md directly or copy its contents.</p>
      <div class="agy-modal-file">trajectory-summary.md</div>
    </div>
    <div class="agy-modal-actions">
      <button type="button" class="agy-btn agy-btn-secondary">Close</button>
      <button type="button" class="agy-btn agy-btn-secondary">Copy text</button>
      <a class="agy-btn agy-btn-primary agy-download-link" href="blob:..." download="trajectory-summary.md">Download trajectory-summary.md</a>
    </div>
  </div>
</div>`,
        },
        {
          label: 'AgyShell.downloadFile / AgyUI.openDownloadModal',
          lang: 'js',
          code: `// Call synchronously from a user gesture so the sandbox popup is not blocked.
// Requires the shell script (window.AgyShell) and the AgyUI overlays module (modal fallback).
exportBtn.addEventListener('click', async () => {
  const res = await window.AgyShell.downloadFile({
    filename: 'trajectory-summary.md',
    mimeType: 'text/markdown;charset=utf-8',
    title: 'Export Session Markdown',
    produce: () => buildMarkdownReport(), // string | Blob | ArrayBuffer | TypedArray
  });
  // res.mode: 'direct' (top-level / allow-downloads), 'popup', 'fallback' (modal or onFallback), 'failed'
  if (!res.ok) window.AgyUI.showToast('Export failed', { description: res.error?.message, error: true });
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
        ['openDownloadModal', 'openDownloadModal({ blob, filename = "download", title = `Download ${filename}`, metaText? }) -> HTMLElement | null', 'Returns `null` if `blob` is missing. Closes any open context menu and previous download modal, appends a `.agy-modal-backdrop` to `document.body`, sets `inert` on other body children (skipping toast live regions), and focuses the Download link (`<a download>` with an Object URL). Shows a Copy text button for `text/*` and `application/json` blobs. Returns the `.agy-modal` element; call its `close()` to dismiss, which revokes the URL, removes `inert` and restores focus.'],
        ['.agy-modal-backdrop', 'Fixed backdrop', 'Full-viewport `z-index: 9200` scrim (48% black, 4px blur, `overscroll-behavior: contain`) that centers its `.agy-modal` child. Styling only. In `openDownloadModal`, a click on the backdrop closes the dialog unless the pointer was pressed inside the dialog (so a text-selection drag does not close it).'],
        ['.agy-modal', 'Dialog card', '`max-width: 26rem` elevated `--agy-card` container with `.agy-modal-header`, `.agy-modal-body`, `.agy-modal-file`, and `.agy-modal-actions`.'],
      ],
    },
  ],
  a11y: [
    'Sets `inert` on sibling `document.body` elements while open, wraps `Tab` / `Shift+Tab` across dialog controls, closes on `Escape` or backdrop click, revokes `blob:` URLs, and restores focus to the previously focused trigger element.',
  ],
};
