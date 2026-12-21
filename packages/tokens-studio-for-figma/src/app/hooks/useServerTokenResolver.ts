import { useEffect, useRef, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  activeThemeSelector,
  themesListSelector,
  tokensSelector,
  usedTokenSetSelector,
  lastSyncedStateSelector,
} from '@/selectors';
import { Dispatch, RootState } from '@/app/store';
import { useAuthStore } from '@/app/store/useAuthStore';
import { tryGetStudioAccessToken } from '@/app/store/providers/tokens-studio/studioAuth';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { fetchServerResolvedTokens } from '@/utils/tokensStudio/fetchServerResolvedTokens';

const SERVER_RESOLVE_DEBOUNCE_MS = 150;

/**
 * Mounts once at the app root (inside TokensContext.Provider).
 * Whenever activeTheme, tokens, or usedTokenSet change and the project is
 * connected via Tokens Studio OAuth, this hook debounces a call to the
 * Studio gRPC-backed REST endpoint and stores the result in Redux as
 * `tokenState.serverResolvedTokens`.
 *
 * On any failure it silently does nothing — callers fall back to the local
 * TokenResolver automatically.
 */
export function useServerTokenResolver() {
  const dispatch = useDispatch<Dispatch>();
  const tokens = useSelector(tokensSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const themes = useSelector(themesListSelector);
  const serverResolverContext = useSelector(
    (state: RootState) => state.tokenState.serverResolverContext,
  );
  const storageProvider = useSelector(
    (state: RootState) => state.uiState.storageType?.provider,
  );
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const lastSyncedState = useSelector(lastSyncedStateSelector);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  /**
   * Build theme_selections in the format the server expects:
   *   { [themeGroupName]: themeOptionName }
   *
   * Plugin stores activeTheme as { [themeGroupId]: themeOptionId }.
   * We resolve the names by looking them up in the full themes list.
   */
  const buildThemeSelections = useCallback((): Record<string, string> => {
    const selections: Record<string, string> = {};
    Object.entries(activeTheme).forEach(([groupId, optionId]) => {
      const matchingTheme = themes.find(
        (t) => t.id === optionId,
      );
      if (matchingTheme) {
        // Use group name as key, option name as value
        selections[matchingTheme.group || groupId] = matchingTheme.name;
      }
    });
    return selections;
  }, [activeTheme, themes]);

  useEffect(() => {
    // Only run for Tokens Studio OAuth projects that have a valid context
    if (
      storageProvider !== StorageProviderType.TOKENS_STUDIO_OAUTH
      || !serverResolverContext
    ) {
      return undefined;
    }

    // Clear any pending debounce
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(async () => {
      if (!useAuthStore.getState().oauthTokens?.accessToken) return;

      const themeSelections = buildThemeSelections();
      const activeSets = Object.entries(usedTokenSet)
        .filter(([, status]) => status === TokenSetStatus.ENABLED)
        .map(([name]) => name);

      requestId.current += 1;
      const thisRequest = requestId.current;

      // Renews the sign-in first when the stored token has (nearly) expired.
      const accessToken = await tryGetStudioAccessToken();
      if (!accessToken || thisRequest !== requestId.current) return;

      // Clear any stale server-resolved tokens before starting a new fetch cycle
      dispatch.tokenState.setServerResolvedTokens(null);

      const resolved = await fetchServerResolvedTokens({
        apiBaseUrl: serverResolverContext.apiBaseUrl,
        projectId: serverResolverContext.projectId,
        changeSetId: serverResolverContext.changeSetId,
        authToken: accessToken,
        themeSelections,
        activeSets,
      });

      if (thisRequest !== requestId.current) return;

      // Always dispatch — if the server returned null (error/no delta),
      // we must ensure any previous delta is cleared so the UI falls back to local resolution.
      dispatch.tokenState.setServerResolvedTokens(resolved);
    }, SERVER_RESOLVE_DEBOUNCE_MS);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [activeTheme, buildThemeSelections, tokens, usedTokenSet, serverResolverContext, storageProvider, dispatch, lastSyncedState]);
}
