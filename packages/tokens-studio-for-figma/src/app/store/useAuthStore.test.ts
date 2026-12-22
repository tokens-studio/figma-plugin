import { useAuthStore } from './useAuthStore';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { store } from '@/app/store';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { getPlanDisplayName } from '@/utils/tokensStudio/organizationAccess';
import { TokenRefreshManager } from '@/app/services/TokenRefreshManager';
import { RefreshError } from '@/app/services/RefreshError';

// Shape of GET /api/v1/organizations (studio-on-rails OrganizationsController#index).
const orgPayload = (id: string, seat: string, subscription: Record<string, unknown>) => ({
  type: 'organizations',
  id,
  attributes: {
    name: `Org ${id}`,
    slug: id,
    current_user_seat_type: seat,
    subscription,
  },
});

const organizationsResponse = {
  data: [
    orgPayload('paid', 'EDITOR', {
      current_plan: 'essential', plan_type: 'regular', plan_status: 'paid', subscription_status: 'active', access: ['figma_plugin', 'studio_platform'],
    }),
    orgPayload('free', 'EDITOR', {
      current_plan: 'free', plan_type: 'free', plan_status: 'free', subscription_status: 'free', access: ['studio_platform'],
    }),
    orgPayload('variables', 'EDITOR', {
      current_plan: 'variables', plan_type: 'variables', plan_status: 'paid', subscription_status: 'active', access: ['companion', 'studio_platform'],
    }),
    orgPayload('trial', 'EDITOR', {
      current_plan: 'essential', plan_type: 'regular', plan_status: 'trialing', subscription_status: 'trialing', access: ['figma_plugin', 'studio_platform'],
    }),
    orgPayload('partner', 'EDITOR', {
      current_plan: 'partners', plan_type: 'regular', plan_status: 'custom', subscription_status: 'active', access: ['figma_plugin', 'studio_platform'],
    }),
    // Lapsed paid org that reads as Free before the backend stores current_plan 'free'.
    orgPayload('lapsed', 'EDITOR', {
      current_plan: 'essential', plan_type: 'regular', plan_status: 'free', subscription_status: 'free', access: ['studio_platform'],
    }),
    orgPayload('noplan', 'EDITOR', {
      current_plan: null, plan_type: null, plan_status: null, subscription_status: null, access: [],
    }),
  ],
};

const jsonResponse = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe('useAuthStore Pro and plan labels', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue(undefined as any);
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const href = String(url);
      if (href.endsWith('/api/v1/auth/me')) return jsonResponse({ data: { id: 'user-1', attributes: { email: 'a@b.c' } } });
      if (href.endsWith('/api/v1/organizations')) return jsonResponse(organizationsResponse);
      return jsonResponse({ data: [] });
    }) as unknown as typeof fetch;
    useAuthStore.setState({ activeOrganizationId: null, organizations: [], isPro: false });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const loadOrganizations = () => useAuthStore.getState().fetchUserData({
    accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
  });

  it('gives a paid org editor Pro on load', async () => {
    await loadOrganizations();
    expect(useAuthStore.getState().activeOrganizationId).toBe('paid');
    expect(useAuthStore.getState().isPro).toBe(true);
  });

  const proCases: [string, boolean][] = [
    ['free', false],
    ['variables', false],
    ['lapsed', false],
    ['noplan', false],
    ['paid', true],
    ['trial', true],
    ['partner', true],
  ];

  it.each(proCases)('sets isPro for the %s org to %s when it is the stored org on load', async (orgId, expected) => {
    useAuthStore.setState({ activeOrganizationId: orgId });
    await loadOrganizations();
    expect(useAuthStore.getState().activeOrganizationId).toBe(orgId);
    expect(useAuthStore.getState().isPro).toBe(expected);
  });

  it.each(proCases)('sets isPro for the %s org to %s when it becomes active', async (orgId, expected) => {
    await loadOrganizations();
    useAuthStore.getState().setActiveOrganization(orgId);
    expect(useAuthStore.getState().isPro).toBe(expected);
  });

  it('prefers an org that grants Pro when nothing has been picked', async () => {
    const freeFirst = { data: [...organizationsResponse.data].sort((a) => (a.id === 'free' ? -1 : 1)) };
    expect(freeFirst.data[0].id).toBe('free');
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const href = String(url);
      if (href.endsWith('/api/v1/auth/me')) return jsonResponse({ data: { id: 'user-1', attributes: { email: 'a@b.c' } } });
      if (href.endsWith('/api/v1/organizations')) return jsonResponse(freeFirst);
      return jsonResponse({ data: [] });
    }) as unknown as typeof fetch;

    await loadOrganizations();

    expect(useAuthStore.getState().activeOrganizationId).toBe('paid');
    expect(useAuthStore.getState().isPro).toBe(true);
  });

  const tokens = {
    accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
  };
  const savedOrgMessages = () => jest.mocked(AsyncMessageChannel.ReactInstance.message).mock.calls
    .filter(([message]) => (message as any).type === AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID);

  it('uses the org a Studio-synced file syncs with, without saving it for other files', async () => {
    useAuthStore.setState({ activeOrganizationId: 'paid' });

    await useAuthStore.getState().fetchUserData(tokens, undefined, 'free');

    expect(useAuthStore.getState().activeOrganizationId).toBe('free');
    expect(useAuthStore.getState().isPro).toBe(false);
    expect(savedOrgMessages()).toHaveLength(0);
  });

  it("keeps the saved org when the file's org isn't one of the user's", async () => {
    useAuthStore.setState({ activeOrganizationId: 'free' });

    await useAuthStore.getState().fetchUserData(tokens, undefined, 'someone-elses-org');

    expect(useAuthStore.getState().activeOrganizationId).toBe('free');
    expect(savedOrgMessages()).toHaveLength(0);
  });

  it("uses the open file's org on login, read from the file's sync settings", async () => {
    store.dispatch.uiState.setStorage({
      provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'project-1', name: 'Org', internalId: 'tokens-studio-free', orgId: 'free',
    } as any);

    // Logging in: nothing picked yet, and no org passed in.
    await useAuthStore.getState().fetchUserData(tokens);

    expect(useAuthStore.getState().activeOrganizationId).toBe('free');
    expect(useAuthStore.getState().isPro).toBe(false);
    expect(savedOrgMessages()).toHaveLength(0);
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.LOCAL } as any);
  });

  it('saves the active org for other files unless persist is false', async () => {
    await loadOrganizations();
    const messageSpy = jest.mocked(AsyncMessageChannel.ReactInstance.message);
    messageSpy.mockClear();

    useAuthStore.getState().setActiveOrganization('free', { persist: false });
    expect(useAuthStore.getState().activeOrganizationId).toBe('free');
    expect(messageSpy).not.toHaveBeenCalled();

    useAuthStore.getState().setActiveOrganization('paid');
    expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({ activeOrganizationId: 'paid' }));
  });

  it('remembers the org picked in Subscription for the session, not the one a file makes active', async () => {
    useAuthStore.setState({ activeOrganizationId: 'paid', pickedOrganizationId: null });
    await useAuthStore.getState().fetchUserData(tokens);
    // The choice saved for all files isn't a pick made in this session.
    expect(useAuthStore.getState().pickedOrganizationId).toBeNull();

    useAuthStore.getState().setActiveOrganization('trial');
    useAuthStore.getState().setActiveOrganization('free', { persist: false });
    expect(useAuthStore.getState().activeOrganizationId).toBe('free');
    expect(useAuthStore.getState().pickedOrganizationId).toBe('trial');

    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().pickedOrganizationId).toBeNull();
  });

  it('labels plans from plan_status', async () => {
    await loadOrganizations();
    const label = (id: string) => getPlanDisplayName(useAuthStore.getState().organizations.find((o) => o.id === id)?.subscription);
    expect(label('free')).toBe('Free');
    expect(label('paid')).toBe('Essential');
    expect(label('trial')).toBe('Essential Trial');
    expect(label('partner')).toBe('Partners');
    expect(label('variables')).toBe('Variables');
    expect(label('lapsed')).toBe('Free');
    expect(label('noplan')).toBe('No plan');
  });

  it('keeps plan_type from the payload', async () => {
    await loadOrganizations();
    const org = useAuthStore.getState().organizations.find((o) => o.id === 'variables');
    expect(org?.subscription?.plan_type).toBe('variables');
  });

  // Shape of GET /api/v1/projects (studio-on-rails ProjectsController#index).
  it('keeps each project\'s avatar seed and image, so its card shows the avatar Studio shows', async () => {
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const href = String(url);
      if (href.endsWith('/api/v1/auth/me')) return jsonResponse({ data: { id: 'user-1', attributes: { email: 'a@b.c' } } });
      if (href.endsWith('/api/v1/organizations')) return jsonResponse(organizationsResponse);
      if (href.includes('/api/v1/projects?organization_id=paid')) {
        return jsonResponse({
          data: [
            { type: 'projects', id: 'p1', attributes: { name: 'One', avatar_seed: 'a1b2c3d4e5f6', image_url: null } },
            {
              type: 'projects',
              id: 'p2',
              attributes: {
                name: 'Two', avatar_seed: 'b2', image_url: 'https://example.com/two.png', themes_simple_view_active: true,
              },
            },
          ],
        });
      }
      return jsonResponse({ data: [] });
    }) as unknown as typeof fetch;
    useAuthStore.setState({ oauthTokens: { accessToken: 'token' } as any });

    await loadOrganizations();
    await useAuthStore.getState().fetchProjects('paid');

    const projects = useAuthStore.getState().organizations.find((o) => o.id === 'paid')?.projects.data;
    expect(projects).toEqual([
      expect.objectContaining({ id: 'p1', avatarSeed: 'a1b2c3d4e5f6', imageUrl: undefined }),
      expect.objectContaining({
        id: 'p2', avatarSeed: 'b2', imageUrl: 'https://example.com/two.png', themesSimpleViewActive: true,
      }),
    ]);
    expect(projects?.[0]).not.toHaveProperty('themesSimpleViewActive');
  });
});

describe('useAuthStore refreshTokens with other files open', () => {
  const tokens = (name: string, expiresInMs: number) => ({
    accessToken: `${name}-access`, refreshToken: `${name}-refresh`, tokenType: 'Bearer', expiresAt: Date.now() + expiresInMs,
  });
  const HOUR = 60 * 60 * 1000;
  let stored: ReturnType<typeof tokens> | null | undefined;

  beforeEach(() => {
    stored = undefined;
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation(async (msg: any) => (
      msg.type === AsyncMessageTypes.GET_OAUTH_TOKENS ? { oauthTokens: stored } : undefined
    ) as any);
    jest.spyOn(TokenRefreshManager, 'refreshTokens').mockImplementation(async (current) => tokens(`${current.refreshToken}-renewed`, 24 * HOUR));
    useAuthStore.setState({ oauthTokens: tokens('mine', -1000), isAuthenticated: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the pair another file already renewed, instead of renewing a rotated token', async () => {
    stored = tokens('other-file', HOUR);

    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(useAuthStore.getState().oauthTokens).toEqual(stored);
  });

  it('renews with the stored refresh token when the stored pair is about to expire too', async () => {
    stored = tokens('other-file', -1000);

    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).toHaveBeenCalledWith(stored, expect.any(String));
    expect(useAuthStore.getState().oauthTokens?.refreshToken).toBe('other-file-refresh-renewed-refresh');
  });

  it('renews its own pair when the stored one is the same, and saves the result', async () => {
    stored = tokens('mine', -1000);

    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).toHaveBeenCalledTimes(1);
    expect(AsyncMessageChannel.ReactInstance.message).toHaveBeenCalledWith(expect.objectContaining({
      type: AsyncMessageTypes.SET_OAUTH_TOKENS,
      oauthTokens: expect.objectContaining({ refreshToken: 'mine-refresh-renewed-refresh' }),
    }));
  });

  it('renews its own pair when the stored tokens cannot be read', async () => {
    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).toHaveBeenCalledWith(expect.objectContaining({ refreshToken: 'mine-refresh' }), expect.any(String));
  });

  it('does nothing when this file signed out while the stored tokens were read', async () => {
    jest.mocked(AsyncMessageChannel.ReactInstance.message).mockImplementation(async (msg: any) => {
      if (msg.type !== AsyncMessageTypes.GET_OAUTH_TOKENS) return undefined as any;
      useAuthStore.setState({ oauthTokens: null });
      return { oauthTokens: tokens('mine', -1000) } as any;
    });

    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(useAuthStore.getState().oauthTokens).toBeNull();
  });

  it('does not renew again when this file renewed while the stored tokens were read', async () => {
    const renewed = tokens('renewed-here', HOUR);
    jest.mocked(AsyncMessageChannel.ReactInstance.message).mockImplementation(async (msg: any) => {
      if (msg.type !== AsyncMessageTypes.GET_OAUTH_TOKENS) return undefined as any;
      useAuthStore.setState({ oauthTokens: renewed });
      return { oauthTokens: renewed } as any;
    });

    await useAuthStore.getState().refreshTokens();

    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(useAuthStore.getState().oauthTokens).toEqual(renewed);
  });

  it('signs out when another file signed out', async () => {
    stored = null;

    await expect(useAuthStore.getState().refreshTokens()).rejects.toMatchObject({ kind: 'fatal' });
    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(useAuthStore.getState().oauthTokens).toBeNull();
  });

  it('signs out instead of sending the expired token again when there is no refresh token', async () => {
    useAuthStore.setState({ oauthTokens: { ...tokens('mine', -1000), refreshToken: '' } });

    await expect(useAuthStore.getState().refreshTokens()).rejects.toBeInstanceOf(RefreshError);
    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(useAuthStore.getState().oauthTokens).toBeNull();
  });
});

describe('useAuthStore fetchProjects', () => {
  const HOUR = 60 * 60 * 1000;
  const tokens = (name: string, expiresInMs: number) => ({
    accessToken: `${name}-access`, refreshToken: `${name}-refresh`, tokenType: 'Bearer', expiresAt: Date.now() + expiresInMs,
  });
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue(undefined as any);
    jest.spyOn(TokenRefreshManager, 'refreshTokens').mockImplementation(async () => tokens('renewed', 24 * HOUR));
    global.fetch = jest.fn(async () => jsonResponse({ data: [{ id: 'p1', name: 'Project 1' }] })) as any;
    useAuthStore.setState({ isAuthenticated: true, organizations: [], activeOrganization: null });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const sentToken = () => ((global.fetch as jest.Mock).mock.calls[0][1].headers as Record<string, string>).Authorization;

  it('renews an expired sign-in before listing projects', async () => {
    useAuthStore.setState({ oauthTokens: tokens('mine', -1000) });

    await useAuthStore.getState().fetchProjects('org-1');

    expect(TokenRefreshManager.refreshTokens).toHaveBeenCalledTimes(1);
    expect(sentToken()).toBe('Bearer renewed-access');
  });

  it('uses a live token as is', async () => {
    useAuthStore.setState({ oauthTokens: tokens('mine', HOUR) });

    await useAuthStore.getState().fetchProjects('org-1');

    expect(TokenRefreshManager.refreshTokens).not.toHaveBeenCalled();
    expect(sentToken()).toBe('Bearer mine-access');
  });

  it('does not send the expired token when the renewal fails', async () => {
    useAuthStore.setState({ oauthTokens: tokens('mine', -1000) });
    jest.mocked(TokenRefreshManager.refreshTokens).mockRejectedValue(new RefreshError('transient', 'offline'));

    await useAuthStore.getState().fetchProjects('org-1');

    expect(global.fetch).not.toHaveBeenCalled();
  });
});
