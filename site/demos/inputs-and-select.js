(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['inputs-search-select'] = function mountSearchSelect(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const row = AgyUI.el('div', { className: 'docs-demo-row' });
    const searchBox = AgyUI.el('div', { className: 'agy-search-box' });
    searchBox.innerHTML = AgyUI.iconSvg('search', 15, 'agy-search-icon');
    searchBox.appendChild(
      AgyUI.el('input', {
        type: 'search',
        className: 'agy-search-input',
        placeholder: 'Search trajectories or MCP servers...',
      })
    );

    const selectEl = AgyUI.html`<select class="agy-select" aria-label="Capability tier filter">
      <option value="all">All Capability Tiers</option>
      <option value="t1">Tier 1 — Telemetry</option>
      <option value="t2">Tier 2 — Mutating</option>
      <option value="t3">Tier 3 — Agent Control</option>
    </select>`;

    row.appendChild(searchBox);
    row.appendChild(selectEl);
    stageEl.appendChild(row);
  };

  demos['inputs-form-fields'] = function mountFormFields(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const wrap = AgyUI.el('div', { style: { display: 'grid', gap: '12px', maxWidth: '480px' } });
    const validMarkup = AgyUI.renderField({
      id: 'demo-sidecar-id',
      label: 'Sidecar Identifier',
      value: 'context-monitor',
      placeholder: 'my-sidecar',
      help: 'Lowercase kebab-case directory name under ~/.gemini/config/sidecars/.',
      required: true,
    });
    const multilineMarkup = AgyUI.renderField({
      id: 'demo-prompt-notes',
      label: 'Agent Escalation Prompt',
      placeholder: 'Describe diagnostic context...',
      help: 'Sent via window.AgyShell.notifyAgent() on user confirmation.',
      multiline: true,
    });
    const invalidWrap = AgyUI.el('div', {
      innerHTML: AgyUI.renderField({
        id: 'demo-invalid-port',
        label: 'Loopback Port Override',
        value: '99999',
        help: 'Port must be between 1024 and 65535.',
        attrs: 'aria-invalid="true"',
      }),
    });
    invalidWrap.firstElementChild?.classList?.add?.('is-invalid');

    const holder = AgyUI.el('div', { innerHTML: `${validMarkup}${multilineMarkup}` });
    while (holder.firstChild) wrap.appendChild(holder.firstChild);
    if (invalidWrap.firstElementChild) wrap.appendChild(invalidWrap.firstElementChild);
    stageEl.appendChild(wrap);
  };
})(typeof window !== 'undefined' ? window : globalThis);
