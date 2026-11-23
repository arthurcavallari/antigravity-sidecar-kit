export default {
  id: 'sdk-workspace',
  route: '/sdk/workspace/',
  section: 'Backend & Plugin SDK',
  title: 'Workspace & Trajectory Resolver (`./workspace`)',
  description:
    'Cross-platform `file://` URI normalizer (`normalizeWorkspacePath`), glob rule matcher (`matchesWorkspaceRule`), and iframe conversation resolver (`resolveActiveWorkspace`).',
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
          text: 'Antigravity opens a separate sidecar iframe per conversation (`?conversationId=...`) rather than pushing conversation-switch events into a single frame. `resolveActiveWorkspace` honors the frame ID directly, handles `_new` (`NEW_CONVERSATION_ID`) empty-state panes without leaking another conversation, and ignores side-question trajectories (`isSideQuestionTrajectory`).',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'workspace-resolver.mjs',
          code: `import { normalizeWorkspacePath, resolveActiveWorkspace } from 'antigravity-sidecar-kit/workspace';

normalizeWorkspacePath('file:///c%3A/Projects/App/'); // -> 'c:/Projects/App'
const ctx = resolveActiveWorkspace({
  requestedConversationId: reqQuery.conversationId,
  clientWorkspaceUris,
  trajectoriesResponse,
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
        ['normalizeWorkspacePath', 'normalizeWorkspacePath(uriOrPath, opts?) -> string', 'Normalizes percent-encoded Windows/POSIX/UNC `file://` URIs and filesystem paths to forward-slash canonical form.'],
        ['extractWorkspaceName', 'extractWorkspaceName(uriOrPath) -> string', 'Returns the trailing directory basename of a normalized workspace URI or path.'],
        ['matchesWorkspaceRule', 'matchesWorkspaceRule(workspacePath, rules) -> boolean', 'Evaluates prefix, `*`, `**`, and `?` workspace trigger globs against `workspacePath`.'],
        ['extractTrajectoryWorkspace', 'extractTrajectoryWorkspace(trajectorySummary) -> string', 'Extracts the primary normalized workspace path from a Language Server trajectory summary object.'],
        ['resolveActiveWorkspace', 'resolveActiveWorkspace({ requestedConversationId?, clientWorkspaceUris?, trajectoriesResponse? })', 'Resolves `{ workspacePath, workspaceName, source, conversationId }` without mixing frames or `lastUserViewTime` ties.'],
        ['isRealConversationId', 'isRealConversationId(id) -> boolean', 'Returns `true` when `id` is a non-empty string other than `_new`.'],
        ['isSideQuestionTrajectory', 'isSideQuestionTrajectory(summary) -> boolean', 'Identifies ephemeral inline side-question trajectories so main-pane resolvers skip them.'],
      ],
    },
  ],
};
