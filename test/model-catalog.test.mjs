import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanModelBadgeLabel,
  extractThinkingEffort,
  extractVersionNumber,
  mapThinkingLevel,
  mergeModelCatalogSnapshots,
  parseAvailableModelsCatalog,
  stripModelFamilySlug,
  stripModelSuffixAndVendor,
} from '../lib/model-catalog.mjs';

describe('antigravity-sidecar-kit/models dynamic model catalog', () => {
  it('maps numeric and enum ThinkingLevel values plus Minimal..Max string fallbacks', () => {
    assert.equal(mapThinkingLevel(1), 'Low');
    assert.equal(mapThinkingLevel(2), 'Medium');
    assert.equal(mapThinkingLevel(3), 'High');
    assert.equal(mapThinkingLevel(4), 'Minimal');
    assert.equal(mapThinkingLevel(5), 'XHigh');
    assert.equal(mapThinkingLevel(100), 'XHigh');
    assert.equal(mapThinkingLevel(99), '');
    assert.equal(mapThinkingLevel('THINKING_LEVEL_MINIMAL'), 'Minimal');
    assert.equal(mapThinkingLevel('EXTRA_HIGH'), 'XHigh');
    assert.equal(mapThinkingLevel(100, 'Claude Titan 6.0 (Max)', 'claude-titan-6-0-max'), 'Max');

    assert.equal(extractThinkingEffort('Gemini 5 Xenon (Minimal)', 'gemini-5-xenon-minimal'), 'Minimal');
    assert.equal(extractThinkingEffort('', 'gemini-4-neon-xhigh'), 'XHigh');
    assert.equal(cleanModelBadgeLabel('', 'gemini-5-xenon-minimal'), 'Gemini 5 Xenon (Minimal)');
    assert.equal(stripModelFamilySlug('gemini-5-helium-tiered-xhigh'), 'gemini-5-helium');

    // Linear-time hostile input guard against polynomial regex backtracking
    const t0 = performance.now();
    assert.equal(extractThinkingEffort(`${' '.repeat(50_000)}(Nope)`, 'x'), '');
    assert.equal(stripModelSuffixAndVendor(`Gemini ${' '.repeat(50_000)}(Nope)`), `${' '.repeat(0)}(Nope)`);
    assert.equal(stripModelFamilySlug(`gemini${'-tiered-'.repeat(10_000)}x`), 'gemini');
    assert.ok(performance.now() - t0 < 200);
  });

  it('maps Go internal ThinkingLevel 7 and Orchestrator (Neon) fallback to XHigh', () => {
    assert.equal(mapThinkingLevel(7), 'XHigh');
    assert.equal(mapThinkingLevel(7, 'Gemini 4 Neon', 'gemini-4-neon-xhigh'), 'XHigh');
    assert.equal(extractThinkingEffort('Orchestrator (Neon)', 'gemini-pro-orchestrator-neon'), 'XHigh');
    assert.equal(extractThinkingEffort('Orchestrator (Carbon)', 'gemini-pro-orchestrator'), 'High');
  });

  it('auto-detects flagship vs fast families, checkpointer ceilings, and hidden tiered models for arbitrary future codenames', () => {
    const availResponse = {
      response: {
        defaultAgentModelId: 'gemini-5-xenon-high',
        tieredModelIds: {
          flashLite: ['gemini-4.5-flash-lite'],
          flash: ['gemini-5-helium-tiered-high', 'gemini-3.8-flash-tiered'],
          pro: ['gemini-5-helium-tiered-xhigh'],
        },
        agentModelSorts: [
          {
            displayName: 'Recommended',
            groups: [
              {
                modelIds: [
                  'gemini-5-xenon-high',
                  'gemini-5-xenon-xhigh',
                  'gemini-5-helium-high',
                  'gemini-5-helium-low',
                  'gemini-pro-orchestrator-xenon',
                  'claude-titan-6-0-max',
                  'claude-sonnet-5-5-medium',
                  'gpt-oss-120b-medium',
                ],
              },
            ],
          },
        ],
        models: {
          'gemini-5-xenon-xhigh': {
            model: 'MODEL_PLACEHOLDER_M910',
            displayName: 'Gemini 5 Xenon (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 100,
            maxTokens: 2097152,
            maxOutputTokens: 262144,
            recommended: true,
            modelExperiments: {
              experiments: {
                CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
                  stringValue: JSON.stringify({ max_token_limit: '768000' }),
                },
                huge_prompt_blob: { stringValue: 'X'.repeat(50000) },
              },
            },
          },
          'gemini-5-xenon-high': {
            model: 'MODEL_PLACEHOLDER_M911',
            displayName: 'Gemini 5 Xenon (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 3,
            maxTokens: 2097152,
            maxOutputTokens: 262144,
            recommended: true,
            modelExperiments: {
              experiments: {
                CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
                  stringValue: JSON.stringify({ max_token_limit: '768000' }),
                },
              },
            },
          },
          'gemini-5-helium-high': {
            model: 'MODEL_PLACEHOLDER_M920',
            displayName: 'Gemini 5 Helium (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 3,
            maxTokens: 1048576,
            maxOutputTokens: 262144,
            recommended: true,
          },
          'gemini-5-helium-low': {
            model: 'MODEL_PLACEHOLDER_M921',
            displayName: 'Gemini 5 Helium (Low)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 1,
            maxTokens: 1048576,
            maxOutputTokens: 262144,
            recommended: true,
          },
          'gemini-5-helium-tiered-high': {
            model: 'MODEL_PLACEHOLDER_M922',
            displayName: 'Gemini 5 Helium (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 3,
            maxTokens: 1048576,
            maxOutputTokens: 262144,
            recommended: true,
          },
          'gemini-pro-orchestrator-xenon': {
            model: 'MODEL_PLACEHOLDER_M930',
            displayName: 'Orchestrator (Xenon)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
            thinkingLevel: 100,
            maxTokens: 2097152,
            maxOutputTokens: 262144,
            recommended: true,
            modelExperiments: {
              experiments: {
                CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
                  stringValue: JSON.stringify({ max_token_limit: '512000' }),
                },
              },
            },
          },
          'claude-titan-6-0-max': {
            model: 'MODEL_PLACEHOLDER_M940',
            displayName: 'Claude Titan 6.0 (Max)',
            modelProvider: 'MODEL_PROVIDER_ANTHROPIC',
            apiProvider: 'API_PROVIDER_ANTHROPIC_VERTEX',
            thinkingLevel: 100,
            maxTokens: 1000000,
            maxOutputTokens: 128000,
            recommended: true,
            modelExperiments: {
              experiments: {
                CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
                  stringValue: JSON.stringify({ max_token_limit: '256000' }),
                },
              },
            },
          },
          'claude-sonnet-5-5-medium': {
            model: 'MODEL_PLACEHOLDER_M404',
            displayName: 'Claude Sonnet 5.5 (Medium)',
            modelProvider: 'MODEL_PROVIDER_ANTHROPIC',
            apiProvider: 'API_PROVIDER_ANTHROPIC_VERTEX',
            thinkingLevel: 2,
            maxTokens: 1000000,
            maxOutputTokens: 128000,
            recommended: true,
          },
          'gpt-oss-120b-medium': {
            model: 'MODEL_OPENAI_GPT_OSS_120B_MEDIUM',
            displayName: 'GPT-OSS 120B (Medium)',
            modelProvider: 'MODEL_PROVIDER_OPENAI',
            apiProvider: 'API_PROVIDER_OPENAI_VERTEX',
            maxTokens: 131072,
            maxOutputTokens: 32768,
            recommended: true,
            modelExperiments: {
              experiments: {
                CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
                  stringValue: JSON.stringify({ max_token_limit: '80000' }),
                },
              },
            },
          },
        },
      },
    };

    const cat = parseAvailableModelsCatalog(availResponse);
    assert.equal(cat.families.geminiFlagship, '5 Xenon');
    assert.equal(cat.families.geminiFast, '5 Helium');
    assert.equal(cat.families.geminiTopEffort, 'XHigh');
    assert.equal(cat.families.claudeFlagship, 'Titan 6.0');
    assert.equal(cat.families.claudeFast, 'Sonnet 5.5');
    assert.equal(cat.families.claudeTopEffort, 'Max');

    const xenon = cat.byEnum.get('MODEL_PLACEHOLDER_M910');
    assert.equal(xenon.modelId, 'gemini-5-xenon-xhigh');
    assert.equal(xenon.thinkingEffort, 'XHigh');
    assert.equal(xenon.ceiling, 768000);
    assert.equal(xenon.maxTokens, 2097152);
    assert.equal(xenon.isFlagship, true);
    assert.ok(!JSON.stringify(cat.snapshot).includes('XXXXX'), 'strips huge modelExperiments prompt blobs');

    const helium = cat.byEnum.get('MODEL_PLACEHOLDER_M920');
    assert.equal(helium.isFlagship, false);

    const orch = cat.byEnum.get('MODEL_PLACEHOLDER_M930');
    assert.equal(orch.thinkingEffort, 'XHigh');
    assert.equal(orch.isFlagship, true);

    const gpt = cat.byEnum.get('MODEL_OPENAI_GPT_OSS_120B_MEDIUM');
    assert.equal(gpt.thinkingEffort, 'Medium');
    assert.equal(gpt.ceiling, 80000);

    // Additive merge retains retired models when dropped from a subsequent server snapshot
    const nextAvail = {
      response: {
        ...availResponse.response,
        models: { 'gemini-5-xenon-high': availResponse.response.models['gemini-5-xenon-high'] },
      },
    };
    const mergedSnap = mergeModelCatalogSnapshots(cat.snapshot, parseAvailableModelsCatalog(nextAvail).snapshot);
    assert.equal(mergedSnap.modelsBySlug['gpt-oss-120b-medium'].retired, true);
    assert.equal(mergedSnap.modelsBySlug['gpt-oss-120b-medium'].ceiling, 80000);
    assert.equal(mergedSnap.enumsToSlug.MODEL_OPENAI_GPT_OSS_120B_MEDIUM, 'gpt-oss-120b-medium');
  });

  it('demotes sunsetting 4 Argon and 3.8 Flash (and Leaving Soon tags) in favor of 4 Neon and 4 Hydrogen while preserving Argon-only fixtures', () => {
    const empty = parseAvailableModelsCatalog({}, {}, '2026-12-01T00:00:00Z');
    assert.equal(empty.families.geminiFlagship, '4 Neon');
    assert.equal(empty.families.geminiFast, '4 Hydrogen');
    assert.equal(empty.families.geminiTopEffort, 'XHigh');

    const mixed = parseAvailableModelsCatalog(
      {
        response: {
          defaultAgentModelId: 'gemini-4-argon-high',
          tieredModelIds: { flash: ['gemini-3.8-flash-high', 'gemini-4-hydrogen-high'] },
          agentModelSorts: [
            {
              groups: [
                {
                  modelIds: [
                    'gemini-4-argon-high',
                    'gemini-4-neon-xhigh',
                    'gemini-3.8-flash-high',
                    'gemini-4-hydrogen-high',
                  ],
                },
              ],
            },
          ],
          models: {
            'gemini-4-argon-high': {
              model: 'MODEL_PLACEHOLDER_M417',
              displayName: 'Gemini 4 Argon (High)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
              thinkingLevel: 3,
            },
            'gemini-4-neon-xhigh': {
              model: 'MODEL_PLACEHOLDER_M535',
              displayName: 'Gemini 4 Neon (XHigh)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
              thinkingLevel: 100,
            },
            'gemini-3.8-flash-high': {
              model: 'MODEL_PLACEHOLDER_M318',
              displayName: 'Gemini 3.8 Flash (High)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
              thinkingLevel: 3,
            },
            'gemini-4-hydrogen-high': {
              model: 'MODEL_PLACEHOLDER_M525',
              displayName: 'Gemini 4 Hydrogen (High)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
              thinkingLevel: 3,
            },
          },
        },
      },
      {
        clientModelConfigs: [
          {
            modelId: 'gemini-4-argon-high',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M417' },
            tagTitle: 'Leaving Soon',
          },
        ],
      },
      '2026-11-28T00:00:00Z'
    );
    assert.equal(mixed.families.geminiFlagship, '4 Neon');
    assert.equal(mixed.families.geminiTopEffort, 'XHigh');
    assert.equal(mixed.families.geminiFast, '4 Hydrogen');

    const argonOnly = parseAvailableModelsCatalog({
      response: {
        models: {
          'gemini-4-argon-high': {
            model: 'MODEL_PLACEHOLDER_M417',
            displayName: 'Gemini 4 Argon (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
        },
      },
    });
    assert.equal(argonOnly.families.geminiFlagship, '4 Argon');
    assert.equal(argonOnly.families.geminiTopEffort, 'High');

    const flashOnly = parseAvailableModelsCatalog({
      response: {
        models: {
          'gemini-3.8-flash-high': {
            model: 'MODEL_PLACEHOLDER_M318',
            displayName: 'Gemini 3.8 Flash (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
        },
      },
    });
    assert.equal(flashOnly.families.geminiFast, '3.8 Flash');

    const configOnly = parseAvailableModelsCatalog(
      {},
      {
        clientModelConfigs: [
          {
            modelId: 'gemini-4-argon-high',
            label: 'Gemini 4 Argon (High)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M417' },
            tagTitle: 'Leaving Soon',
          },
          {
            modelId: 'gemini-4-hydrogen-high',
            label: 'Gemini 4 Hydrogen (High)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M525' },
          },
          {
            modelId: 'gemini-3.8-flash-high',
            label: 'Gemini 3.8 Flash (High)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M318' },
            tagTitle: 'Leaving Soon',
          },
          {
            modelId: 'gemini-4-neon-xhigh',
            label: 'Gemini 4 Neon (XHigh)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M535' },
          },
        ],
      }
    );
    assert.equal(configOnly.families.geminiFlagship, '4 Neon');
    assert.equal(configOnly.families.geminiFast, '4 Hydrogen');
  });

  it('handles 2.35.2 gemini-4-hydrogen-sonar, flashLite-only tieredModelIds, clientModelSorts, defaultOverrideModelConfig, and leavingSoon/thinkingLevel snapshot merges', () => {
    const sonarAndFlashLite = parseAvailableModelsCatalog({
      response: {
        tieredModelIds: { flashLite: ['gemini-3.5-flash-lite'] },
        models: {
          'gemini-3.5-flash-lite': {
            model: 'MODEL_PLACEHOLDER_M201',
            displayName: 'Gemini 3.5 Flash Lite',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 1,
          },
          'gemini-2.5-flash': {
            model: 'MODEL_PLACEHOLDER_M101',
            displayName: 'Gemini 2.5 Flash',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 1,
          },
          'gemini-3.1-flash-image': {
            model: 'MODEL_PLACEHOLDER_M102',
            displayName: 'Gemini 3.1 Flash Image',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 1,
          },
          'gemini-4-hydrogen-sonar': {
            model: 'MODEL_PLACEHOLDER_M578',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 1,
          },
          'gemini-4-hydrogen-high': {
            model: 'MODEL_PLACEHOLDER_M525',
            displayName: 'Gemini 4 Hydrogen (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-4-neon-xhigh': {
            model: 'MODEL_PLACEHOLDER_M535',
            displayName: 'Gemini 4 Neon (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 100,
          },
        },
      },
    });
    assert.equal(sonarAndFlashLite.byId.get('gemini-4-hydrogen-sonar').isFast, true);
    assert.equal(sonarAndFlashLite.byId.get('gemini-4-hydrogen-sonar').isFlagship, false);
    assert.equal(sonarAndFlashLite.byId.get('gemini-4-hydrogen-high').isFast, true);
    assert.equal(sonarAndFlashLite.families.geminiFast, '4 Hydrogen');
    assert.equal(sonarAndFlashLite.families.geminiFlagship, '4 Neon');

    // Reversed clientModelConfigs respects clientModelSorts and defaultOverrideModelConfig
    const sortedConfigOnly = parseAvailableModelsCatalog(
      {},
      {
        defaultOverrideModelConfig: { modelOrAlias: { model: 'MODEL_PLACEHOLDER_M427' } },
        clientModelSorts: [
          {
            groups: [
              {
                modelLabels: [
                  'Gemini 4 Neon (XHigh)',
                  'Gemini 4 Carbon (High)',
                  'Gemini 4 Hydrogen (High)',
                  'Claude Opus 5.5 (Medium)',
                  'Claude Sonnet 5.5 (Medium)',
                ],
              },
            ],
          },
        ],
        clientModelConfigs: [
          { modelId: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M404' } },
          { modelId: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5 (Medium)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M401' } },
          { modelId: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M525' } },
          { modelId: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M427' }, tagTitle: 'Leaving Soon' },
          { modelId: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M535' } },
        ],
      }
    );
    assert.equal(sortedConfigOnly.defaultAgentModelId, 'gemini-4-carbon-high');
    assert.equal(sortedConfigOnly.families.claudeFlagship, 'Opus 5.5');
    assert.equal(sortedConfigOnly.families.claudeFast, 'Sonnet 5.5');
    assert.equal(sortedConfigOnly.families.claudeTopEffort, 'Medium');
    assert.equal(sortedConfigOnly.families.geminiFlagship, '4 Neon');

    // Merging config-only snapshot clears removed Leaving Soon tag and preserves thinkingLevel
    const merged = mergeModelCatalogSnapshots(
      mergeModelCatalogSnapshots(sonarAndFlashLite.snapshot, sortedConfigOnly.snapshot),
      parseAvailableModelsCatalog(
        {},
        {
          clientModelConfigs: [
            { modelId: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M427' } },
            { modelId: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)', modelOrAlias: { model: 'MODEL_PLACEHOLDER_M535' } },
          ],
        }
      ).snapshot
    );
    assert.equal(merged.modelsBySlug['gemini-4-carbon-high'].leavingSoon, false);
    assert.equal(merged.modelsBySlug['gemini-4-neon-xhigh'].thinkingLevel, 100);
    assert.equal(Boolean(merged.modelsBySlug['gemini-3.5-flash-lite'].retired), false, 'config-only merge must not falsely retire GetAvailableModels-only subagent/tiered models');
    assert.equal(Boolean(merged.modelsBySlug['gemini-4-hydrogen-sonar'].retired), false);
  });

  it('extractVersionNumber anchors on vendor/family names and tracks leavingSoonSource across avail vs config merges', () => {
    assert.equal(extractVersionNumber('gemini-flash-preview-2'), 0);
    assert.equal(extractVersionNumber('Gemini Flash Preview 2'), 0);
    assert.equal(extractVersionNumber('Google Gemini 4.5 Pro'), 4.5);
    assert.equal(extractVersionNumber('Anthropic Claude Sonnet 5.5'), 5.5);
    assert.equal(extractVersionNumber('claude-opus-4-6 (High)'), 4.6);

    // "gemini-flash-preview-2" must not be misclassified as Gemini 2.x (< 4) sunsetting fast model
    const previewFastCat = parseAvailableModelsCatalog({
      response: {
        models: {
          'gemini-3.8-flash-high': {
            model: 'MODEL_PLACEHOLDER_M318',
            displayName: 'Gemini 3.8 Flash (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-flash-preview-2': {
            model: 'MODEL_PLACEHOLDER_M601',
            displayName: 'Gemini Flash Preview 2',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
        },
      },
    });
    assert.equal(previewFastCat.families.geminiFast, 'Flash Preview 2');

    // 1. clientModelConfigs (config) clears stale m.tagTitle: "Leaving Soon" when c.tagTitle is omitted or ""
    const bothParsed = parseAvailableModelsCatalog(
      {
        response: {
          models: {
            'gemini-4-neon-xhigh': {
              model: 'MODEL_PLACEHOLDER_M535',
              displayName: 'Gemini 4 Neon (XHigh)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
              tagTitle: 'Leaving Soon',
            },
            'gemini-4-argon-high': {
              model: 'MODEL_PLACEHOLDER_M417',
              displayName: 'Gemini 4 Argon (High)',
              modelProvider: 'MODEL_PROVIDER_GOOGLE',
            },
          },
        },
      },
      {
        clientModelConfigs: [
          {
            modelId: 'gemini-4-neon-xhigh',
            label: 'Gemini 4 Neon (XHigh)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M535' },
          },
          {
            modelId: 'gemini-4-argon-high',
            label: 'Gemini 4 Argon (High)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M417' },
            tagTitle: 'Leaving Soon',
          },
        ],
      }
    );
    assert.equal(bothParsed.snapshot.modelsBySlug['gemini-4-neon-xhigh'].leavingSoon, false);
    assert.equal(bothParsed.snapshot.modelsBySlug['gemini-4-neon-xhigh'].leavingSoonSource, 'config');
    assert.equal(bothParsed.snapshot.modelsBySlug['gemini-4-argon-high'].leavingSoon, true);
    assert.equal(bothParsed.snapshot.modelsBySlug['gemini-4-argon-high'].leavingSoonSource, 'config');

    // 2. Subsequent GetAvailableModels-only refresh (avail) with tagTitle: "New" or omitted never clobbers config's leavingSoon
    const availOnlyRefresh = parseAvailableModelsCatalog({
      response: {
        defaultAgentModelId: 'gemini-4-neon-xhigh',
        models: {
          'gemini-4-neon-xhigh': {
            model: 'MODEL_PLACEHOLDER_M535',
            displayName: 'Gemini 4 Neon (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            tagTitle: 'Leaving Soon',
          },
          'gemini-4-argon-high': {
            model: 'MODEL_PLACEHOLDER_M417',
            displayName: 'Gemini 4 Argon (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            tagTitle: 'New',
          },
        },
      },
    });
    assert.equal(availOnlyRefresh.snapshot.modelsBySlug['gemini-4-argon-high'].leavingSoon, false);
    assert.equal(availOnlyRefresh.snapshot.modelsBySlug['gemini-4-argon-high'].leavingSoonSource, 'avail');

    const afterAvailMerge = mergeModelCatalogSnapshots(bothParsed.snapshot, availOnlyRefresh.snapshot);
    assert.equal(afterAvailMerge.modelsBySlug['gemini-4-argon-high'].leavingSoon, true);
    assert.equal(afterAvailMerge.modelsBySlug['gemini-4-argon-high'].leavingSoonSource, 'config');
    assert.equal(afterAvailMerge.modelsBySlug['gemini-4-neon-xhigh'].leavingSoon, false);
    assert.equal(afterAvailMerge.modelsBySlug['gemini-4-neon-xhigh'].leavingSoonSource, 'config');

    // 3. Subsequent config refresh CAN clear leavingSoon on Argon
    const configClearRefresh = parseAvailableModelsCatalog(
      {},
      {
        clientModelConfigs: [
          {
            modelId: 'gemini-4-argon-high',
            label: 'Gemini 4 Argon (High)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M417' },
            tagTitle: '',
          },
        ],
      }
    );
    const afterConfigClear = mergeModelCatalogSnapshots(afterAvailMerge, configClearRefresh.snapshot);
    assert.equal(afterConfigClear.modelsBySlug['gemini-4-argon-high'].leavingSoon, false);
    assert.equal(afterConfigClear.modelsBySlug['gemini-4-argon-high'].leavingSoonSource, 'config');
  });

  it('2.42.0 Gemini Helium catalog: parses versionless gemini-helium-* (M556..M562), M669 Helium Orchestrator worker, and dual flash/pro tieredModelIds', () => {
    assert.equal(stripModelFamilySlug('gemini-helium-tiered-high'), 'gemini-helium');
    assert.equal(stripModelFamilySlug('gemini-helium-tiered-xhigh'), 'gemini-helium');
    assert.equal(cleanModelBadgeLabel('', 'gemini-helium-xhigh'), 'Gemini Helium (XHigh)');
    assert.equal(stripModelSuffixAndVendor('Gemini Helium (High)'), 'Helium');

    const parsed = parseAvailableModelsCatalog({
      response: {
        defaultAgentModelId: 'gemini-4-neon-high',
        tieredModelIds: {
          flashLite: ['gemini-3.5-flash-lite'],
          flash: ['gemini-4-hydrogen-tiered-high', 'gemini-helium-tiered-high', 'gemini-3.8-flash-tiered'],
          pro: ['gemini-helium-tiered-xhigh', 'gemini-4-hydrogen-tiered-xhigh', 'gemini-3.8-flash-tiered'],
        },
        agentModelSorts: [
          {
            groups: [
              {
                modelIds: [
                  'gemini-4-neon-high',
                  'gemini-4-neon-xhigh',
                  'gemini-4-carbon-high',
                  'gemini-helium-high',
                  'gemini-helium-xhigh',
                  'gemini-helium-medium',
                  'gemini-helium-low',
                  'gemini-4-hydrogen-high',
                  'gemini-pro-orchestrator-neon',
                ],
              },
            ],
          },
        ],
        models: {
          'gemini-4-neon-high': {
            model: 'MODEL_PLACEHOLDER_M532',
            displayName: 'Gemini Neon (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-4-neon-xhigh': {
            model: 'MODEL_PLACEHOLDER_M535',
            displayName: 'Gemini Neon (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 100,
          },
          'gemini-4-carbon-high': {
            model: 'MODEL_PLACEHOLDER_M427',
            displayName: 'Gemini Carbon (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-helium-high': {
            model: 'MODEL_PLACEHOLDER_M556',
            displayName: 'Gemini Helium (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-helium-medium': {
            model: 'MODEL_PLACEHOLDER_M557',
            displayName: 'Gemini Helium (Medium)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 2,
          },
          'gemini-helium-low': {
            model: 'MODEL_PLACEHOLDER_M558',
            displayName: 'Gemini Helium (Low)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 1,
          },
          'gemini-helium-xhigh': {
            model: 'MODEL_PLACEHOLDER_M559',
            displayName: 'Gemini Helium (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 100,
          },
          'gemini-helium-tiered-high': {
            model: 'MODEL_PLACEHOLDER_M561',
            displayName: 'Gemini Helium (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
          'gemini-helium-tiered-xhigh': {
            model: 'MODEL_PLACEHOLDER_M562',
            displayName: 'Gemini Helium (XHigh)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 100,
          },
          'gemini-flash-worker-agy': {
            model: 'MODEL_PLACEHOLDER_M669',
            displayName: 'Gemini Helium (Orchestrator)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 100,
          },
          'gemini-4-hydrogen-high': {
            model: 'MODEL_PLACEHOLDER_M525',
            displayName: 'Gemini Hydrogen (High)',
            modelProvider: 'MODEL_PROVIDER_GOOGLE',
            thinkingLevel: 3,
          },
        },
      },
    });
    assert.equal(parsed.families.geminiFlagship, 'Neon');
    assert.equal(parsed.families.geminiTopEffort, 'XHigh');
    assert.equal(parsed.families.geminiFast, 'Helium');
    assert.equal(parsed.byEnum.get('MODEL_PLACEHOLDER_M559')?.modelId, 'gemini-helium-xhigh');
    assert.equal(parsed.byEnum.get('MODEL_PLACEHOLDER_M562')?.thinkingEffort, 'XHigh');
    assert.equal(parsed.byEnum.get('MODEL_PLACEHOLDER_M669')?.label, 'Gemini Helium (Orchestrator)');
    assert.equal(parsed.byId.get('gemini-helium-xhigh')?.isFast, true);
    assert.equal(parsed.byId.get('gemini-4-neon-high')?.isFlagship, true);

    // Cold / config-only catalog without tieredModelIds still classifies Helium as fast (not flagship) and M669 as XHigh
    const coldHelium = parseAvailableModelsCatalog(
      {},
      {
        clientModelConfigs: [
          {
            modelId: 'gemini-4-neon-xhigh',
            label: 'Gemini Neon (XHigh)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M535' },
          },
          {
            modelId: 'gemini-helium-xhigh',
            label: 'Gemini Helium (XHigh)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M559' },
          },
          {
            modelId: 'gemini-flash-worker-agy',
            label: 'Gemini Helium (Orchestrator)',
            modelOrAlias: { model: 'MODEL_PLACEHOLDER_M669' },
          },
        ],
      }
    );
    assert.equal(coldHelium.families.geminiFlagship, 'Neon');
    assert.equal(coldHelium.families.geminiFast, 'Helium');
    assert.equal(coldHelium.byId.get('gemini-helium-xhigh')?.isFast, true);
    assert.equal(coldHelium.byId.get('gemini-helium-xhigh')?.isFlagship, false);
    assert.equal(coldHelium.byEnum.get('MODEL_PLACEHOLDER_M669')?.thinkingEffort, 'XHigh');
  });
});
