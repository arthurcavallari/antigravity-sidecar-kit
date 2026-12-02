export default {
  id: 'ai-agents-llms',
  route: '/getting-started/llms/',
  section: 'Getting Started',
  title: 'AI Agents & `llms.txt`',
  description:
    'Feed machine-readable `llms.txt`, `llms-full.txt`, and per-page Markdown directly into Antigravity, Claude Code, Cursor, or custom MCP agents.',
  subpaths: ['./scaffolder', './state-sync'],
  sections: [
    {
      id: 'machine-readable-bundles',
      heading: 'Machine-Readable Documentation Bundles',
      blocks: [
        {
          type: 'p',
          text: 'Every documentation build compiles three agent-ready Markdown formats from the exact same AST that backs the HTML reference:',
        },
        {
          type: 'table',
          heading: 'Available Agent Context Endpoints',
          columns: ['Artifact', 'Scope & Size', 'When to Use It'],
          rows: [
            [
              '[`llms.txt`](../../llms.txt)',
              'Compact section index (~12 KB)',
              'Discovery pass: gives an agent every route URL and one-line capability summary so it can fetch only the relevant `.md` pages.',
            ],
            [
              '[`llms-full.txt`](../../llms-full.txt)',
              'Complete single-file reference (~215 KB)',
              'Zero-hallucination deep implementation: includes every subpath export, `window.AgyUI` / `window.AgyShell` global, Custom Element, and CLI flag in one file.',
            ],
            [
              '[`./index.md`](./index.md) (`Copy Markdown`)',
              'Single page (~2–8 KB)',
              'Targeted task context: click **Copy Markdown** in any page header (or **Raw .md** in the footer) to paste one component or SDK module into chat.',
            ],
          ],
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'Version-Pinned Accuracy',
          text: 'Both `llms.txt` and `llms-full.txt` declare the exact `antigravity-sidecar-kit@<version>` header and pass a CI symbol-coverage gate verifying 100% of package exports.',
        },
      ],
    },
    {
      id: 'agent-workflows',
      heading: 'Using with Coding Agents & MCP',
      blocks: [
        {
          type: 'p',
          text: 'Attach `llms-full.txt` or a copied page Markdown snippet when asking an agent to build or audit an Antigravity sidecar or native plugin:',
        },
        {
          type: 'code-tabs',
          label: 'Agent Context Workflows',
          tabs: [
            {
              label: 'Prompt with llms-full.txt',
              lang: 'bash',
              code: `# Fetch the full single-file SDK + UI reference locally for agent context
curl -fsSL https://arthurcavallari.github.io/antigravity-sidecar-kit/llms-full.txt \\
  -o .context-agy-sidecar-kit.md`,
            },
            {
              label: 'Fetch Single Page .md',
              lang: 'bash',
              code: `# Append index.md to any docs route for focused Markdown
curl -fsSL https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/server/index.md`,
            },
            {
              label: 'Scaffold MCP-Synced Sidecar',
              lang: 'bash',
              code: `# Generates a sidecar UI + stdio MCP server sharing live StateSync state
npm create agy my-agent-panel -- --archetype sidecar-mcp -y`,
            },
          ],
        },
      ],
    },
  ],
};
