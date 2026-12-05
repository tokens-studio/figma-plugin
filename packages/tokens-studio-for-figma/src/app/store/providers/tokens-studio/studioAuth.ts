import { useAuthStore } from '../../useAuthStore';
import { OAuthService } from '../../../services/OAuthService';
import { StudioApiError } from '@/utils/tokensStudio/StudioApiError';
import { StudioSignInRequiredError } from './studioSyncErrors';

export {
  SIGN_IN_REQUIRED, VARIABLES_SOURCE_OF_TRUTH, StudioSignInRequiredError, describeStudioSyncError,
} from './studioSyncErrors';
export type { StudioSyncErrorDescription } from './studioSyncErrors';

// `rejectedToken`: the token the API just refused. When another call has renewed the sign-in
// since, the current token is used as is instead of renewing again.
async function refreshedAccessToken(rejectedToken?: string): Promise<string> {
  const current = useAuthStore.getState().oauthTokens;
  if (rejectedToken && current?.accessToken && current.accessToken !== rejectedToken) {
    return current.accessToken;
  }
  await useAuthStore.getState().refreshTokens();
  const { oauthTokens } = useAuthStore.getState();
  if (!oauthTokens?.accessToken) throw new StudioSignInRequiredError();
  return oauthTokens.accessToken;
}

/** The stored access token, refreshed first when it is (nearly) expired. */
export async function getStudioAccessToken(): Promise<string> {
  const { oauthTokens } = useAuthStore.getState();
  if (!oauthTokens?.accessToken) throw new StudioSignInRequiredError();
  return OAuthService.needsRefresh(oauthTokens) ? refreshedAccessToken() : oauthTokens.accessToken;
}

/**
 * For requests that fall back quietly when they fail: the access token from getStudioAccessToken,
 * or null when there is no sign-in or it could not be renewed.
 */
export async function tryGetStudioAccessToken(): Promise<string | null> {
  try {
    return await getStudioAccessToken();
  } catch (error) {
    console.warn('Could not get a Tokens Studio access token:', error);
    return null;
  }
}

/**
 * Runs a Tokens Studio REST request with a live access token: refreshes first when
 * the stored token is (nearly) expired, and once more if the API still answers 401. A 401 after
 * that signs out.
 * A refused refresh (invalid_grant) logs the user out and surfaces as a RefreshError.
 */
export async function withStudioAuth<T>(request: (accessToken: string) => Promise<T>): Promise<T> {
  const accessToken = await getStudioAccessToken();
  try {
    return await request(accessToken);
  } catch (error) {
    if (!(error instanceof StudioApiError) || error.status !== 401) throw error;
  }
  try {
    return await request(await refreshedAccessToken(accessToken));
  } catch (error) {
    // A renewed token refused too means the server ended the sign-in: sign out here as well,
    // so the Subscription tab offers a fresh sign-in.
    if (error instanceof StudioApiError && error.status === 401) await useAuthStore.getState().logout();
    throw error;
  }
}
