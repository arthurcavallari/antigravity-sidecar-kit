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
      heading: 'Parsing `GetCascadeModelConfigData` / `GetUserStatus` Model Metadata',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'models.mjs',
          code: `import { callLsRpc } from 'antigravity-sidecar-kit/rpc';
import { parseAvailableModelsCatalog, cleanModelBadgeLabel } from 'antigravity-sidecar-kit/models';

const raw = await callLsRpc('GetCascadeModelConfigData', {});
const catalog = parseAvailableModelsCatalog(raw);
// catalog.models -> [{ id, label, badgeLabel, effort, maxTokens, tier, ... }]`,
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
        ['parseAvailableModelsCatalog', 'parseAvailableModelsCatalog(lsResponse) -> ModelCatalog', 'Extracts model descriptors, context limits, thinking efforts, and flagship/fast tier rankings from Language Server payloads.'],
        ['mergeModelCatalogSnapshots', 'mergeModelCatalogSnapshots(baseCatalog, nextCatalog) -> ModelCatalog', 'Merges incremental model availability snapshots while preserving known metadata for temporarily omitted IDs.'],
        ['hydrateCatalogFromSnapshot', 'hydrateCatalogFromSnapshot(snapshotObj) -> ModelCatalog', 'Restores a serialized `ModelCatalog` snapshot from disk cache safely.'],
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
