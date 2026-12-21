export default {
  id: 'sdk-models',
  route: '/sdk/models/',
  section: 'Sidecar SDK',
  title: 'Model Catalog (`./models`)',
  description:
    'Parses Language Server model lists (`parseAvailableModelsCatalog`) into lookup maps, a persistable snapshot, thinking efforts, context ceilings and flagship/fast family labels, with built-in label defaults when the response lacks matching models.',
  subpaths: ['./models'],
  coveredExports: {
    './models': [
      'CANONICAL_THINKING_EFFORTS',
      'parseAvailableModelsCatalog',
      'mergeModelCatalogSnapshots',
      'hydrateCatalogFromSnapshot',
      'extractExplicitEffort',
      'extractThinkingEffort',
      'extractVersionNumber',
      'mapThinkingLevel',
      'cleanModelBadgeLabel',
      'stripModelSuffixAndVendor',
      'stripModelFamilySlug',
    ],
  },
  sections: [
    {
      id: 'parsing-available-models',
      heading: 'Parsing `GetAvailableModels` & `GetCascadeModelConfigData` Metadata',
      blocks: [
        {
          type: 'p',
          text: '`callLsRpc` needs `ANTIGRAVITY_LS_ADDRESS` and `ANTIGRAVITY_CSRF_TOKEN`, which Antigravity injects into sidecars it launches. Outside Antigravity it throws. `byId`, `byEnum` and `byLabelLower` are `Map`s and `fastFamilySlugs` is a `Set`. `families` holds the display strings `{ geminiFlagship, geminiFast, claudeFlagship, claudeFast, geminiTopEffort, claudeTopEffort }`.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'models.mjs',
          code: `import { callLsRpc } from 'antigravity-sidecar-kit/rpc';
import { parseAvailableModelsCatalog } from 'antigravity-sidecar-kit/models';

const [availRes, modelConfigData] = await Promise.all([
  callLsRpc('GetAvailableModels', {}),
  callLsRpc('GetCascadeModelConfigData', {}),
]);
const catalog = parseAvailableModelsCatalog(availRes, modelConfigData);
// catalog: { byId, orderedModelIds, defaultAgentModelId, families, snapshot }`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'models-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/models`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['CANONICAL_THINKING_EFFORTS', 'Readonly<Record<string, string>>', 'Frozen map from lowercase effort keys to labels: `minimal` -> Minimal, `low` -> Low, `med` / `medium` -> Medium, `high` -> High, `extra_high` / `xhigh` -> XHigh, `max` -> Max.'],
        ['parseAvailableModelsCatalog', 'parseAvailableModelsCatalog(availRes, modelConfigData?, nowIso?) -> ModelCatalog', 'Extracts `{ snapshot, byId, byEnum, byLabelLower, fastFamilySlugs, tieredModelIds, defaultAgentModelId, orderedModelIds, families }` from LS responses (including `leavingSoon` tags and `defaultOverrideModelConfig` fallback). Classifies Antigravity 2.42.0+ `Gemini Helium` models as fast non-flagship models (`fastFamilySlugs`, `isFast: true`). The context ceiling is read from `CASCADE_USE_EXPERIMENT_CHECKPOINTER.max_token_limit`. Retired models are excluded from family picks.'],
        ['mergeModelCatalogSnapshots', 'mergeModelCatalogSnapshots(prevSnapshot, nextSnapshot) -> Snapshot', 'Returns a snapshot with `next`\'s entries merged over `prev`. IDs missing from an authoritative `GetAvailableModels` snapshot (`hasAvailableModels: true` with `orderedModelIds` or `defaultAgentModelId`) are kept with `retired: true`; UI-only `clientModelConfigs` snapshots never retire models.'],
        ['hydrateCatalogFromSnapshot', 'hydrateCatalogFromSnapshot(snapshotObj) -> ModelCatalog', 'Restores a full `ModelCatalog` lookup index from a persisted `snapshot` object.'],
        ['extractExplicitEffort', 'extractExplicitEffort(rawLabel?, modelId?) -> string', 'Extracts explicit `(High)` / `(Max)` label suffixes or `-high` / `-xhigh` slug suffixes.'],
        ['extractThinkingEffort', 'extractThinkingEffort(rawLabel?, modelId?) -> string', 'Explicit effort from the label or ID suffix; otherwise `"XHigh"` for non-custom orchestrator models containing `"neon"` or `"helium"`, `"High"` for other orchestrators, else `""`.'],
        ['extractVersionNumber', 'extractVersionNumber(raw?) -> number', 'Extracts major/minor version numbers anchored directly to model family/vendor tokens (`Gemini`, `Claude`, `Opus`, `Sonnet`, `Haiku`, `Titan`, `GPT`), returning `0` when unversioned.'],
        ['mapThinkingLevel', 'mapThinkingLevel(level, rawLabel?, modelId?) -> string', 'Numeric levels: 1 -> Low, 2 -> Medium, 3 -> High, 4 -> Minimal, 5, 7 or >=100 -> XHigh. Strings `THINKING_LEVEL_<EFFORT>` or unprefixed `<effort>` keys map via `CANONICAL_THINKING_EFFORTS`. A `"(Max)"` label suffix or `-max` slug suffix returns `"Max"`.'],
        ['cleanModelBadgeLabel', 'cleanModelBadgeLabel(rawLabel?, modelId?) -> string', 'Returns `rawLabel` trimmed if non-empty. Otherwise Title-Cases `modelId` (dropping an effort suffix and re-appending it as " (High)" etc.). Returns "Gemini" when both are empty. Does not strip vendors; use `stripModelSuffixAndVendor` for that.'],
        ['stripModelSuffixAndVendor', 'stripModelSuffixAndVendor(rawLabel) -> string', 'Removes one trailing effort suffix ((Max), (XHigh), (High), (Medium), (Med), (Low), (Minimal)) and a leading "Gemini " or "Claude ". Other suffixes such as (Thinking) are kept.'],
        ['stripModelFamilySlug', 'stripModelFamilySlug(modelId) -> string', 'Lowercases `modelId`, drops a "-tiered" segment and everything after it, and removes one trailing effort suffix (-high, -xhigh, ...). Date and version segments are kept.'],
      ],
    },
  ],
};
