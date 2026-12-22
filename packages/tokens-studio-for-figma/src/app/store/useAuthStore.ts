import { create } from 'zustand';
import { OAuthService } from '../services/OAuthService';
import { TokenRefreshManager } from '../services/TokenRefreshManager';
import { RefreshError } from '../services/RefreshError';
import { OAuthError } from '@/types/OAuthError';
import type {
  OAuthTokens, UserData, Organization, Project,
} from '@/types/oauth';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { store } from '@/app/store';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { isProOrganization } from '@/utils/tokensStudio/organizationAccess';
import { isTokensStudioOAuthType } from '@/utils/is';
import { readThemesSimpleViewActive } from '@/utils/tokensStudio/simpleView';

interface DeviceCodeState {
  userCode: string;
  verificationUri: string;
  expiresAt: number; // Unix timestamp
}

interface AuthState {
  isAuthenticated: boolean;
  oauthTokens: OAuthTokens | null;
  user: UserData | null;
  organizations: Organization[];
  activeOrganizationId: string | null;
  activeOrganization: Organization | null;
  // The org picked in Subscription during this session. Applying a project changes the active org, not this one.
  pickedOrganizationId: string | null;
  activeProject: Project | null;
  error: string | null;
  isLoading: boolean;
  isPro: boolean;
  deviceCode: DeviceCodeState | null; // Device code info for UI display
  deviceCodeAbortController: AbortController | null;
  loginWithOAuth: () => Promise<void>;
  logout: () => Promise<void>;
  setError: (error: string | null) => void;
  // `persist: false` keeps the change to this session, without replacing the org saved for other files.
  setActiveOrganization: (orgId: string, options?: { persist?: boolean }) => void;
  setActiveProject: (projectId: string) => void;
  setOAuthTokens: (tokens: OAuthTokens | null) => Promise<void>;
  // `fileOrganizationId`: the org the open file syncs with. Startup passes it, since the file's storage isn't in the
  // store yet; otherwise it's read from the store.
  fetchUserData: (tokens: OAuthTokens, persistedProjectId?: string, fileOrganizationId?: string) => Promise<void>;
  fetchProjects: (orgId: string, persistedProjectId?: string) => Promise<void>;
  refreshTokens: () => Promise<void>;
}

/**
 * The tokens saved in Figma's client storage, which every open file shares: null when no
 * one is signed in, undefined when they could not be read.
 */
async function readStoredOAuthTokens(): Promise<OAuthTokens | null | undefined> {
  try {
    const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_OAUTH_TOKENS });
    return result?.oauthTokens;
  } catch (error) {
    console.warn('Could not read the stored Tokens Studio sign-in:', error);
    return undefined;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  isAuthenticated: false,
  oauthTokens: null,
  user: null,
  organizations: [],
  activeOrganizationId: null,
  activeOrganization: null,
  pickedOrganizationId: null,
  activeProject: null,
  error: null,
  isLoading: false,
  isPro: false,
  deviceCode: null,
  deviceCodeAbortController: null,
  loginWithOAuth: async () => {
    set({ isLoading: true, error: null, deviceCode: null });

    try {
      const studioUrl = TOKENS_STUDIO_APP_URL;
      let tokens: OAuthTokens;

      if (OAuthService.usesDeviceCodeFlow(studioUrl)) {
        // Use Device Code Flow
        const deviceAuth = await OAuthService.requestDeviceAuthorization(
          studioUrl,
          'figma_plugin',
          'read write',
        );

        // Store device code info for UI display
        const expiresAt = Date.now() + deviceAuth.expires_in * 1000;
        set({
          deviceCode: {
            userCode: deviceAuth.user_code,
            verificationUri: deviceAuth.verification_uri,
            expiresAt,
          },
        });

        // Open verification URL in new window
        const urlToOpen = deviceAuth.verification_uri_complete || deviceAuth.verification_uri;
        if (urlToOpen) {
          window.open(urlToOpen, '_blank');
        }

        // Create abort controller for cancellation
        const abortController = new AbortController();
        set({ deviceCodeAbortController: abortController });

        // Poll for token (this will wait until user authorizes)
        tokens = await OAuthService.completeDeviceCodeFlow(
          studioUrl,
          deviceAuth.device_code,
          deviceAuth.interval,
          deviceAuth.expires_in,
          'figma_plugin',
          abortController.signal,
        );

        // Clear device code state and abort controller
        set({ deviceCode: null, deviceCodeAbortController: null });
      } else {
        // Fallback or old PKCE Flow
        const result = await OAuthService.performPKCEFlow(studioUrl);
        tokens = result.tokens;
      }

      // POLL FOR TOKEN ... (already handled above)

      await get().fetchUserData(tokens);
      await get().setOAuthTokens(tokens);
    } catch (error) {
      let errorMessage = 'OAuth login failed';
      if (error instanceof OAuthError) {
        errorMessage = error.getUserMessage();
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }

      set({
        isAuthenticated: false,
        oauthTokens: null,
        deviceCode: null,
        deviceCodeAbortController: null,
        error: errorMessage,
        isLoading: false,
      });
      throw error;
    }
  },

  logout: async () => {
    // Reset state
    set({
      isAuthenticated: false,
      oauthTokens: null,
      user: null,
      organizations: [],
      activeOrganizationId: null,
      activeOrganization: null,
      pickedOrganizationId: null,
      activeProject: null,
      isPro: false,
      deviceCode: null,
      error: null,
    });
    await get().setOAuthTokens(null);
  },

  setError: (error: string | null) => {
    if (error === null) {
      // If clearing error, also cancel any in-progress device code flow
      const controller = get().deviceCodeAbortController;
      if (controller) {
        controller.abort();
      }
      set({
        error: null, isLoading: false, deviceCode: null, deviceCodeAbortController: null,
      });
    } else {
      set({ error });
    }
  },

  setActiveOrganization: (orgId: string, { persist = true } = {}) => {
    set((state) => {
      const org = state.organizations.find((o) => o.id === orgId) || null;

      if (org && persist) {
        AsyncMessageChannel.ReactInstance.message({
          type: AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID,
          activeOrganizationId: org.id,
        });
      }

      return {
        activeOrganization: org,
        activeOrganizationId: org?.id || null,
        ...(org && persist ? { pickedOrganizationId: org.id } : {}),
        activeProject: org?.projects?.data?.[0] || null,
        isPro: isProOrganization(org),
      };
    });
    // Fetch projects if needed
    get().fetchProjects(orgId);
  },

  setActiveProject: (projectId: string) => {
    set((state) => {
      const project = state.activeOrganization?.projects?.data?.find((p) => p.id === projectId) || null;
      return { activeProject: project };
    });
  },

  setOAuthTokens: async (tokens: OAuthTokens | null) => {
    set({ oauthTokens: tokens, isAuthenticated: !!tokens });
    // Wait for the write, so a refresh that reads the stored tokens next sees these.
    await AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.SET_OAUTH_TOKENS,
      oauthTokens: tokens,
    });
  },

  fetchUserData: async (tokens: OAuthTokens, persistedProjectId?: string, fileOrganizationId?: string) => {
    let currentTokens = tokens;
    if (OAuthService.needsRefresh(currentTokens)) {
      try {
        await get().refreshTokens();
        currentTokens = get().oauthTokens!;
      } catch (err) {
        console.error('Failed to refresh tokens during fetchUserData', err);
        // Continue with old tokens, might fail but we already have an error handler
      }
    }
    const studioUrl = TOKENS_STUDIO_APP_URL;
    const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);

    try {
      // 1. Fetch User Data
      const userResponse = await fetch(`${apiBaseUrl}/api/v1/auth/me`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${currentTokens.accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!userResponse.ok) {
        throw new Error(`Failed to fetch user data: ${userResponse.status}`);
      }

      const resJson = await userResponse.json();
      const userDataRaw: Record<string, any> = resJson.data || resJson;
      const attrs = userDataRaw.attributes || userDataRaw;

      const user: UserData = {
        id: (userDataRaw.id as string) || (userDataRaw.uuid as string) || '',
        uuid: (userDataRaw.uuid as string) || (userDataRaw.id as string) || '',
        firstName: (attrs.first_name as string) || (attrs.firstName as string) || '',
        lastName: (attrs.last_name as string) || (attrs.lastName as string) || '',
        email: (attrs.email as string) || '',
        avatar: (attrs.avatar_url as string) || (attrs.avatar as string) || (attrs.logo_url as string) || '',
        fullName:
          (attrs.full_name as string)
          || (attrs.fullName as string)
          || `${(attrs.first_name as string) || (attrs.firstName as string) || ''} ${(attrs.last_name as string) || (attrs.lastName as string) || ''}`.trim()
          || (attrs.name as string)
          || '',
      };

      // 2. Fetch Organizations Data
      let organizations: Organization[] = [];

      try {
        const orgsResponse = await fetch(`${apiBaseUrl}/api/v1/organizations`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${currentTokens.accessToken}`,
            'Content-Type': 'application/json',
          },
        });

        if (orgsResponse.ok) {
          const orgsDataRaw = await orgsResponse.json();

          let orgsArray: any[] = [];
          if (Array.isArray(orgsDataRaw)) {
            orgsArray = orgsDataRaw;
          } else if (orgsDataRaw.organizations) {
            orgsArray = Array.isArray(orgsDataRaw.organizations) ? orgsDataRaw.organizations : (orgsDataRaw.organizations.data || []);
          } else if (orgsDataRaw.data) {
            orgsArray = Array.isArray(orgsDataRaw.data) ? orgsDataRaw.data : [];
          }

          organizations = orgsArray.map((org: any) => {
            const sub = (org.type && org.attributes ? org.attributes.subscription : org.subscription) || {};

            // Plan name mapping
            const rawPlanName = sub.current_plan || sub.plan?.name || 'No plan';
            // Capitalize first letter
            let planName = rawPlanName.charAt(0).toUpperCase() + rawPlanName.slice(1);
            if (sub.plan_status === 'trialing') {
              planName = `${planName} Trial`;
            }

            // Billing date mapping
            let billingDate = sub.trial_ends_at || sub.billing_date || sub.billingDate || 'Endless';
            if (billingDate && billingDate !== 'Endless') {
              try {
                billingDate = new Date(billingDate).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                });
              } catch (e) {
                // Keep original if parsing fails
              }
            }

            // Price mapping
            let price = sub.price || sub.amount || sub.billing_amount;
            if (!price && rawPlanName.toLowerCase() === 'organisation') {
              price = '€599.00'; // Fallback observed in dashboard
            } else if (!price) {
              price = 'Free';
            }

            // Seats mapping
            const editorTotal = sub.editor_seats_total || sub.editorSeatsTotal || sub.seats_total || sub.seats || 0;
            const editorUsed = sub.editor_seats_used || sub.editorSeatsUsed || sub.seats_used || 0;
            const viewerTotal = sub.viewer_seats_total || sub.viewerSeatsTotal || 0;
            const viewerUsed = sub.viewer_seats_used || sub.viewerSeatsUsed || 0;

            return {
              id: org.type && org.attributes ? (org.id || '') : (org.uuid || org.id || ''),
              uuid: org.type && org.attributes ? (org.id || '') : (org.uuid || org.id || ''),
              name: org.type && org.attributes ? (org.attributes.name || '') : (org.name || ''),
              slug: org.type && org.attributes ? (org.attributes.slug || '') : (org.slug || ''),
              current_user_seat_type: org.type && org.attributes ? (org.attributes.current_user_seat_type || '') : (org.current_user_seat_type || ''),
              avatarUrl: org.type && org.attributes ? (org.attributes.logo_url || org.attributes.avatar_url || '') : (org.avatar_url || org.avatar || org.logo_url || ''),
              avatarSeed: (org.type && org.attributes ? org.attributes.avatar_seed : org.avatar_seed) || undefined,
              subscription: {
                ...sub,
                plan: {
                  id: sub.plan?.id || '',
                  name: planName,
                },
                price,
                billingDate,
                editor_seats_total: editorTotal,
                editor_seats_used: editorUsed,
                viewer_seats_total: viewerTotal,
                viewer_seats_used: viewerUsed,
              },
              projects: (org.type && org.attributes ? org.attributes.projects : org.projects) || { data: [] },
            };
          });
        }
      } catch (err) {
        console.warn('Could not fetch organizations via new backend, fallback missing depending on API.', err);
      }

      // A file synced with Studio uses the org it syncs with, so Pro and plan come from that org. Other files use the
      // org picked in Settings, which is shared across files. Without a usable pick, prefer an org that grants Pro:
      // someone in both a paid and a Free org then gets Pro in local and Git files without picking it first.
      const { storageType } = store.getState().uiState;
      const fileOrgId = fileOrganizationId ?? (isTokensStudioOAuthType(storageType) ? storageType.orgId : undefined);
      const savedId = get().activeOrganizationId;
      const fileOrganization = organizations.find((o) => o.id === fileOrgId);
      const savedOrganization = organizations.find((o) => o.id === savedId);
      const activeOrganization = fileOrganization
        || savedOrganization
        || organizations.find(isProOrganization)
        || organizations[0]
        || null;

      const defaultProject = activeOrganization?.projects?.data?.find((p) => p.id === persistedProjectId) || activeOrganization?.projects?.data?.[0] || null;

      set({
        user,
        organizations,
        activeOrganization,
        activeOrganizationId: activeOrganization?.id || null,
        activeProject: defaultProject,
        isPro: isProOrganization(activeOrganization),
        isLoading: false,
        isAuthenticated: true,
      });

      if (activeOrganization) {
        await get().fetchProjects(activeOrganization.id, persistedProjectId);

        // Remember a pick only when none of the user's is usable, and never the file's org: that one is per file.
        if (!savedOrganization && activeOrganization !== fileOrganization) {
          AsyncMessageChannel.ReactInstance.message({
            type: AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID,
            activeOrganizationId: activeOrganization.id,
          });
        }
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      set({ error: (error as Error).message, isLoading: false, isAuthenticated: false });
    }
  },

  fetchProjects: async (orgId: string, persistedProjectId?: string) => {
    if (!get().oauthTokens) return;
    if (OAuthService.needsRefresh(get().oauthTokens!)) {
      try {
        await get().refreshTokens();
      } catch (err) {
        console.warn('Failed to refresh tokens before fetching projects:', err);
        return;
      }
    }
    const { oauthTokens } = get();
    if (!oauthTokens) return;

    const studioUrl = TOKENS_STUDIO_APP_URL;
    const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);

    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/projects?organization_id=${orgId}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${oauthTokens.accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const projectsDataRaw = await response.json();
        let projectsArray: any[] = [];
        if (Array.isArray(projectsDataRaw)) {
          projectsArray = projectsDataRaw;
        } else if (projectsDataRaw.data) {
          projectsArray = Array.isArray(projectsDataRaw.data) ? projectsDataRaw.data : [];
        }

        const projects: Project[] = projectsArray.map((p: any) => ({
          id: p.id || p.uuid || '',
          name: p.name || (p.attributes?.name) || '',
          slug: p.slug || (p.attributes?.slug) || '',
          avatarSeed: p.avatar_seed || p.attributes?.avatar_seed || undefined,
          imageUrl: p.image_url || p.attributes?.image_url || undefined,
          ...(readThemesSimpleViewActive(p) ? { themesSimpleViewActive: true } : {}),
        }));

        set((state) => {
          // Update the organization in the list and active organization if it matches
          const updatedOrganizations = state.organizations.map((org) => {
            if (org.id === orgId) {
              return { ...org, projects: { data: projects } };
            }
            return org;
          });

          const updatedActiveOrg = state.activeOrganization?.id === orgId
            ? { ...state.activeOrganization, projects: { data: projects } }
            : state.activeOrganization;

          return {
            organizations: updatedOrganizations,
            activeOrganization: updatedActiveOrg,
            activeProject: (state.activeOrganization?.id === orgId) ? (projects.find((p) => p.id === persistedProjectId) || projects[0] || null) : state.activeProject,
          };
        });
      }
    } catch (err) {
      console.warn('Failed to fetch projects:', err);
    }
  },

  refreshTokens: async () => {
    const { oauthTokens } = get();
    if (!oauthTokens) return;

    try {
      // Every open file shares the stored tokens but keeps its own copy in memory. Renewing with
      // a refresh token another file has already rotated counts as reuse on the server, which
      // ends the sign-in everywhere, so start from the stored pair.
      const stored = await readStoredOAuthTokens();
      // The read is async: this file may have signed out or renewed meanwhile.
      const current = get().oauthTokens;
      if (!current) return;
      if (current !== oauthTokens && !OAuthService.needsRefresh(current)) return;
      if (stored === null) {
        throw new RefreshError('fatal', 'Signed out of Tokens Studio in another file');
      }
      const latest = stored ?? current;
      if (latest.refreshToken !== current.refreshToken && !OAuthService.needsRefresh(latest)) {
        set({ oauthTokens: latest, isAuthenticated: true });
        return;
      }
      if (!latest.refreshToken) {
        throw new RefreshError('fatal', 'No refresh token stored for Tokens Studio');
      }

      const studioUrl = TOKENS_STUDIO_APP_URL;
      const newTokens = await TokenRefreshManager.refreshTokens(latest, studioUrl);
      await get().setOAuthTokens(newTokens);
    } catch (error) {
      console.error('Failed to refresh tokens:', error);
      // Only logout on fatal errors (invalid_grant, invalid_token, etc.).
      // Transient errors (network, 5xx) keep the session so a later attempt can succeed.
      if (error instanceof RefreshError && error.kind === 'fatal') {
        await get().logout();
      }
      throw error;
    }
  },
}));
