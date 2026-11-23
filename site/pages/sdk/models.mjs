export default {
  id: 'sdk-models',
  route: '/sdk/models/',
  section: 'Backend & Plugin SDK',
  title: 'Dynamic Model Catalog (`./models`)',
  description:
    'Structural Language Server model catalog parser (`parseAvailableModelsCatalog`) deriving flagship/fast tiers, canonical thinking efforts, and context ceilings without hardcoded model codenames.',
  subpaths: ['./models'],
  coveredExports: {
    './models': [
      'CANONICAL_THINKING_EFFORTS',
      'parseAvailableModelsCatalog',
      'mergeModelCatalogSnapshots',
      'hydrateCatalogFromSnapshot',
      'extractExplicitEffort',
      'extractThinkingEffort',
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
          type: 'code',
          lang: 'js',
          label: 'models.mjs',
          code: `import { callLsRpc } from 'antigravity-sidecar-kit/rpc';
import { parseAvailableModelsCatalog, cleanModelBadgeLabel } from 'antigravity-sidecar-kit/models';

const [availRes, modelConfigData] = await Promise.all([
  callLsRpc('GetAvailableModels', {}),
  callLsRpc('GetCascadeModelConfigData', {}),
]);
const catalog = parseAvailableModelsCatalog(availRes, modelConfigData);
// catalog.orderedModelIds, catalog.byId, catalog.defaultAgentModelId, catalog.snapshot`,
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
        ['CANONICAL_THINKING_EFFORTS', 'Readonly<Record<string, string>>', 'Frozen map normalizing `minimal`, `low`, `med`/`medium`, `high`, `extra_high`/`xhigh`, and `max` to display labels.'],
        ['parseAvailableModelsCatalog', 'parseAvailableModelsCatalog(availRes, modelConfigData?, nowIso?) -> ModelCatalog', 'Extracts `{ snapshot, byId, byEnum, byLabelLower, fastFamilySlugs, tieredModelIds, defaultAgentModelId, orderedModelIds, families }` from LS responses.'],
        ['mergeModelCatalogSnapshots', 'mergeModelCatalogSnapshots(prevSnapshot, nextSnapshot) -> Snapshot', 'Merges raw `catalog.snapshot` objects while preserving known metadata for temporarily omitted model IDs.'],
        ['hydrateCatalogFromSnapshot', 'hydrateCatalogFromSnapshot(snapshotObj) -> ModelCatalog', 'Restores a full `ModelCatalog` lookup index from a persisted `snapshot` object.'],
        ['extractExplicitEffort', 'extractExplicitEffort(rawLabel?, modelId?) -> string', 'Extracts explicit `(High)` / `(Max)` label suffixes or `-high` / `-xhigh` slug suffixes in linear time.'],
        ['extractThinkingEffort', 'extractThinkingEffort(rawLabel?, modelId?) -> string', 'Resolves explicit effort or structural orchestrator effort defaults when present.'],
        ['mapThinkingLevel', 'mapThinkingLevel(level, rawLabel?, modelId?) -> string', 'Maps numeric protobuf thinking levels (`1..5`, `7`, `>=100`) or `THINKING_LEVEL_*` enums to canonical labels.'],
        ['cleanModelBadgeLabel', 'cleanModelBadgeLabel(rawLabel, modelId?) -> string', 'Formats a compact UI badge string stripping redundant vendor prefixes and parenthetical noise.'],
        ['stripModelSuffixAndVendor', 'stripModelSuffixAndVendor(rawLabel) -> string', 'Removes leading vendor names and trailing `(High)` / `(Thinking)` suffixes in polynomial-safe linear scans.'],
        ['stripModelFamilySlug', 'stripModelFamilySlug(modelId) -> string', 'Normalizes raw model IDs down to their base family slug by stripping effort and date/version suffixes.'],
      ],
    },
  ],
};
