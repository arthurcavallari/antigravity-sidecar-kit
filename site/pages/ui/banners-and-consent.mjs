export default {
  id: 'components-banners',
  route: '/components/banners/',
  section: 'UI Components',
  title: 'Banners & Consent Bars',
  description:
    'Provides inline callout banners (`.agy-banner`) styled after Antigravity 2.29 callouts, and `.agy-consent-bar`, a styled prompt for asking the user before the sidecar messages the agent.',
  uiModules: ['overlays', 'controls'],
  subpaths: ['./ui'],
  demos: [
    {
      id: 'banners-all-variants',
      heading: 'Status & Update Callout Banners (`.agy-banner`)',
      description:
        'Supports `.ok` (`.is-success`), `.warn` (`.is-warning`), `.err` (`.is-error`), and `.update` (`.is-info` / `.accent` flex action bar).',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<div class="agy-banner ok">Manifest validation passed.</div>
<div class="agy-banner warn">Using cached credentials.</div>
<div class="agy-banner err">Connection refused on loopback port.</div>
<div class="agy-banner update">
  <span>Update available (v1.11.0)</span>
  <button type="button" class="agy-btn agy-btn-xs agy-btn-primary">Update</button>
</div>`,
        },
        {
          label: 'AgyUI.html',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const banner = html\`
  <div class="agy-banner update">
    <span>New version \${latestVersion} available</span>
    <button type="button" class="agy-btn agy-btn-xs agy-btn-primary" onClick=\${installUpdate}>
      Update Now
    </button>
  </div>
\`;`,
        },
      ],
    },
    {
      id: 'consent-bar-demo',
      heading: 'Agent Action Consent Bar (`.agy-consent-bar`)',
      description:
        'Amber prompt (styling only) to show before calling `AgyShell.notifyAgent()` or `window.sidecar.agent.sendMessage()`. Sidecars that do this are classified `TIER_3_AGENT_CONTROL` in Hangar. Call the API from the Allow button handler yourself. Set the demo width to "Aux 340px" to see the actions wrap.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<div class="agy-consent-bar">
  <span>Send diagnostic report to active conversation?</span>
  <div class="agy-consent-actions">
    <button type="button" class="agy-btn agy-btn-xs agy-btn-ghost">Cancel</button>
    <button type="button" class="agy-btn agy-btn-xs agy-btn-primary">Send Prompt</button>
  </div>
</div>`,
        },
        {
          label: 'AgyUI.html',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const bar = html\`
  <div class="agy-consent-bar">
    <span>Allow sidecar to escalate error log to chat?</span>
    <div class="agy-consent-actions">
      <button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" onClick=\${dismiss}>
        Decline
      </button>
      <button type="button" class="agy-btn agy-btn-xs agy-btn-primary" onClick=\${confirmSend}>
        Allow
      </button>
    </div>
  </div>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'banners-classes-api',
      heading: 'Banner & Consent Bar Classes (`overlays.css`)',
      columns: ['Class', 'Aliases', 'Description'],
      rows: [
        ['.agy-banner', '—', 'Callout box: `10px 12px` padding, `--text-base` (14px) text, `10px` bottom margin, `--agy-card` fill, `1px solid var(--agy-rule)` border. Radius `--nux-radius-lg` (16px under Onyx), else `--radius-lg` / 8px.'],
        ['.agy-banner.ok', '.is-success', 'Green success tint (`--agy-ok`).'],
        ['.agy-banner.warn', '.is-warning', 'Amber warning tint (`--agy-warn`).'],
        ['.agy-banner.err', '.is-error', 'Red error tint (`--agy-err`).'],
        ['.agy-banner.update', '.is-info, .accent', 'Accent-tinted (12% `--agy-accent` fill, 35% border) wrapping flex row with `justify-content: space-between`, for a message plus a CTA button. `.is-info` and `.accent` apply the same layout.'],
        ['.agy-consent-bar', '—', 'Wrapping amber confirmation prompt for user-approved agent/workspace actions.'],
        ['.agy-consent-actions', '—', 'Non-shrinking flex group (`gap: 6px`) for the consent bar buttons.'],
      ],
    },
  ],
};
