export default {
  id: 'sdk-workspace',
  route: '/sdk/workspace/',
  section: 'Backend & Plugin SDK',
  title: 'Workspace & Trajectory Resolver (`./workspace`)',
  description:
    'Resolves which workspace a sidecar iframe belongs to (`resolveActiveWorkspace`), normalizes `file://` URIs across platforms (`normalizeWorkspacePath`), and matches workspace glob rules (`matchesWorkspaceRule`).',
  subpaths: ['./workspace'],
  coveredExports: {
    './workspace': [
      'NEW_CONVERSATION_ID',
      'normalizeWorkspacePath',
      'extractWorkspaceName',
      'matchesWorkspaceRule',
      'extractTrajectoryWorkspace',
      'resolveActiveWorkspace',
      'isRealConversationId',
      'isSideQuestionTrajectory',
    ],
  },
  sections: [
    {
      id: 'per-iframe-conversation-resolution',
      heading: 'Resolving Per-Iframe Conversation & Workspace Context',
      blocks: [
        {
          type: 'p',
          text: 'Antigravity opens a separate sidecar iframe per conversation (`?conversationId=...`) rather than pushing conversation-switch events into a single frame. `resolveActiveWorkspace` honors the frame ID directly, handles `_new` (`NEW_CONVERSATION_ID`) empty-state panes without leaking another conversation, and ignores side-question trajectories (`isSideQuestionTrajectory`). A trajectory is the Language Server\'s record of one conversation. Side-question trajectories are short inline questions asked inside a conversation, not separate conversations.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'workspace-resolver.mjs',
          code: `import { normalizeWorkspacePath, resolveActiveWorkspace } from 'antigravity-sidecar-kit/workspace';
import { getTrajectorySummaries } from 'antigravity-sidecar-kit/rpc';

normalizeWorkspacePath('file:///c%3A/Projects/App/'); // -> 'c:/Projects/App'

app.api('/api/workspace', async (data) => {
  const ctx = resolveActiveWorkspace({
    requestedConversationId: data.conversationId,          // the iframe's ?conversationId=
    clientWorkspaceUris: data.workspaceUris || [],         // from window.sidecar.getWorkspaceUris()
    trajectoriesResponse: await getTrajectorySummaries(),  // { trajectorySummaries }
  });
  return ctx;
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'workspace-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/workspace`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['NEW_CONVERSATION_ID', '"_new"', 'Placeholder conversation ID passed by Antigravity for unsaved new-conversation panes.'],
        ['normalizeWorkspacePath', 'normalizeWorkspacePath(uriOrPath, { lowercase? = false }?) -> string', 'Normalizes percent-encoded Windows/POSIX/UNC `file://` URIs and filesystem paths to forward-slash form (lowercasing a Windows drive letter, stripping trailing `/`, or lowercasing the entire path when `lowercase: true`).'],
        ['extractWorkspaceName', 'extractWorkspaceName(normalizedPath) -> string', 'Returns the last path segment of an already-normalized path, or `\'No Workspace\'` when the input is empty.'],
        ['matchesWorkspaceRule', 'matchesWorkspaceRule(workspacePath, patterns) -> boolean', 'Case-insensitive. True if any pattern equals `workspacePath` or one of its parent directories, or is a glob that matches it (`*` and `**` both match any characters including `/`; `?` matches one character). `\'*\'` matches everything. An empty list returns false.'],
        ['extractTrajectoryWorkspace', 'extractTrajectoryWorkspace(trajectorySummary) -> string', 'Extracts the primary normalized workspace path from a Language Server trajectory summary object.'],
        ['resolveActiveWorkspace', 'resolveActiveWorkspace({ requestedConversationId?, clientWorkspaceUris?, trajectoriesResponse?, summariesResponse? }?) -> { workspacePath, workspaceName, source, conversationId }', 'Order of precedence: (1) a real `requestedConversationId` uses that conversation\'s workspace (`source` `\'conversation\'`), else the first host URI (`\'host_push\'`), else none (`\'none\'`); (2) `\'_new\'` uses the first host URI (`\'new_conversation\'`, `conversationId` `\'\'`); (3) with no ID, takes the most recently viewed non-side-question trajectory, preferring one inside `clientWorkspaceUris` (`\'host_push\'`, else `\'trajectory\'`). `workspaceName` is `\'Global\'` when `workspacePath` is `\'\'`. The response objects must contain a `trajectorySummaries` (or `updates`) map keyed by conversation ID, as returned by `getTrajectorySummaries()` from `./rpc`.'],
        ['isRealConversationId', 'isRealConversationId(id) -> boolean', 'Returns `true` when `id` is a non-empty string other than `_new`.'],
        ['isSideQuestionTrajectory', 'isSideQuestionTrajectory(summary) -> boolean', 'Identifies ephemeral inline side-question trajectories so main-pane resolvers skip them.'],
      ],
    },
  ],
};
