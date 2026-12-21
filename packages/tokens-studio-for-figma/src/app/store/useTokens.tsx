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
  isTokensStudioSyncSelector,
} from '@/selectors';
import { describeStudioSyncError, withStudioAuth } from '@/app/store/providers/tokens-studio/studioAuth';
import { fetchServerResolvedTokensPerTheme } from '@/utils/tokensStudio/fetchServerResolvedTokensPerTheme';
import { requestServerResolvedTokens } from '@/utils/tokensStudio/fetchServerResolvedTokens';
import { activeThemeRequest } from '@/utils/tokensStudio/activeThemeRequest';
import type { ServerResolverContext } from './models/tokenState';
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

/** The values an export of themes writes, loaded before the export changes anything in Figma. */
export type ThemeExportValues = {
  /** The Tokens Studio branch the values belong to. */
  context: ServerResolverContext | null;
  /** Per theme id, for the variables: each mode needs its own theme's values. */
  perTheme: Record<string, Record<string, string>> | null;
  /** For the styles. */
  activeTheme: Record<string, string> | null;
};

/** Sync providers other than Tokens Studio have no server that resolves, so the plugin does. */
export const LOCAL_EXPORT_VALUES: ThemeExportValues = { context: null, perTheme: null, activeTheme: null };

export default function useTokens() {
  const dispatch = useDispatch<Dispatch>();
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const updateMode = useSelector(updateModeSelector);
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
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

  const wantsVariables = settings.variablesBoolean
    || settings.variablesColor
    || settings.variablesNumber
    || settings.variablesString
    || settings.variablesMotion;
  const wantsStyles = settings.stylesTypography || settings.stylesColor || settings.stylesGradient || settings.stylesEffect;

  // Whether the user switched the project or branch since the values were loaded. Read from the live store: the
  // closure's copy can't show a switch. Branches share theme ids, so links could reach the wrong branch.
  const exportContextChanged = useCallback(({ context }: ThemeExportValues) => {
    if (!context) return false;
    const live = store.getState().tokenState.serverResolverContext;
    return live?.projectId !== context.projectId
      || live?.changeSetId !== context.changeSetId
      || live?.apiBaseUrl !== context.apiBaseUrl;
  }, [store]);

  /**
   * Loads the values Tokens Studio resolved for an export of themes. Resolves to null, after telling the user, when
   * they can't be loaded. The export must then stop: the plugin's own resolver lacks functions Studio has, a value it
   * can't compute is not written, and the variable keeps Figma's default (0 or white).
   */
  const prepareThemeExport = useCallback(
    async (selectedThemes: string[]): Promise<ThemeExportValues | null> => {
      if (!isTokensStudioSync || !selectedThemes.length || !(wantsVariables || wantsStyles)) return LOCAL_EXPORT_VALUES;

      // From the same render as the tokens and themes this export writes, so a switch since then is noticed.
      const context = serverResolverContext;
      if (!context) {
        notifyToUI('Nothing was exported to Figma. Pull from Tokens Studio, then export again.', { error: true });
        return null;
      }

      const job = wantsVariables ? BackgroundJobs.UI_CREATEVARIABLES : BackgroundJobs.UI_CREATE_STYLES;
      dispatch.uiState.startJob({ name: job, isInfinite: true });
      try {
        const [perTheme, activeTheme] = await withStudioAuth((authToken) => Promise.all([
          wantsVariables
            ? fetchServerResolvedTokensPerTheme(themes.filter((t) => selectedThemes.includes(t.id)), { ...context, authToken })
            : null,
          wantsStyles
            ? requestServerResolvedTokens({ ...context, authToken, ...activeThemeRequest(store.getState().tokenState) })
            : null,
        ]));
        const values = { context, perTheme, activeTheme };
        if (exportContextChanged(values)) {
          notifyToUI('Nothing was exported to Figma, because the project or branch changed. Export again.', { error: true });
          return null;
        }
        return values;
      } catch (error) {
        console.error('Failed to load the values from Tokens Studio for the export:', error);
        const { header, message } = describeStudioSyncError(error);
        notifyToUI(`Nothing was exported to Figma. ${header}. ${message}`, { error: true });
        return null;
      } finally {
        dispatch.uiState.completeJob(job);
      }
    },
    [dispatch.uiState, exportContextChanged, isTokensStudioSync, serverResolverContext, store, themes, wantsStyles, wantsVariables],
  );

  const notifyLinksNotSaved = (kind: 'variables' | 'styles') => {
    notifyToUI(`The project or branch changed during the export, so the links to Figma ${kind} were not saved. Switch back and export ${kind} again to save them.`, { error: true });
  };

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

  const createThemeStyles = useCallback(
    async (selectedThemes: string[], values: ThemeExportValues) => {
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
                values.activeTheme,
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

              if (exportContextChanged(values)) {
                stylesAssigned = false;
                notifyLinksNotSaved('styles');
                return;
              }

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

      // The links were being saved meanwhile, and the cleanup below would remove styles only the new branch uses.
      if (exportContextChanged(values)) return;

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
    },
    [dispatch.tokenState, tokens, settings, themes, exportContextChanged],
  );

  const createStylesFromSelectedThemes = useCallback(
    async (selectedThemes: string[], values: ThemeExportValues) => {
      if (!wantsStyles || !selectedThemes.length) return;

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATE_STYLES,
        isInfinite: true,
      });
      try {
        await createThemeStyles(selectedThemes, values);
      } finally {
        dispatch.uiState.completeJob(BackgroundJobs.UI_CREATE_STYLES);
      }
    },
    [createThemeStyles, dispatch.uiState, wantsStyles],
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
    async (selectedThemes: string[], values: ThemeExportValues): Promise<boolean> => {
      if (!wantsVariables || !selectedThemes.length) return true;

      dispatch.uiState.startJob({
        name: BackgroundJobs.UI_CREATEVARIABLES,
        isInfinite: true,
      });

      try {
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
            serverResolvedTokens: values.perTheme,
          }),
        );
        if (exportContextChanged(values)) {
          notifyLinksNotSaved('variables');
          return false;
        }
        dispatch.tokenState.assignVariableIdsToTheme(createVariableResult.variableIds);
        return true;
      } finally {
        // Always tear down the spinner — otherwise a thrown message/dispatch
        // leaves the infinite UI_CREATEVARIABLES job stuck forever.
        dispatch.uiState.completeJob(BackgroundJobs.UI_CREATEVARIABLES);
      }
    },
    [dispatch.tokenState, dispatch.uiState, tokens, settings, wantsVariables, exportContextChanged],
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

  // Resolves to false when the export had to stop. A deletion looks the variables up in the current themes, so
  // after a switch it would delete the ones of the other branch.
  const removeVariablesForExport = useCallback(
    async (tokenNames: string[], values: ThemeExportValues): Promise<boolean> => {
      // One at a time: the plugin side processes them serially anyway.
      // eslint-disable-next-line no-restricted-syntax
      for (const name of tokenNames) {
        // eslint-disable-next-line no-await-in-loop
        await removeVariablesFromToken(name);
        if (exportContextChanged(values)) {
          notifyToUI('The export stopped, because the project or branch changed. Export again.', { error: true });
          return false;
        }
      }
      return true;
    },
    [exportContextChanged, removeVariablesFromToken],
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
      prepareThemeExport,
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
      removeVariablesForExport,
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
      prepareThemeExport,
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
      removeVariablesForExport,
      updateVariablesFromToken,
      filterMultiValueTokens,
    ],
  );
}
