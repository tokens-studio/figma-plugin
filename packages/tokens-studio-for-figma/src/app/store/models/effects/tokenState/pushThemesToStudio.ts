import { StorageProviderType } from '@/constants/StorageProviderType';
import {
  notifyThemePushFailures, pushThemeLinksToStudio, type FigmaLinkKind, type ThemePushFailure,
} from './utils/pushThemeToTokensStudioOAuth';
import { store, type RootState } from '@/app/store';
import { notifyToUI } from '@/plugin/notifiers';

const movedFrom = (start?: string | null, current?: string | null) => !!start && !!current && start !== current;

const studioApi = ({ uiState: { api } }: RootState) => (api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH ? api : null);

/**
 * A push resolves a missing change set for the branch in the credentials, so an id that appears or disappears is
 * not a switch. A switch pulls first, which moves the resolver context and the themes, and only then updates the
 * credentials.
 */
function branchChanged(start: RootState, current: RootState): boolean {
  const startApi = studioApi(start);
  const currentApi = studioApi(current);
  return currentApi?.id !== startApi?.id
    || currentApi?.branch !== startApi?.branch
    || movedFrom(startApi?.changeSetId, currentApi?.changeSetId)
    || movedFrom(start.tokenState.serverResolverContext?.changeSetId, current.tokenState.serverResolverContext?.changeSetId);
}

/**
 * After an export, save the given themes' links to Figma variables or styles in Tokens Studio. Only the links are
 * sent, never the themes' set selections, names or groups. The themes go one at a time: writes to a branch queue
 * behind each other on the server, so sending them together only makes each one slower.
 */
export async function pushThemesToStudio(themeIds: string[], kind: FigmaLinkKind): Promise<void> {
  if (!themeIds?.length) return;

  const startState = store.getState();
  const failures: ThemePushFailure[] = [];
  let saved = 0;
  let unsent = 0;
  const uniqueThemeIds = Array.from(new Set(themeIds));
  for (const [index, themeId] of uniqueThemeIds.entries()) {
    // Read per theme: state can change while an earlier push waits, and a stale copy would overwrite a newer save.
    const currentState = store.getState();
    // Branches share theme ids, so a theme read during a switch could reach the wrong branch.
    if (branchChanged(startState, currentState)) {
      unsent = uniqueThemeIds.length - index;
      break;
    }

    const theme = currentState.tokenState.themes.find((t) => t.id === themeId);
    if (theme) {
      // eslint-disable-next-line no-await-in-loop
      const result = await pushThemeLinksToStudio(theme, currentState, kind);
      if (!result.ok) failures.push(result.failure);
      else if (!result.skipped) saved += 1;
    }
  }
  // Success goes first: an error message stays until the user dismisses it and hides what follows.
  if (saved) notifyToUI(`Saved links to Figma ${kind} for ${saved} ${saved === 1 ? 'theme' : 'themes'} in Tokens Studio`);
  if (unsent) {
    // The export runs on the active branch, so the unsent themes only reach their own branch from there.
    const startBranch = studioApi(startState)?.branch || 'main';
    notifyToUI(`The branch changed, so the links to Figma ${kind} for ${unsent} ${unsent === 1 ? 'theme' : 'themes'} were not saved in Tokens Studio. Switch back to "${startBranch}" and export ${kind} again to save them.`, { error: true });
  }
  notifyThemePushFailures(failures);
}
