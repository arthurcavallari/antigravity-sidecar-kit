export default {
  id: 'components-banners',
  route: '/components/banners/',
  section: 'Components',
  title: 'Banners & Consent Bars',
  description:
    'Inline callout banners (`.agy-banner`) matching Antigravity 2.29 `agy-callout` tokens and Tier-3 user-interaction consent prompts (`.agy-consent-bar`).',
  uiModules: ['overlays'],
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
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-banner ok">Manifest validation passed.</div>
<div class="agy-banner warn">Using cached runtime.json credentials.</div>
<div class="agy-banner err">Connection refused on loopback port.</div>
<div class="agy-banner update">
  <span>Update available (v1.9.0)</span>
  <button type="button" class="agy-btn agy-btn-xs agy-btn-primary">Update</button>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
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
        'Amber confirmation bar for gating Tier-3 `notifyAgent` / `agent.sendMessage` prompts behind explicit user approval. Switch width to `Aux 340px` to preview responsive action wrapping.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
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
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const bar = html\`
  <div class="agy-consent-bar">
    <span>Allow sidecar to escalate error log to chat?</span>
    <div class="agy-consent-actions">
      <button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" onClick=\${dismiss}>Decline</button>
      <button type="button" class="agy-btn agy-btn-xs agy-btn-primary" onClick=\${confirmSend}>Allow</button>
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
        ['.agy-banner', 'Base callout', '`10px 12px` padding, `16px` Onyx radius, `--agy-card` fill, `1px solid var(--agy-rule)` border.'],
        ['.agy-banner.ok', '.is-success', 'Green success tint (`--agy-ok`).'],
        ['.agy-banner.warn', '.is-warning', 'Amber warning tint (`--agy-warn`).'],
        ['.agy-banner.err', '.is-error', 'Red error tint (`--agy-err`).'],
        ['.agy-banner.update', '.is-info, .accent', 'Space-between flex row tinted with `12%` `--agy-accent` for inline CTA buttons.'],
        ['.agy-consent-bar', '+ .agy-consent-actions', 'Wrapping amber confirmation prompt for user-approved agent/workspace actions.'],
      ],
    },
  ],
};
