import { useDispatch, useSelector, useStore } from 'react-redux';
import { useCallback, useMemo, useContext } from 'react';
import { AnyTokenList, SingleToken, TokenToRename } from '@/types/tokens';
import stringifyTokens from '@/utils/stringifyTokens';
import formatTokens from '@/utils/formatTokens';
import {
  getEnabledTokenSets, getOverallConfig, mergeTokenGroups, mergeServerResolvedTokens,
} from '@/utils/tokenHelpers';
import useConfirm from '../hooks/useConfirm';
import { Properties } from '@/constants/Properties';
import { track } from '@/utils/analytics';
import { checkIfAlias, getAliasValue } from '@/utils/alias';
import {
  activeTokenSetSelector,
  storeTokenIdInJsonEditorSelector,
  inspectStateSelector,
  settingsStateSelector,
  tokensSelector,
  uiStateSelector,
  updateModeSelector,
  themesListSelector,
  storageTypeSelector,
  isTokensStudioSyncSelector,
} from '@/selectors';
import { describeStudioSyncError, withStudioAuth } from '@/app/store/providers/tokens-studio/studioAuth';
import { fetchServerResolvedTokensPerTheme } from '@/utils/tokensStudio/fetchServerResolvedTokensPerTheme';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { isEqual } from '@/utils/isEqual';
import { UpdateMode } from '@/constants/UpdateMode';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { NodeInfo } from '@/types/NodeInfo';
import { TokensContext } from '@/context';
import { Dispatch, RootState } from '../store';
import { DeleteTokenPayload } from '@/types/payloads';
import { notifyToUI } from '@/plugin/notifiers';
import { UpdateTokenVariablePayload } from '@/types/payloads/UpdateTokenVariablePayload';
import { wrapTransaction } from '@/profiling/transaction';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { defaultTokenResolver } from '@/utils/TokenResolver';
import { getFormat } from '@/plugin/TokenFormatStoreClass';
import { ExportTokenSet } from '@/types/ExportTokenSet';

type ConfirmResult = ('textStyles' | 'colorStyles' | 'effectStyles' | string)[] | string;

type GetFormattedTokensOptions = {
  includeAllTokens: boolean;
  includeParent: boolean;
  expandTypography: boolean;
  expandShadow: boolean;
  expandComposition: boolean;
  expandBorder: boolean;
};

type RemoveTokensByValueData = { property: Properties; nodes: NodeInfo[] }[];

let lastUsedRenameOption: UpdateMode = UpdateMode.SELECTION;

export type TokensToRenamePayload = {
  oldName: string;
  newName: string;
};

export default function useTokens() {
  const dispatch = useDispatch<Dispatch>();
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const updateMode = useSelector(updateModeSelector);
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const storageType = useSelector(storageTypeSelector);
  const rawSettings = useSelector(settingsStateSelector, isEqual);
  const isTokensStudioSync = useSelector(isTokensStudioSyncSelector);
  // Tokens Studio sync doesn't support extended collections, so the persisted
  // setting is overridden while Studio is active. Other providers get it as-is.
  const settings = useMemo(
    () => (isTokensStudioSync && rawSettings.exportExtendedCollections
      ? { ...rawSettings, exportExtendedCollections: false }
      : rawSettings),
    [rawSettings, isTokensStudioSync],
  );
  const storeTokenIdInJsonEditor = useSelector(storeTokenIdInJsonEditorSelector);
  const { confirm } = useConfirm<ConfirmResult>();
  const store = useStore<RootState>();
  const tokensContext = useContext(TokensContext);
  const shouldConfirm = useMemo(() => updateMode === UpdateMode.DOCUMENT, [updateMode]);
  const VALID_TOKEN_TYPES = [
    TokenTypes.DIMENSION,
    TokenTypes.BORDER_RADIUS,
    TokenTypes.BORDER,
    TokenTypes.BORDER_WIDTH,
    TokenTypes.SPACING,
  ];
  const tokenFormat = getFormat();

  // Helper function to detect if a token value is a gradient
  const isGradientValue = useCallback((value: any): boolean => {
    if (typeof value !== 'string') return false;
    return value.startsWith('linear-gradient')
      || value.startsWith('radial-gradient')
      || value.startsWith('conic-gradient');
  }, []);

  // Gets value of token
  const getTokenValue = useCallback(
    (name: string, resolved: AnyTokenList) => resolved.find((t) => t.name === name),
    [],
  );

  // Returns resolved value of a specific token
  const isAlias = useCallback(
    (token: SingleToken, resolvedTokens: AnyTokenList) => checkIfAlias(token, resolvedTokens),
    [],
  );

  // Returns formatted tokens for style dictionary
  const getFormattedTokens = useCallback(
    (opts: GetFormattedTokensOptions) => {
      const {
        includeAllTokens = false,
        includeParent = true,
        expandTypography = false,
        expandShadow = false,
        expandComposition = false,
        expandBorder = false,
      } = opts;
      const tokenSets = includeAllTokens ? Object.keys(tokens) : [activeTokenSet];
      return formatTokens({
        tokens,
        tokenSets,
        resolvedTokens: tokensContext.resolvedTokens,
        includeAllTokens,
        includeParent,
        expandTypography,
        expandShadow,
        expandComposition,
        expandBorder,
        storeTokenIdInJsonEditor,
      });
    },
    // Adding tokenFormat as a dependency to cause a change when format changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tokens, activeTokenSet, storeTokenIdInJsonEditor, tokensContext.resolvedTokens, tokenFormat],
  );

  // Returns stringified tokens for the JSON editor
  const getStringTokens = useCallback(
    () => stringifyTokens(tokens, activeTokenSet, storeTokenIdInJsonEditor),
    // Adding tokenFormat as a dependency to cause a change when format changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tokens, activeTokenSet, storeTokenIdInJsonEditor, tokenFormat],
  );

  // handles updating JSON
  const handleJSONUpdate = useCallback(
    (newTokens: string) => {
      track('Update JSON');
      dispatch.tokenState.setJSONData(newTokens);
      // @ts-ignore
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: settings.updateOnChange });
    },
    [dispatch.tokenState, settings.updateOnChange],
  );

  // Handles the update operation
  const handleUpdate = useCallback(() => {
    track('Update Tokens');
    if (shouldConfirm) {
      confirm({
        text: 'Are you sure?',
        description:
          'You are about to run a document wide update. This operation can take more than 30 minutes on very large documents.',
      }).then((result) => {
        if (result && result.result) {
          // @ts-ignore
          dispatch.tokenState.updateDocument();
        }
      });
    } else {
      // @ts-ignore
      dispatch.tokenState.updateDocument();
    }
  }, [confirm, dispatch.tokenState, shouldConfirm]);

  // Calls Figma asking for all local text- and color styles
  const pullStyles = useCallback(async () => {
    const userDecision = await confirm({
      text: 'Import styles',
      description: 'Which styles should be imported?',
      confirmAction: 'Import',
      choices: [
        { key: 'colorStyles', label: 'Color', enabled: true },
        { key: 'textStyles', label: 'Text', enabled: true },
        { key: 'effectStyles', label: 'Shadows', enabled: true },
      ],
    });

    if (userDecision && Array.isArray(userDecision.data) && userDecision.data.length) {
      track('Import styles', {
        textStyles: userDecision.data.includes('textStyles'),
        colorStyles: userDecision.data.includes('colorStyles'),
        effectStyles: userDecision.data.includes('effectStyles'),
      });

      AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.PULL_STYLES,
        styleTypes: {
          textStyles: userDecision.data.includes('textStyles'),
          colorStyles: userDecision.data.includes('colorStyles'),
          effectStyles: userDecision.data.includes('effectStyles'),
        },
      });
    }
  }, [confirm]);

  const removeTokensByValue = useCallback((data: RemoveTokensByValueData) => {
    track('removeTokensByValue', { count: data.length });

    AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE,
      tokensToRemove: data,
    });
  }, []);

  const handleRemap = useCallback(
    async (type: Properties | TokenTypes, name: string, newTokenName: string, resolvedTokens: SingleToken[]) => {
      track('remapToken', { fromInspect: true });

      wrapTransaction({ name: 'remapToken' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.REMAP_TOKENS,
        category: type,
        oldName: name,
        newName: newTokenName,
        updateMode: UpdateMode.SELECTION,
        tokens: resolvedTokens,
        settings,
      }));
    },
    [settings],
  );

  const handleBulkRemap = useCallback(
    async (newName: string, oldName: string, bulkUpdateMode = UpdateMode.SELECTION, useRegex = false) => {
      track('bulkRemapToken', { fromInspect: true });

      wrapTransaction({ name: 'bulkRemapToken' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.BULK_REMAP_TOKENS,
        oldName,
        newName,
        updateMode: bulkUpdateMode,
        useRegex,
      }));
    },
    [],
  );

  // Calls Figma with an old name and new name and asks it to update all tokens that use the old name
  const remapToken = useCallback(
    async (oldName: string, newName: string, remapUpdateMode?: UpdateMode) => {
      track('remapToken', { fromRename: true });

      wrapTransaction({ name: 'remapToken' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.REMAP_TOKENS,
        oldName,
        newName,
        updateMode: remapUpdateMode || settings.updateMode,
      }));
    },
    [settings.updateMode],
  );

  const remapTokensInGroup = useCallback(
    async ({
      oldGroupName,
      newGroupName,
      type,
      tokensToRename,
    }: {
      oldGroupName: string;
      newGroupName: string;
      type: string;
      tokensToRename: TokenToRename[];
    }) => {
      // TODO: Move all of this logic to individual files, this hook is already way too overloaded
      const confirmData = await confirm({
        text: `Remap all tokens that use tokens in ${oldGroupName} group?`,
        description: 'This will change all layers that used the old token name. This could take a while.',
        choices: [
          {
            key: UpdateMode.SELECTION,
            label: 'Selection',
            unique: true,
            enabled: UpdateMode.SELECTION === lastUsedRenameOption,
          },
          {
            key: UpdateMode.PAGE,
            label: 'Page',
            unique: true,
            enabled: UpdateMode.PAGE === lastUsedRenameOption,
          },
          {
            key: UpdateMode.DOCUMENT,
            label: 'Document',
            unique: true,
            enabled: UpdateMode.DOCUMENT === lastUsedRenameOption,
          },
          {
            key: 'rename-variable-token-group',
            label: 'Rename variables',
          },
          {
            key: 'rename-style-token-group',
            label: 'Rename styles',
          },
        ],
      });
      if (confirmData && confirmData.result) {
        if (
          Array.isArray(confirmData.data)
          && confirmData.data.some((data: string) => [UpdateMode.DOCUMENT, UpdateMode.PAGE, UpdateMode.SELECTION].includes(data as UpdateMode))
        ) {
          await Promise.all(
            tokensToRename.map((tokenToRename) => handleBulkRemap(tokenToRename.newName, tokenToRename.oldName, confirmData.data[0] as UpdateMode)),
          );
          lastUsedRenameOption = confirmData.data[0] as UpdateMode;
        }
        if (confirmData.data.includes('rename-variable-token-group')) {
          track('renameVariablesInTokenGroup', { newGroupName, oldGroupName });
          const tokensInParent = tokens[activeTokenSet] ?? [];
          const tokensToRename: TokenToRename[] = [];
          tokensInParent.map((token) => {
            if (token.name.startsWith(oldGroupName) && token.type === type) {
              tokensToRename.push({
                oldName: token.name,
                newName: token.name.replace(`${oldGroupName}`, `${newGroupName}`),
              });
            }
            return token;
          }) as AnyTokenList;

          const result = await AsyncMessageChannel.ReactInstance.message({
            type: AsyncMessageTypes.RENAME_VARIABLES,
            tokens: tokensToRename,
          });
          dispatch.tokenState.renameVariableIdsToTheme(result.renameVariableToken);
        }

        if (confirmData.data.includes('rename-style-token-group')) {
          track('renameStylesInTokenGroup', { newGroupName, oldGroupName });
          const tokensInParent = tokens[activeTokenSet] ?? [];
          const tokensToRename = tokensInParent
            .filter((token) => token.name.startsWith(oldGroupName) && token.type === type)
            .map((filteredToken) => ({
              oldName: filteredToken.name,
              newName: filteredToken.name.replace(oldGroupName, newGroupName),
            }));

          const renameStylesResult = await AsyncMessageChannel.ReactInstance.message({
            type: AsyncMessageTypes.RENAME_STYLES,
            tokensToRename,
            parent: activeTokenSet,
            settings,
          });
          dispatch.tokenState.renameStyleIdsToCurrentTheme(renameStylesResult.styleIds, tokensToRename);
        }
      }
    },
    [activeTokenSet, tokens, confirm, handleBulkRemap, dispatch.tokenState, settings],
  );

  const serverResolvedTokens = useSelector((state: RootState) => state.tokenState.serverResolvedTokens);
  const serverResolverContext = useSelector((state: RootState) => state.tokenState.serverResolverContext);

  // Asks user which styles to create, then calls Figma with all tokens to create styles
  const createStylesFromSelectedTokenSets = useCallback(
    async (selectedSets: ExportTokenSet[]) => {
      const shouldCreateStyles = (settings.stylesTypography || settings.stylesColor || settings.stylesGradient || settings.stylesEffect) && selectedSets.length > 0;
      if (!shouldCreateStyles) return;

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATE_STYLES,
        isInfinite: true,
      });

      const enabledTokenSets = selectedSets
        .filter((set) => set.status === TokenSetStatus.ENABLED)
        .map((tokenSet) => tokenSet.set);

      if (enabledTokenSets.length === 0) {
        notifyToUI('No styles created. Make sure token sets are active.', { error: true });
        return;
      }

      const selectedSetsMap = selectedSets.reduce((acc, set) => {
        acc[set.set] = set.status;
        return acc;
      }, {});

      const tokensToResolve = mergeTokenGroups(tokens, selectedSetsMap);

      const resolved = mergeServerResolvedTokens(
        defaultTokenResolver.setTokens(tokensToResolve),
        serverResolvedTokens,
      );
      const withoutSourceTokens = resolved.filter(
        (token) => !token.internal__Parent || enabledTokenSets.includes(token.internal__Parent), // filter out SOURCE tokens
      );

      const tokensToCreate = withoutSourceTokens.reduce((acc: SingleToken[], curr) => {
        const isGradient = curr.type === TokenTypes.GRADIENT || (curr.type === TokenTypes.COLOR && isGradientValue(curr.value));

        const shouldCreate = [
          settings.stylesTypography && curr.type === TokenTypes.TYPOGRAPHY,
          settings.stylesColor && curr.type === TokenTypes.COLOR && !isGradient,
          settings.stylesGradient && isGradient,
          settings.stylesEffect && curr.type === TokenTypes.BOX_SHADOW,
        ].some((isEnabled) => isEnabled);
        if (shouldCreate) {
          acc.push(curr);
        }
        return acc;
      }, []);

      await wrapTransaction({ name: 'createStyles' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.CREATE_STYLES,
        tokens: tokensToCreate,
        sourceTokens: resolved,
        settings,
      }));

      track('createStyles', {
        type: 'sets',
        textStyles: settings.stylesTypography,
        colorStyles: settings.stylesColor,
        effectStyles: settings.stylesEffect,
        setCount: selectedSets.length,
        totalStyles: tokensToCreate.length,
        removeStylesAndVariablesWithoutConnection: settings.removeStylesAndVariablesWithoutConnection,
        renameExistingStylesAndVariables: settings.renameExistingStylesAndVariables,
        ignoreFirstPartForStyles: settings.ignoreFirstPartForStyles,
        prefixStylesWithThemeName: settings.prefixStylesWithThemeName,
        createStylesWithVariableReferences: settings.createStylesWithVariableReferences,
      });

      dispatch.uiState.completeJob(BackgroundJobs.UI_CREATE_STYLES);
    },
    [tokens, settings, dispatch.uiState, serverResolvedTokens],
  );

  const createStylesFromSelectedThemes = useCallback(
    async (selectedThemes: string[]) => {
      const shouldCreateStyles = (settings.stylesTypography || settings.stylesColor || settings.stylesGradient || settings.stylesEffect) && selectedThemes.length > 0;
      if (!shouldCreateStyles) return;

      // Without Studio's values the styles would get values the plugin computed, which can be wrong.
      if (isTokensStudioSync && !serverResolvedTokens) {
        notifyToUI('No styles were exported to Figma, because the values from Tokens Studio are not loaded. Pull from Tokens Studio, then export again.', { error: true });
        return;
      }

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATE_STYLES,
        isInfinite: true,
      });

      let totalTokensToCreate = 0;
      // Iterate over all given selectedThemes, and combine the selectedTokenSets.
      const overallConfig = getOverallConfig(themes, selectedThemes);

      const allStyleIds: Record<string, string[]> = {};

      const allExistingStyleReferences: string[] = themes.reduce((acc, theme) => {
        if (theme.$figmaStyleReferences) {
          Object.keys(theme.$figmaStyleReferences).forEach((key) => {
            if (theme.$figmaStyleReferences && theme.$figmaStyleReferences[key]) {
              acc.push(theme.$figmaStyleReferences[key]);
            }
          });
        }
        return acc;
      }, [] as string[]);

      let stylesAssigned = false;
      try {
        for (const themeId of selectedThemes) {
          const selectedTheme = themes.find((theme) => theme.id === themeId);

          if (selectedTheme) {
            const selectedSets = selectedTheme.selectedTokenSets;
            const enabledTokenSets = getEnabledTokenSets(selectedSets);

            if (enabledTokenSets.length > 0) {
              const tokensToResolve = mergeTokenGroups(tokens, selectedSets, overallConfig);
              const allTokens = mergeServerResolvedTokens(
                defaultTokenResolver.setTokens(tokensToResolve),
                serverResolvedTokens,
              );

              const tokensFromEnabledSets = allTokens.filter(
                (token) => !token.internal__Parent || enabledTokenSets.includes(token.internal__Parent), // only use enabled sets
              );

              const tokensToCreate = tokensFromEnabledSets.reduce((acc: SingleToken[], curr) => {
                const isGradient = curr.type === TokenTypes.GRADIENT || (curr.type === TokenTypes.COLOR && isGradientValue(curr.value));

                const shouldCreate = [
                  settings.stylesTypography && curr.type === TokenTypes.TYPOGRAPHY,
                  settings.stylesColor && curr.type === TokenTypes.COLOR && !isGradient,
                  settings.stylesGradient && isGradient,
                  settings.stylesEffect && curr.type === TokenTypes.BOX_SHADOW,
                ].some((isEnabled) => isEnabled);
                if (shouldCreate && !acc.find((token) => curr.name === token.name)) {
                  acc.push(curr);
                }

                return acc;
              }, []);

              totalTokensToCreate += tokensToCreate.length;

              const createStylesResult = await wrapTransaction({ name: 'createStyles' }, async () => AsyncMessageChannel.ReactInstance.message({
                type: AsyncMessageTypes.CREATE_STYLES,
                tokens: tokensToCreate,
                sourceTokens: allTokens,
                settings,
                selectedTheme,
              }));

              Object.assign(allStyleIds, createStylesResult.styleIds);

              dispatch.tokenState.assignStyleIdsToCurrentTheme({ styleIds: createStylesResult.styleIds, tokens: tokensToCreate, selectedThemes });
              stylesAssigned = true;
            } else {
              notifyToUI(`No styles created for theme: ${selectedTheme.name}. Make sure some sets are enabled.`, { error: true });
            }
          }
        }
      } finally {
        // A theme can receive references from any iteration, so push every selected theme.
        if (stylesAssigned) {
          await dispatch.tokenState.pushThemesToStudio(selectedThemes);
        }
      }

      track('createStyles', {
        type: 'themes',
        textStyles: settings.stylesTypography,
        colorStyles: settings.stylesColor,
        effectStyles: settings.stylesEffect,
        themesCount: selectedThemes.length,
        totalTokens: totalTokensToCreate,
        removeStylesAndVariablesWithoutConnection: settings.removeStylesAndVariablesWithoutConnection,
        renameExistingStylesAndVariables: settings.renameExistingStylesAndVariables,
        ignoreFirstPartForStyles: settings.ignoreFirstPartForStyles,
        prefixStylesWithThemeName: settings.prefixStylesWithThemeName,
        createStylesWithVariableReferences: settings.createStylesWithVariableReferences,
      });
      // Remove styles that aren't in the theme or in the exposed token object
      if (settings.removeStylesAndVariablesWithoutConnection) {
        const uniqueMergedStyleIds: string[] = Array.from(new Set([
          ...Object.values(allExistingStyleReferences).flat(),
          ...Object.values(allStyleIds).flat(),
        ]));
        const { countOfRemovedStyles } = await AsyncMessageChannel.ReactInstance.message({
          type: AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION,
          usedStyleIds: uniqueMergedStyleIds,
        });
        if (countOfRemovedStyles > 0) {
          notifyToUI(`${countOfRemovedStyles} styles removed`);
        }
      }

      dispatch.uiState.completeJob(BackgroundJobs.UI_CREATE_STYLES);
    },
    [dispatch.tokenState, tokens, settings, themes, dispatch.uiState, serverResolvedTokens, isTokensStudioSync],
  );

  const renameStylesFromTokens = useCallback(
    async (tokensToRename: TokensToRenamePayload[], parent: string) => {
      track('renameStyles', { tokensToRename, parent });

      const renameStylesResult = await AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.RENAME_STYLES,
        tokensToRename,
        parent,
        settings,
      });
      dispatch.tokenState.renameStyleIdsToCurrentTheme(renameStylesResult.styleIds, tokensToRename);
    },
    [settings, dispatch.tokenState],
  );

  const removeStylesFromTokens = useCallback(
    async (token: DeleteTokenPayload) => {
      track('removeStyles', token);

      const removeStylesResult = await AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.REMOVE_STYLES,
        token,
        settings,
      });
      dispatch.tokenState.removeStyleIdsFromThemes(removeStylesResult.styleIds);
    },
    [settings, dispatch.tokenState],
  );

  const setNoneValuesOnNode = useCallback(
    (resolvedTokens: SingleToken[]) => {
      const uiState = uiStateSelector(store.getState());
      const inspectState = inspectStateSelector(store.getState());
      const tokensToSet = uiState.selectionValues
        .filter((v) => inspectState.selectedTokens.includes(`${v.category}-${v.value}`))
        .map((v) => ({ nodes: v.nodes, property: v.type })) as {
        property: Properties;
        nodes: NodeInfo[];
      }[];

      track('setNoneValuesOnNode', tokensToSet);

      AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.SET_NONE_VALUES_ON_NODE,
        tokensToSet,
        tokens: resolvedTokens,
      });
    },
    [store],
  );

  const filterMultiValueTokens = useCallback(() => {
    const tempTokens = Object.entries(tokens).reduce((tempTokens, [tokenSetKey, tokenList]) => {
      const filteredTokenList = tokenList.reduce((acc, tokenItem) => {
        const resolvedValue = getAliasValue(tokenItem, tokensContext.resolvedTokens) || '';
        // If extension data exists, it is likely that the token is a complex token containing color modifier data, etc
        // in which case we collapse the value as it cannot be used as a variable
        if ((tokenItem.$extensions || {})['studio.tokens'] && typeof resolvedValue === 'string') {
          // We don't want to change the actual value as this could cause unintended side effects
          tokenItem = { ...tokenItem };
          tokenItem.value = resolvedValue;
        }
        if (typeof tokenItem.value === 'string' && VALID_TOKEN_TYPES.includes(tokenItem.type)) {
          if (resolvedValue.toString().trim().includes(' ')) {
            return acc;
          }
        }
        acc.push(tokenItem);
        return acc;
      }, [] as AnyTokenList);
      tempTokens[tokenSetKey] = filteredTokenList;
      return tempTokens;
    }, {} as Record<string, AnyTokenList>);

    return tempTokens;
  }, [tokens]);

  const createVariables = useCallback(async () => {
    dispatch.uiState.startJob({
      name: BackgroundJobs.UI_CREATEVARIABLES,
      isInfinite: true,
    });
    const multiValueFilteredTokens = filterMultiValueTokens();
    const createVariableResult = await wrapTransaction(
      {
        name: 'createVariables',
        statExtractor: async (result, transaction) => {
          const data = await result;
          if (data) {
            transaction.setMeasurement('variables', data.totalVariables, '');
          }
        },
      },
      async () => await AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.CREATE_LOCAL_VARIABLES,
        tokens: multiValueFilteredTokens,
        settings,
        // No selectedThemes here → the plugin no-ops, so a per-theme delta is
        // unnecessary and we skip the server round-trip.
        serverResolvedTokens: null,
      }),
    );
    dispatch.tokenState.assignVariableIdsToTheme(createVariableResult.variableIds);
    dispatch.uiState.completeJob(BackgroundJobs.UI_CREATEVARIABLES);
  }, [dispatch.tokenState, dispatch.uiState, tokens, settings]);

  const createVariablesFromSets = useCallback(
    async (selectedSets: ExportTokenSet[]) => {
      const shouldCreateVariables = (settings.variablesBoolean
        || settings.variablesColor
        || settings.variablesNumber
        || settings.variablesString
        || settings.variablesMotion)
        && selectedSets.length > 0;
      if (!shouldCreateVariables) return;

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATEVARIABLES,
        isInfinite: true,
      });
      await wrapTransaction(
        {
          name: 'createVariables',
          statExtractor: async (result, transaction) => {
            const data = await result;
            if (data) {
              track('createVariables', {
                type: 'sets',
                totalVariables: data.totalVariables,
                setCount: selectedSets.length,
                variablesColor: settings.variablesColor,
                variablesNumber: settings.variablesNumber,
                variablesString: settings.variablesString,
                variablesBoolean: settings.variablesBoolean,
                removeStylesAndVariablesWithoutConnection: settings.removeStylesAndVariablesWithoutConnection,
                renameExistingStylesAndVariables: settings.renameExistingStylesAndVariables,
              });
              transaction.setMeasurement('variables', data.totalVariables, '');
            }
          },
        },
        async () => await AsyncMessageChannel.ReactInstance.message({
          type: AsyncMessageTypes.CREATE_LOCAL_VARIABLES_WITHOUT_MODES,
          tokens,
          settings,
          selectedSets,
          // No theme dimension here — each set becomes its own single-mode
          // collection. The Redux server-resolved delta is scoped to the
          // currently active theme, so applying it here would leak active-
          // theme values into unrelated sets. Local resolution is the source
          // of truth for per-set exports.
          serverResolvedTokens: null,
        }),
      );
      dispatch.uiState.completeJob(BackgroundJobs.UI_CREATEVARIABLES);
      Promise.resolve();
    },
    [dispatch.uiState, tokens, settings],
  );

  // Resolves to false when the export had to stop, so the caller doesn't go on to create styles.
  const createVariablesFromThemes = useCallback(
    async (selectedThemes: string[]): Promise<boolean> => {
      const shouldCreateVariables = (settings.variablesBoolean
        || settings.variablesColor
        || settings.variablesNumber
        || settings.variablesString
        || settings.variablesMotion)
        && selectedThemes.length > 0;
      if (!shouldCreateVariables) return true;

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATEVARIABLES,
        isInfinite: true,
      });

      try {
        // For Tokens Studio OAuth projects, fetch the server-resolved delta
        // ONCE PER SELECTED THEME so each mode gets the correct values. The
        // Redux `serverResolvedTokens` is a single flat map built for the
        // currently active theme — using it for every mode clobbers each mode
        // with the active theme's values.
        //
        // Snapshot the resolver context up front so an in-flight project
        // switch can't cause us to dispatch A's deltas against B's Redux.
        const snapshotContext = serverResolverContext;
        let perThemeServerResolvedTokens: Record<string, Record<string, string>> | null = null;
        if (storageType.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
          if (!snapshotContext) {
            notifyToUI('Nothing was exported to Figma. Pull from Tokens Studio, then export again.', { error: true });
            return false;
          }
          const selectedThemeObjects = themes.filter((t) => selectedThemes.includes(t.id));
          try {
            perThemeServerResolvedTokens = await withStudioAuth((authToken) => fetchServerResolvedTokensPerTheme(
              selectedThemeObjects,
              {
                apiBaseUrl: snapshotContext.apiBaseUrl,
                projectId: snapshotContext.projectId,
                changeSetId: snapshotContext.changeSetId,
                authToken,
              },
            ));
          } catch (error) {
            // Never fall back to the plugin's own resolver here: a value it can't compute
            // is not written, and the variable keeps Figma's default (0 or white).
            console.error('Failed to resolve tokens in Tokens Studio for the export:', error);
            const { header, message } = describeStudioSyncError(error);
            notifyToUI(`Nothing was exported to Figma. ${header}. ${message}`, { error: true });
            return false;
          }
          // Bail out of the write if the user switched project/change-set
          // mid-fetch — our snapshot no longer describes current state. Read
          // the LIVE context from the store (not the closure-captured
          // `serverResolverContext`, which is frozen to the snapshot value
          // and can never detect an in-flight switch).
          const liveContext = store.getState().tokenState.serverResolverContext;
          if (
            liveContext?.projectId !== snapshotContext.projectId
            || liveContext?.changeSetId !== snapshotContext.changeSetId
            || liveContext?.apiBaseUrl !== snapshotContext.apiBaseUrl
          ) {
            return false;
          }
        }

        const createVariableResult = await wrapTransaction(
          {
            name: 'createVariables',
            statExtractor: async (result, transaction) => {
              const data = await result;
              if (data) {
                track('createVariables', {
                  type: 'themes',
                  totalVariables: data.totalVariables,
                  themeCount: selectedThemes.length,
                  variablesColor: settings.variablesColor,
                  variablesNumber: settings.variablesNumber,
                  variablesString: settings.variablesString,
                  variablesBoolean: settings.variablesBoolean,
                  removeStylesAndVariablesWithoutConnection: settings.removeStylesAndVariablesWithoutConnection,
                  renameExistingStylesAndVariables: settings.renameExistingStylesAndVariables,
                });
                transaction.setMeasurement('variables', data.totalVariables, '');
              }
            },
          },
          async () => await AsyncMessageChannel.ReactInstance.message({
            type: AsyncMessageTypes.CREATE_LOCAL_VARIABLES,
            tokens,
            settings,
            selectedThemes,
            serverResolvedTokens: perThemeServerResolvedTokens,
          }),
        );
        dispatch.tokenState.assignVariableIdsToTheme(createVariableResult.variableIds);
        return true;
      } finally {
        // Always tear down the spinner — otherwise a thrown fetch/dispatch
        // leaves the infinite UI_CREATEVARIABLES job stuck forever.
        dispatch.uiState.completeJob(BackgroundJobs.UI_CREATEVARIABLES);
      }
    },
    [dispatch.tokenState, dispatch.uiState, tokens, settings, storageType, serverResolverContext, themes, store],
  );

  const renameVariablesFromToken = useCallback(
    async ({ oldName, newName }: TokenToRename) => {
      track('renameVariables', { oldName, newName });

      const result = await wrapTransaction({ name: 'renameVariables' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.RENAME_VARIABLES,
        tokens: [
          {
            oldName,
            newName,
          },
        ],
      }));

      dispatch.tokenState.renameVariableIdsToTheme(result.renameVariableToken);
    },
    [dispatch.tokenState],
  );

  const removeVariablesFromToken = useCallback(
    async (tokenName: string) => {
      track('removeVariables', { tokenName });

      const { themes: tokenStateThemes } = store.getState().tokenState;
      const variableKeys = tokenStateThemes.reduce<string[]>((acc, theme) => {
        const key = theme.$figmaVariableReferences?.[tokenName];
        if (key && !acc.includes(key)) {
          acc.push(key);
        }
        return acc;
      }, []);

      if (variableKeys.length === 0) return;

      await wrapTransaction({ name: 'removeVariables' }, async () => AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.REMOVE_VARIABLES,
        variableKeys,
      }));
    },
    [store],
  );

  const updateVariablesFromToken = useCallback(async (payload: UpdateTokenVariablePayload) => {
    track('updateVariables', payload);

    await wrapTransaction({ name: 'updateVariables' }, async () => AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.UPDATE_VARIABLES,
      payload,
    }));
  }, []);

  return useMemo(
    () => ({
      isAlias,
      getTokenValue,
      getFormattedTokens,
      getStringTokens,
      createStylesFromSelectedTokenSets,
      createStylesFromSelectedThemes,
      pullStyles,
      remapToken,
      remapTokensInGroup,
      removeTokensByValue,
      handleRemap,
      renameStylesFromTokens,
      handleBulkRemap,
      removeStylesFromTokens,
      setNoneValuesOnNode,
      handleUpdate,
      handleJSONUpdate,
      createVariables,
      createVariablesFromSets,
      renameVariablesFromToken,
      removeVariablesFromToken,
      createVariablesFromThemes,
      updateVariablesFromToken,
      filterMultiValueTokens,
    }),
    [
      isAlias,
      getTokenValue,
      getFormattedTokens,
      getStringTokens,
      createStylesFromSelectedTokenSets,
      createStylesFromSelectedThemes,
      pullStyles,
      remapToken,
      remapTokensInGroup,
      removeTokensByValue,
      handleRemap,
      renameStylesFromTokens,
      handleBulkRemap,
      removeStylesFromTokens,
      setNoneValuesOnNode,
      handleUpdate,
      handleJSONUpdate,
      createVariables,
      createVariablesFromSets,
      createVariablesFromThemes,
      renameVariablesFromToken,
      removeVariablesFromToken,
      updateVariablesFromToken,
      filterMultiValueTokens,
    ],
  );
}
