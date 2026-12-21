import { useAuthStore } from '../../useAuthStore';
import { RefreshError } from '../../../services/RefreshError';
import { StudioApiError } from '@/utils/tokensStudio/StudioApiError';
import {
  describeStudioSyncError, SIGN_IN_REQUIRED, StudioSignInRequiredError, VARIABLES_SOURCE_OF_TRUTH, tryGetStudioAccessToken, withStudioAuth,
} from './studioAuth';

const makeTokens = (accessToken: string, expiresInMs: number) => ({
  accessToken, refreshToken: `${accessToken}-refresh`, tokenType: 'Bearer', expiresAt: Date.now() + expiresInMs,
});

describe('withStudioAuth', () => {
  const refreshTokens = jest.fn();
  const logout = jest.fn();

  beforeEach(() => {
    refreshTokens.mockReset();
    refreshTokens.mockImplementation(async () => useAuthStore.setState({ oauthTokens: makeTokens('fresh', 86400000) }));
    logout.mockReset();
    useAuthStore.setState({ refreshTokens, logout });
  });

  it('uses a live token as is', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('live', 60 * 60 * 1000) });
    const request = jest.fn(async (token: string) => token);

    await expect(withStudioAuth(request)).resolves.toBe('live');
    expect(refreshTokens).not.toHaveBeenCalled();
  });

  it('refreshes an expired token before the request', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('stale', -1000) });
    const request = jest.fn(async (token: string) => token);

    await expect(withStudioAuth(request)).resolves.toBe('fresh');
    expect(refreshTokens).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('refreshes and retries once when the API answers 401', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('revoked', 60 * 60 * 1000) });
    const request = jest.fn(async (token: string) => {
      if (token === 'revoked') throw new StudioApiError('Unauthorized', 401);
      return token;
    });

    await expect(withStudioAuth(request)).resolves.toBe('fresh');
    expect(refreshTokens).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('retries with a token another call renewed in the meantime, without renewing again', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('revoked', 60 * 60 * 1000) });
    const request = jest.fn(async (token: string) => {
      if (token === 'revoked') {
        useAuthStore.setState({ oauthTokens: makeTokens('renewed-elsewhere', 60 * 60 * 1000) });
        throw new StudioApiError('Unauthorized', 401);
      }
      return token;
    });

    await expect(withStudioAuth(request)).resolves.toBe('renewed-elsewhere');
    expect(refreshTokens).not.toHaveBeenCalled();
  });

  it('signs out when the renewed token is refused too', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('revoked', 60 * 60 * 1000) });
    const request = jest.fn(async () => {
      throw new StudioApiError('Unauthorized', 401);
    });

    await expect(withStudioAuth(request)).rejects.toMatchObject({ status: 401 });
    expect(request).toHaveBeenCalledTimes(2);
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('keeps the sign-in when the retry fails for another reason', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('revoked', 60 * 60 * 1000) });
    const request = jest.fn(async (token: string) => {
      throw new StudioApiError(token === 'revoked' ? 'Unauthorized' : 'Server error', token === 'revoked' ? 401 : 500);
    });

    await expect(withStudioAuth(request)).rejects.toMatchObject({ status: 500 });
    expect(logout).not.toHaveBeenCalled();
  });

  it('does not retry other failures', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('live', 60 * 60 * 1000) });
    const request = jest.fn(async () => {
      throw new StudioApiError('Forbidden', 403, VARIABLES_SOURCE_OF_TRUTH);
    });

    await expect(withStudioAuth(request)).rejects.toMatchObject({ status: 403 });
    expect(request).toHaveBeenCalledTimes(1);
    expect(refreshTokens).not.toHaveBeenCalled();
  });

  it('asks for a sign-in when there are no tokens', async () => {
    useAuthStore.setState({ oauthTokens: null });

    await expect(withStudioAuth(jest.fn())).rejects.toBeInstanceOf(StudioSignInRequiredError);
  });
});

describe('tryGetStudioAccessToken', () => {
  const refreshTokens = jest.fn();

  beforeEach(() => {
    refreshTokens.mockReset();
    refreshTokens.mockImplementation(async () => useAuthStore.setState({ oauthTokens: makeTokens('fresh', 86400000) }));
    useAuthStore.setState({ refreshTokens });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renews an expired token first', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('stale', -1000) });

    await expect(tryGetStudioAccessToken()).resolves.toBe('fresh');
    expect(refreshTokens).toHaveBeenCalledTimes(1);
  });

  it('gives null instead of the expired token when the renewal fails', async () => {
    useAuthStore.setState({ oauthTokens: makeTokens('stale', -1000) });
    refreshTokens.mockRejectedValue(new RefreshError('transient', 'offline'));

    await expect(tryGetStudioAccessToken()).resolves.toBeNull();
  });

  it('gives null when signed out', async () => {
    useAuthStore.setState({ oauthTokens: null });

    await expect(tryGetStudioAccessToken()).resolves.toBeNull();
    expect(refreshTokens).not.toHaveBeenCalled();
  });
});

describe('describeStudioSyncError', () => {
  it.each([
    ['a refused refresh', new RefreshError('fatal', 'Token refresh failed: 400 invalid_grant')],
    ['a 401 after the retry', new StudioApiError('Unauthorized', 401)],
    ['missing tokens', new StudioSignInRequiredError()],
  ])('asks to sign in again for %s', (_, error) => {
    expect(describeStudioSyncError(error)).toMatchObject({ type: 'credential', code: SIGN_IN_REQUIRED });
  });

  it('explains a variables project', () => {
    const description = describeStudioSyncError(new StudioApiError('Not available', 403, VARIABLES_SOURCE_OF_TRUTH));

    expect(description.code).toBe(VARIABLES_SOURCE_OF_TRUTH);
    expect(description.message).toBe('This project syncs Figma variables, it cannot be pulled as tokens.');
  });

  it('reports a transient refresh failure as connectivity', () => {
    expect(describeStudioSyncError(new RefreshError('transient', 'network error')).type).toBe('connectivity');
  });
});
