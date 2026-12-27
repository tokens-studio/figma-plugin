import { nodeUpdates } from '@/figma/nodeUpdates';
import { documentSettings } from '@/core/formats/document';
import { documentReceiver } from '@/protocol/documentUpdates';

import { updateLocalTokensData } from '@/utils/figma';
import { updateNodes } from '../updateNodes';
import { defaultNodeManager } from '../NodeManager';
import { swapStyles } from './swapStyles';
import { swapFigmaModes } from './swapFigmaModes';
import { getThemeReferences } from './getThemeReferences';
import { defaultTokenValueRetriever } from '../TokenValueRetriever';
import { TokenFormatOptions } from '../TokenFormatStoreClass';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import updateStyles from '../updateStyles';

const updateBindings = nodeUpdates();

export const update = documentReceiver(async (msg, affected) => {
  let nodes = 0;
  if (msg.tokenValues && msg.updatedAt) {
    await updateLocalTokensData({
      tokens: msg.tokenValues,
      ...documentSettings(msg),
      themes: msg.themes,
      compressedTokens: msg.compressedTokens,
      compressedThemes: msg.compressedThemes,
      activeTheme: msg.activeTheme,
      usedTokenSets: msg.usedTokenSet,
      updatedAt: msg.updatedAt,
      checkForChanges: msg.checkForChanges ?? false,
      collapsedTokenSets: msg.collapsedTokenSets,
      tokenFormat: msg.tokenFormat || TokenFormatOptions.Legacy,
      storageProvider: msg.storageProvider,
      storageSize: msg.storageSize,
    });
  }
  if (msg.tokens) {
    const {
      figmaVariableReferences, figmaStyleReferences, stylePathPrefix,
    } = await getThemeReferences(msg.settings.prefixStylesWithThemeName);
    defaultTokenValueRetriever.initiate({
      tokens: msg.tokens,
      variableReferences: figmaVariableReferences,
      styleReferences: figmaStyleReferences,
      stylePathPrefix,
      ignoreFirstPartForStyles: msg.settings.ignoreFirstPartForStyles,
      createStylesWithVariableReferences: msg.settings.createStylesWithVariableReferences,
      applyVariablesStylesOrRawValue: msg.settings.applyVariablesStylesOrRawValue,
    });

    // If the user has shouldUpdateStyles enabled, we need to upate styles (last used settings will be used, and we're using active themes)
    if (msg.settings.shouldUpdateStyles) {
      await updateStyles(msg.tokens, msg.settings, false);
    }

    const allWithData = await defaultNodeManager.findBaseNodesWithData({
      updateMode: msg.settings.updateMode,
    });

    nodes = await updateBindings(allWithData, affected, (batch) => updateNodes(batch, String(msg.settings.baseFontSize || 16)));
    const shouldApplyStyles = msg.settings.applyVariablesStylesOrRawValue === ApplyVariablesStylesOrRawValues.VARIABLES_STYLES;
    if (msg.activeTheme && msg.themes && msg.settings.shouldSwapStyles && shouldApplyStyles) {
      await swapStyles(msg.activeTheme, msg.themes, msg.settings.updateMode);
    }

    // Switch Figma's native theme mode when themes are switched
    if (msg.activeTheme && msg.themes && msg.settings.shouldSwapFigmaModes) {
      await swapFigmaModes(msg.activeTheme, msg.themes, msg.settings.updateMode);
    }
  }

  return { nodes };
});
