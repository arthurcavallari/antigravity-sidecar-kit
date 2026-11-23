(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['banners-all-variants'] = function mountBanners(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html } = AgyUI;
    stageEl.appendChild(html`<div>
      <div class="agy-banner ok">All manifest schemas passed strict validation with 0 warnings.</div>
      <div class="agy-banner warn">Sidecar process restarted via SIGTERM fallback (Language Server unreachable).</div>
      <div class="agy-banner err">Invalid sidecar.json: workspace-local sidecars are not tracked by SidecarManager.</div>
      <div class="agy-banner update" style=${{ marginBottom: '0' }}>
        <span>antigravity-sidecar-kit v1.9.0 is available in Hangar.</span>
        <button type="button" class="agy-btn agy-btn-xs agy-btn-primary">Update Now</button>
      </div>
    </div>`);
  };

  demos['consent-bar-demo'] = function mountConsentBar(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html } = AgyUI;
    stageEl.appendChild(html`<div class="agy-consent-bar" style=${{ marginTop: '0' }}>
      <span>Allow this sidecar to send diagnostic prompts to the active conversation?</span>
      <div class="agy-consent-actions">
        <button type="button" class="agy-btn agy-btn-xs agy-btn-ghost">Decline</button>
        <button type="button" class="agy-btn agy-btn-xs agy-btn-primary">Allow Tier 3 Escalation</button>
      </div>
    </div>`);
  };
})(typeof window !== 'undefined' ? window : globalThis);
