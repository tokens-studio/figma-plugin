import { renderHook } from '@testing-library/react';
import { pushToTokensStudioOAuth, useTokensStudioOAuth } from './tokensStudioOAuth';
import {
  batchUpdateTokensRest, createThemeGroupRest, deleteThemeGroupRest, listThemeOptionsRest, listTokensSlimRest, RestApiError,
} from '@/utils/tokensStudio/restApi';
import { AllTheProviders } from '../../../../../tests/config/setupTest';
import { useAuthStore } from '../../useAuthStore';
import { fetchProjectDataRest } from '@/utils/tokensStudio/fetchProjectDataRest';
import { notifyToUI } from '@/plugin/notifiers';
import type { Organization } from '@/types/oauth';
import { store } from '@/app/store';
import { StudioApiError } from '@/utils/tokensStudio/StudioApiError';
import { fetchBranches, fetchChangeSetIdForBranch } from '@/utils/tokensStudio/fetchBranchesListRest';
import { RefreshError } from '@/app/services/RefreshError';
import { SIGN_IN_REQUIRED, VARIABLES_SOURCE_OF_TRUTH } from './studioAuth';
import { StorageProviderType } from '@/constants/StorageProviderType';

jest.mock('@/utils/tokensStudio/fetchProjectDataRest', () => ({
  fetchProjectDataRest: jest.fn(),
}));

jest.mock('@/utils/tokensStudio/fetchBranchesListRest', () => ({
  ...jest.requireActual('@/utils/tokensStudio/fetchBranchesListRest'),
  fetchBranches: jest.fn(),
  fetchChangeSetIdForBranch: jest.fn(),
}));

jest.mock('@/plugin/notifiers', () => ({
  notifyToUI: jest.fn(),
}));

jest.mock('@/utils/tokensStudio/restApi', () => ({
  ...jest.requireActual('@/utils/tokensStudio/restApi'),
  createThemeGroupRest: jest.fn(),
  listThemeOptionsRest: jest.fn(),
  deleteThemeGroupRest: jest.fn(),
  batchUpdateTokensRest: jest.fn(),
  listTokensSlimRest: jest.fn(),
}));

const makeOrg = (id: string, subscription: Partial<NonNullable<Organization['subscription']>>): Organization => ({
  id,
  name: `Org ${id}`,
  current_user_seat_type: 'EDITOR',
  subscription: { id: `sub-${id}`, plan: { id: '', name: 'Essential' }, ...subscription },
  projects: { data: [] },
});

const freeOrg = makeOrg('free', { access: ['studio_platform'], plan_type: 'free', plan_status: 'free' });
const variablesOrg = makeOrg('variables', { access: ['companion', 'studio_platform'], plan_type: 'variables', plan_status: 'paid' });
const noAccessOrg = makeOrg('none', { access: [], plan_status: 'expired' });

describe('useTokensStudioOAuth loadProjectTokens', () => {
  beforeEach(() => {
    jest.mocked(fetchProjectDataRest).mockReset().mockResolvedValue({
      tokens: {}, themes: [], tokenSetOrder: [], changeSetId: 'change-set',
    } as any);
    jest.mocked(notifyToUI).mockReset();
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
      organizations: [freeOrg, variablesOrg, noAccessOrg],
      activeOrganization: freeOrg,
      activeOrganizationId: 'free',
    });
  });

  const loadProjectTokens = () => renderHook(() => useTokensStudioOAuth(), { wrapper: AllTheProviders }).result.current.loadProjectTokens;

  it('loads a project of an org that can sync', async () => {
    await loadProjectTokens()('project-1', 'main', 'free');
    expect(fetchProjectDataRest).toHaveBeenCalledWith('token', expect.any(String), 'project-1', 'main');
  });

  it.each([
    ['a Variables-plan org', 'variables'],
    ['an org without studio_platform access', 'none'],
  ])('refuses to load a project of %s', async (_label, orgId) => {
    await expect(loadProjectTokens()('project-1', 'main', orgId)).rejects.toThrow('planCantSync');
    expect(fetchProjectDataRest).not.toHaveBeenCalled();
    expect(notifyToUI).toHaveBeenCalledWith('planCantSync', { error: true });
  });

  it('keeps the theme group and token set lookups, so theme pushes find existing groups', async () => {
    jest.mocked(fetchProjectDataRest).mockResolvedValue({
      tokens: {},
      themes: [],
      tokenSetOrder: ['global'],
      tokenSets: { global: { id: 'set-1', isDynamic: false } },
      themeGroups: { Mode: { id: 'group-1' } },
      changeSetId: 'change-set',
    } as any);

    await loadProjectTokens()('project-1', 'main', 'free');

    expect(store.getState().tokenState.remoteData.metadata).toEqual(expect.objectContaining({
      tokenSetOrder: ['global'],
      tokenSetsData: { global: { id: 'set-1', isDynamic: false } },
      themeGroupsData: { Mode: { id: 'group-1' } },
    }));
  });

  it('checks the active org when no org is passed', async () => {
    useAuthStore.setState({ activeOrganization: variablesOrg, activeOrganizationId: 'variables' });
    await expect(loadProjectTokens()('project-1')).rejects.toThrow('planCantSync');
    expect(fetchProjectDataRest).not.toHaveBeenCalled();
  });
});

describe('pushToTokensStudioOAuth resolving a missing change set', () => {
  const branchA = { provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'project-1', branch: 'a' } as any;
  const branchB = { ...branchA, branch: 'b', changeSetId: 'change-set-b' };

  beforeEach(() => {
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
    store.dispatch.uiState.setApiData(branchA);
  });

  it('stores the resolved change set for the branch that is still active', async () => {
    jest.mocked(fetchChangeSetIdForBranch).mockResolvedValue('change-set-a');

    await pushToTokensStudioOAuth({ context: branchA, action: 'DELETE_THEME', data: {} });

    expect(store.getState().uiState.api).toMatchObject({ branch: 'a', changeSetId: 'change-set-a' });
  });

  it('does not revert a branch switch that happened while it resolved', async () => {
    jest.mocked(fetchChangeSetIdForBranch).mockImplementation(async () => {
      store.dispatch.uiState.setApiData(branchB);
      return 'change-set-a';
    });

    await pushToTokensStudioOAuth({ context: branchA, action: 'DELETE_THEME', data: {} });

    expect(store.getState().uiState.api).toMatchObject({ branch: 'b', changeSetId: 'change-set-b' });
  });
});

describe('pushToTokensStudioOAuth CREATE_THEME_GROUP', () => {
  const context = { id: 'project-1', branch: 'main', changeSetId: 'change-set-1' } as any;
  const limitRefusal = () => new RestApiError(422, 'Your plan includes 1 theme group. Upgrade to add more.', 'theme_group_limit_reached');

  beforeEach(() => {
    jest.mocked(createThemeGroupRest).mockReset();
    jest.mocked(notifyToUI).mockReset();
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
  });

  it('reports a saved change unless the caller reports it instead', async () => {
    jest.mocked(createThemeGroupRest).mockResolvedValue({ data: { id: 'group-1' } } as any);

    await pushToTokensStudioOAuth({
      context, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' }, notifyOnSuccess: false,
    });
    expect(notifyToUI).not.toHaveBeenCalled();

    await pushToTokensStudioOAuth({ context, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' } });
    expect(notifyToUI).toHaveBeenCalledWith('Created theme group to Tokens Studio');
  });

  it('reads a name clash as "already there" and returns null', async () => {
    jest.mocked(createThemeGroupRest).mockRejectedValue(
      new RestApiError(422, "A theme group with the name 'Colors' already exists in this branch"),
    );

    await expect(pushToTokensStudioOAuth({
      context, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' }, rethrowErrors: true,
    })).resolves.toBeNull();
  });

  it('surfaces a plan limit refusal instead of swallowing it as a name clash', async () => {
    jest.mocked(createThemeGroupRest).mockRejectedValue(limitRefusal());

    await expect(pushToTokensStudioOAuth({
      context, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' }, rethrowErrors: true,
    })).rejects.toThrow('Your plan includes 1 theme group');
  });

  it('notifies and returns null for a plan limit refusal when the caller does not want errors', async () => {
    jest.mocked(createThemeGroupRest).mockRejectedValue(limitRefusal());

    await expect(pushToTokensStudioOAuth({
      context, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' },
    })).resolves.toBeNull();
    expect(notifyToUI).toHaveBeenCalledWith(
      expect.stringContaining('Your plan includes 1 theme group'),
      { error: true },
    );
  });
});

describe('pushToTokensStudioOAuth DELETE_THEME_GROUP_IF_EMPTY', () => {
  const context = { id: 'project-1', branch: 'main', changeSetId: 'change-set-1' } as any;
  const deleteGroupIfEmpty = () => pushToTokensStudioOAuth({
    context, action: 'DELETE_THEME_GROUP_IF_EMPTY', data: { id: 'group-1' },
  });

  beforeEach(() => {
    jest.mocked(listThemeOptionsRest).mockReset();
    jest.mocked(deleteThemeGroupRest).mockReset().mockResolvedValue({});
    jest.mocked(notifyToUI).mockReset();
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
  });

  it('deletes a group with no themes left, without a message of its own', async () => {
    jest.mocked(listThemeOptionsRest).mockResolvedValue([]);

    await deleteGroupIfEmpty();

    expect(listThemeOptionsRest).toHaveBeenCalledWith('token', expect.any(String), 'project-1', 'group-1', 'change-set-1');
    expect(deleteThemeGroupRest).toHaveBeenCalledWith('token', expect.any(String), 'project-1', 'group-1', 'main', 'change-set-1');
    expect(notifyToUI).not.toHaveBeenCalled();
  });

  it('keeps a group that still has themes in Tokens Studio, since deleting it would delete them too', async () => {
    jest.mocked(listThemeOptionsRest).mockResolvedValue([{ id: 'option-1' }]);

    await deleteGroupIfEmpty();

    expect(deleteThemeGroupRest).not.toHaveBeenCalled();
  });
});

describe('pushToTokensStudioOAuth token updates', () => {
  const context = { id: 'project-1', branch: 'main', changeSetId: 'change-set-1' } as any;

  beforeEach(() => {
    jest.mocked(batchUpdateTokensRest).mockReset().mockResolvedValue({ data: { updated_count: 1 } });
    jest.mocked(listTokensSlimRest).mockReset();
    jest.mocked(notifyToUI).mockReset();
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
  });

  it('sends renames and values, converting legacy color values', async () => {
    await pushToTokensStudioOAuth({
      context,
      action: 'BATCH_UPDATE_TOKENS',
      data: [
        { token_id: 'token-1', changes: { name: 'color.brand' } },
        { token_id: 'token-2', changes: { value: 'rgba(#ff0000, 0.5)' } },
      ],
    });

    const [, , , updates, changeSetId] = jest.mocked(batchUpdateTokensRest).mock.calls[0];
    expect(changeSetId).toBe('change-set-1');
    expect(updates[0]).toEqual({ token_id: 'token-1', changes: { name: 'color.brand' } });
    expect(updates[1].changes.value).not.toBe('rgba(#ff0000, 0.5)');
    expect(notifyToUI).toHaveBeenCalledWith('Updated tokens to Tokens Studio');
  });

  it('lists the tokens without a success message', async () => {
    jest.mocked(listTokensSlimRest).mockResolvedValue([{ id: 'token-1', name: 'color.brand', token_set_id: 'set-1' }]);

    await expect(pushToTokensStudioOAuth({ context, action: 'LIST_TOKENS', data: {} }))
      .resolves.toEqual([{ id: 'token-1', name: 'color.brand', token_set_id: 'set-1' }]);
    expect(notifyToUI).not.toHaveBeenCalled();
  });

  it('renews an expired sign-in before sending updates or listing tokens', async () => {
    const refreshTokens = jest.fn(async () => useAuthStore.setState({
      oauthTokens: {
        accessToken: 'fresh', refreshToken: 'fresh-refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    }));
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'stale', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() - 1000,
      },
      refreshTokens,
    });
    jest.mocked(listTokensSlimRest).mockResolvedValue([]);

    await pushToTokensStudioOAuth({ context, action: 'BATCH_UPDATE_TOKENS', data: [{ token_id: 'token-1', changes: { name: 'color.brand' } }] });
    await pushToTokensStudioOAuth({ context, action: 'LIST_TOKENS', data: {} });

    expect(refreshTokens).toHaveBeenCalledTimes(1);
    expect(jest.mocked(batchUpdateTokensRest).mock.calls[0][0]).toBe('fresh');
    expect(jest.mocked(listTokensSlimRest).mock.calls[0][0]).toBe('fresh');
  });
});

describe('useTokensStudioOAuth with a lapsed sign-in', () => {
  const context = {
    id: 'project-1', branch: 'main', provider: 'tokensstudio-oauth', name: 'Project',
  } as any;
  const refreshTokens = jest.fn();
  const logout = jest.fn();
  const liveTokens = (accessToken: string) => ({
    accessToken, refreshToken: `${accessToken}-refresh`, tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
  });
  const hook = () => renderHook(() => useTokensStudioOAuth(), { wrapper: AllTheProviders }).result.current;

  beforeEach(() => {
    jest.mocked(fetchProjectDataRest).mockReset();
    jest.mocked(fetchBranches).mockReset();
    jest.mocked(notifyToUI).mockReset();
    refreshTokens.mockReset().mockImplementation(async () => useAuthStore.setState({ oauthTokens: liveTokens('fresh') }));
    useAuthStore.setState({
      oauthTokens: liveTokens('revoked'),
      organizations: [freeOrg],
      activeOrganization: freeOrg,
      activeOrganizationId: 'free',
      refreshTokens,
      logout,
    });
    logout.mockReset();
  });

  it('pulls with a renewed token after a 401', async () => {
    jest.mocked(fetchProjectDataRest).mockImplementation(async (accessToken: string) => {
      if (accessToken === 'revoked') throw new StudioApiError('Unauthorized', 401);
      return {
        tokens: { global: [] }, themes: [], tokenSetOrder: ['global'], changeSetId: 'change-set', hasExceededPaginationLimit: true,
      } as any;
    });

    const result = await hook().pullTokensFromTokensStudioOAuth(context);

    expect(refreshTokens).toHaveBeenCalledTimes(1);
    expect(fetchProjectDataRest).toHaveBeenLastCalledWith('fresh', expect.any(String), 'project-1', 'main');
    expect(result).toMatchObject({ status: 'success', metadata: { changeSetId: 'change-set' } });
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('10,000 tokens'), { error: true });
  });

  it('asks to sign in again when the refresh is refused', async () => {
    useAuthStore.setState({ oauthTokens: { ...liveTokens('stale'), expiresAt: Date.now() - 1000 } });
    refreshTokens.mockRejectedValue(new RefreshError('fatal', 'Token refresh failed: 400 invalid_grant'));

    const result = await hook().pullTokensFromTokensStudioOAuth(context);

    expect(fetchProjectDataRest).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'failure', errorType: 'credential', errorCode: SIGN_IN_REQUIRED });
  });

  it('lists branches with a renewed token after a 401, and signs out and returns null when that fails too', async () => {
    jest.mocked(fetchBranches).mockImplementation(async (accessToken: string) => {
      if (accessToken === 'revoked') throw new StudioApiError('Unauthorized', 401);
      return [{ name: 'main' }, { name: 'feature' }] as any;
    });
    await expect(hook().fetchBranchesForTokensStudio(context)).resolves.toEqual(['main', 'feature']);

    useAuthStore.setState({ oauthTokens: liveTokens('revoked') });
    jest.mocked(fetchBranches).mockRejectedValue(new StudioApiError('Unauthorized', 401));
    await expect(hook().fetchBranchesForTokensStudio(context)).resolves.toBeNull();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('records why a project could not be loaded', async () => {
    useAuthStore.setState({ oauthTokens: liveTokens('live') });
    jest.mocked(fetchProjectDataRest).mockRejectedValue(new StudioApiError('Not available', 403, VARIABLES_SOURCE_OF_TRUTH));

    await expect(hook().loadProjectTokens('project-1', 'main', 'free')).rejects.toBeInstanceOf(StudioApiError);

    expect(store.getState().uiState.lastError).toMatchObject({ code: VARIABLES_SOURCE_OF_TRUTH });
    expect(notifyToUI).toHaveBeenCalledWith('This project syncs Figma variables, it cannot be pulled as tokens.', { error: true });
    expect(useAuthStore.getState().isLoading).toBe(false);
  });

  it('does not push when the sign-in cannot be renewed', async () => {
    useAuthStore.setState({ oauthTokens: { ...liveTokens('stale'), expiresAt: Date.now() - 1000 } });
    refreshTokens.mockRejectedValue(new RefreshError('fatal', 'Token refresh failed: 400 invalid_grant'));
    const pushContext = { id: 'project-1', branch: 'main', changeSetId: 'change-set-1' } as any;

    await expect(pushToTokensStudioOAuth({
      context: pushContext, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' },
    })).resolves.toBeNull();
    expect(createThemeGroupRest).not.toHaveBeenCalled();
    expect(notifyToUI).toHaveBeenCalledWith('Failed to sync: Sign in to Tokens Studio again to keep syncing this file.', { error: true });

    await expect(pushToTokensStudioOAuth({
      context: pushContext, action: 'CREATE_THEME_GROUP', data: { name: 'Colors' }, rethrowErrors: true,
    })).rejects.toBeInstanceOf(RefreshError);
  });
});
