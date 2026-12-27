import { TokenEngine, getOverallConfig } from '@/core';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { planStyles } from '@/figma/stylePlan';
import { styleExport } from '@/figma/styleExport';
import { styleTargets } from '@/figma/styleTargets';
import { planVariables } from '@/figma/variablePlan';
import type { ThemeObject } from '@/types';
import type { ExportSummary, PreviewExport } from '@/types/AsyncMessages';
import checkIfTokenCanCreateVariable from '@/utils/checkIfTokenCanCreateVariable';
import { findMode } from '../createVariablesForThemes';
import { generateTokensToCreate } from '../generateTokensToCreate';

function summary(): ExportSummary {
  return {
    create: 0, matched: 0, rename: 0, skipped: 0, conflicts: [],
  };
}

// A read-only identity preview. Never create a collection, probe motion
// capabilities or bind a reference here. Contents are checked at execution time.
export async function previewExport({
  tokens, settings, themes, activeTheme, selectedSets, selectedThemes, serverValues,
}: PreviewExport) {
  const styles = summary();
  const variables = summary();
  const active = themes.filter(({ id }) => Object.values(activeTheme).includes(id));
  const selected: ThemeObject[] = selectedSets
    ? selectedSets.filter(({ status }) => status === TokenSetStatus.ENABLED)
      .map(({ set, status }) => ({ id: set, name: set, selectedTokenSets: { [set]: status } }))
    : themes.filter(({ id }) => selectedThemes.includes(id));
  const overallConfig = selectedSets ? Object.fromEntries(selectedSets.map(({ set, status }) => [set, status]))
    : getOverallConfig(themes, selectedThemes);
  const engine = new TokenEngine();
  const rename = settings.renameExistingStylesAndVariables;
  const destinations = new Set<string>();
  const styleGroups = selectedSets ? [undefined] : selected;
  for (const theme of styleGroups) {
    const { targets } = styleExport(tokens, {
      usedSets: theme?.selectedTokenSets ?? overallConfig, overallConfig, serverValues,
    }, settings, engine);
    const {
      colorTokens, textTokens, effectTokens, ignoredPaths,
    } = styleTargets(targets, settings, active, theme);
    styles.skipped += ignoredPaths;
    const kinds = [
      ['paint', colorTokens, figma.getLocalPaintStyles()],
      ['text', textTokens, figma.getLocalTextStyles()],
      ['effect', effectTokens, figma.getLocalEffectStyles()],
    ] as const;
    for (const [kind, desired, actual] of kinds) {
      const operations = planStyles(desired, actual, { shouldCreate: true, shouldRename: rename });
      for (const op of operations) {
        const key = JSON.stringify([kind, op.styleId ?? op.path]);
        if (op.tokens.length > 1 || destinations.has(key)) styles.conflicts.push(op.path);
        if (!destinations.has(key)) {
          destinations.add(key);
          if (op.action === 'create' || op.action === 'rename') styles[op.action] += 1;
          else styles.matched += 1;
        }
      }
    }
  }

  if (settings.variablesBoolean || settings.variablesColor || settings.variablesMotion || settings.variablesNumber || settings.variablesString) {
    const collections = figma.variables.getLocalVariableCollections();
    const actual = figma.variables.getLocalVariables();
    const seen = new Map<string, string>();
    for (const theme of selected) {
      const { collection } = findMode(theme, collections);
      const collectionId = collection?.id ?? JSON.stringify([theme.group ?? theme.name]);
      const parent = (collection as unknown as ExtendedVariableCollection | undefined)?.parentVariableCollectionId;
      const candidates = actual.filter((item) => item.variableCollectionId === collectionId || item.variableCollectionId === parent);
      const { tokensToCreate } = generateTokensToCreate({ tokens, theme, overallConfig });
      const desired = tokensToCreate.filter((item) => checkIfTokenCanCreateVariable(item, settings)).map(({ name }) => ({
        path: name.split('.').join('/'), variableId: theme.$figmaVariableReferences?.[name],
      }));
      const operations = planVariables(desired, candidates, { collectionId, extended: !!parent, rename });
      for (const op of operations) {
        const key = JSON.stringify([collectionId, op.variable?.id ?? op.path]);
        if (op.action === 'skip') variables.skipped += 1;
        else if (seen.has(key)) {
          if (seen.get(key) !== op.path) variables.conflicts.push(op.path);
        } else {
          seen.set(key, op.path);
          if (op.action === 'create' || op.action === 'rename') variables[op.action] += 1;
          else variables.matched += 1;
        }
      }
    }
  }
  return { styles, variables };
}
