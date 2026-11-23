(function (win) {
  const demos = (win.AgyDocsDemos = win.AgyDocsDemos || {});

  demos['jsx-reactive-list'] = function mountJsxDemo(stageEl, { AgyUI }) {
    if (!AgyUI) return;
    const { html, clear } = AgyUI;
    let items = [
      { id: 1, text: 'Escape untrusted <script> text automatically', done: true },
      { id: 2, text: 'Cache compiled AST by TemplateStringsArray', done: true },
    ];
    let nextId = 3;
    let draft = '';

    function render() {
      clear(stageEl);
      const view = html`<div class="agy-card">
        <div class="docs-demo-row" style=${{ marginBottom: '10px' }}>
          <input
            type="text"
            class="agy-input"
            placeholder="Add checklist item (try typing <b>tags</b>)..."
            value=${draft}
            onInput=${(e) => {
              draft = e.target.value;
            }}
          />
          <button
            type="button"
            class="agy-btn agy-btn-primary"
            onClick=${() => {
              const trimmed = draft.trim();
              if (!trimmed) return;
              items = [...items, { id: nextId++, text: trimmed, done: false }];
              draft = '';
              render();
            }}
          >
            Add
          </button>
        </div>
        <div>
          ${items.map(
            (it) => html`<div class="docs-demo-row" style=${{ padding: '4px 0' }}>
              <agy-switch
                size="sm"
                ?checked=${it.done}
                onChange=${(ev) => {
                  it.done = Boolean(ev.detail?.checked);
                  render();
                }}
              ></agy-switch>
              <span style=${{ textDecoration: it.done ? 'line-through' : 'none', flex: '1' }}>${it.text}</span>
              <span class="agy-count-pill">#${it.id}</span>
            </div>`
          )}
        </div>
      </div>`;
      stageEl.appendChild(view);
    }

    render();
  };
})(typeof window !== 'undefined' ? window : globalThis);
