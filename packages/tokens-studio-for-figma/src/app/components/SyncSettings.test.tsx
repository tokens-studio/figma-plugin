import React from 'react';
import { Provider } from 'react-redux';
import { act } from 'react-dom/test-utils';
import userEvent from '@testing-library/user-event';
import {
  createMockStore,
  render,
} from '../../../tests/config/setupTest';
import SyncSettings from './SyncSettings';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { GitHubStorageType, StorageTypeCredential } from '@/types/StorageType';
import { useAuthStore } from '@/app/store/useAuthStore';
import type { Organization } from '@/types/oauth';

const mockConfirm = jest.fn();

jest.mock('../hooks/useConfirm', () => ({
  __esModule: true,
  default: () => ({
    confirm: mockConfirm,
  }),
}));

describe('ConfirmDialog', () => {
  const defaultStore = {
    uiState: {
      localApiState: {
        branch: 'main',
        filePath: 'data/tokens.json',
        id: 'six7/figma-tokens',
        provider: 'github' as StorageProviderType,
      },
      storageType: {
        branch: 'main',
        filePath: 'data/tokens.json',
        id: 'six7/figma-tokens',
        provider: 'github',
      } as GitHubStorageType,
      apiProviders: [
        {
          branch: 'main',
          filePath: 'data/tokens.json',
          id: 'six7/figma-tokens',
          provider: 'github',
        } as StorageTypeCredential<GitHubStorageType>,
      ],
    },
  };

  it('should return sync settings and stored Providers', async () => {
    const mockStore = createMockStore(defaultStore);
    const result = render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );
    expect(result.queryByText('syncProviders')).toBeInTheDocument();
    expect(result.queryByText('localDocument')).toBeInTheDocument();
  });

  it('can convert to localStorage', async () => {
    const mockStore = createMockStore(defaultStore);
    mockConfirm.mockImplementationOnce(() => (
      Promise.resolve(true)
    ));
    const result = render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );

    await act(async () => {
      result.queryAllByText('apply')[0]?.click();
    });

    expect(mockStore.getState().uiState.localApiState).toEqual({
      provider: 'local',
    });
    expect(mockStore.getState().uiState.storageType).toEqual({
      provider: 'local',
    });
  });

  it('should return EditStorageItemModal when edit remote storage', async () => {
    const mockStore = createMockStore(defaultStore);
    const result = render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );

    await act(async () => {
      const trigger = await result.findByTestId('storage-item-tools-dropdown');
      trigger.focus();
      await userEvent.keyboard('[Enter]');
    });

    await act(async () => {
      const editButton = await result.queryByText('edit');
      editButton?.focus();
      await userEvent.keyboard('[Enter]');
    });

    expect(result.queryByText('editCredentials')).toBeInTheDocument();
  });

  it('should return CreateStorageItemModal when create new remote storage', async () => {
    const mockStore = createMockStore(defaultStore);
    const result = render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );

    await act(async () => {
      const trigger = await result.getByTestId('add-storage-item-button');
      trigger?.focus();
      await userEvent.keyboard('[Enter]');
    });

    await act(async () => {
      const githubButton = await result.getByTestId('add-GitHub-credential');
      githubButton?.focus();
      await userEvent.keyboard('[Enter]');
    });

    expect(result.queryByText('pat')).toBeInTheDocument();
    expect(result.queryByText('repo')).toBeInTheDocument();
    expect(result.queryByText('branch')).toBeInTheDocument();
    expect(result.queryByText('filePath')).toBeInTheDocument();
    expect(result.queryByText('baseUrl')).toBeInTheDocument();
    // expect(result.queryByText('Save Credentials')).toBeInTheDocument();
  });

  it('should not show any beta badges', async () => {
    const mockStore = createMockStore(defaultStore);
    const result = render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );

    await act(async () => {
      const trigger = await result.getByTestId('add-storage-item-button');
      trigger?.focus();
      await userEvent.keyboard('[Enter]');
    });

    const betaBadges = result.queryAllByText('BETA');
    expect(betaBadges.length).toBe(0);
  });

  describe('Tokens Studio orgs', () => {
    const makeOrg = (
      id: string,
      subscription: Partial<NonNullable<Organization['subscription']>>,
      projects: Organization['projects']['data'] = [{ id: `project-${id}`, name: `Project ${id}` }],
    ): Organization => ({
      id,
      name: `Org ${id}`,
      current_user_seat_type: 'EDITOR',
      subscription: { id: `sub-${id}`, plan: { id: '', name: 'Essential' }, ...subscription },
      projects: { data: projects },
    });
    const studioRow = (projectId: string) => `storageitem-${StorageProviderType.TOKENS_STUDIO_OAUTH}-${projectId}`;

    const freeOrg = makeOrg('free', { access: ['studio_platform'], plan_type: 'free', plan_status: 'free' });
    const paidOrg = makeOrg('paid', { access: ['figma_plugin', 'studio_platform'], plan_type: 'regular', plan_status: 'paid' }, [
      { id: 'project-seeded', name: 'Seeded project', avatarSeed: 'a1b2c3d4e5f6' },
      { id: 'project-image', name: 'Project with image', imageUrl: 'https://example.com/project.png' },
    ]);
    const variablesOrg = makeOrg('variables', { access: ['companion', 'studio_platform'], plan_type: 'variables', plan_status: 'paid' });

    const signIn = (activeOrganization: Organization) => {
      useAuthStore.setState({
        isAuthenticated: true,
        organizations: [freeOrg, paidOrg, variablesOrg],
        activeOrganization,
        activeOrganizationId: activeOrganization.id,
      });
    };

    const connectedTo = (org: Organization) => {
      const connected = {
        provider: StorageProviderType.TOKENS_STUDIO_OAUTH,
        internalId: `tokens-studio-${org.id}`,
        name: org.name,
        orgId: org.id,
        id: org.projects.data[0].id,
      };
      return createMockStore({
        uiState: { ...defaultStore.uiState, storageType: connected, localApiState: connected } as any,
      });
    };

    const renderSettings = (mockStore = createMockStore(defaultStore)) => render(
      <Provider store={mockStore}>
        <SyncSettings />
      </Provider>,
    );

    afterEach(() => {
      act(() => {
        useAuthStore.setState({
          isAuthenticated: false, organizations: [], activeOrganization: null, activeOrganizationId: null, pickedOrganizationId: null,
        });
      });
    });

    it('lists only the org activated in Subscription, as one card per project', () => {
      signIn(paidOrg);
      const result = renderSettings();

      expect(result.getByTestId(studioRow('project-seeded'))).toHaveTextContent('Seeded project');
      expect(result.getByTestId(studioRow('project-image'))).toHaveTextContent('Project with image');
      expect(result.queryByTestId(studioRow('project-free'))).not.toBeInTheDocument();
      expect(result.queryByTestId(studioRow('project-variables'))).not.toBeInTheDocument();
      expect(result.queryByTestId('studio-plan-notice-variables')).not.toBeInTheDocument();
    });

    it('leads each project card with the project\'s image or the avatar Studio generates for it', () => {
      signIn(paidOrg);
      const result = renderSettings();

      const seeded = result.getByTestId(studioRow('project-seeded'));
      expect(seeded.querySelector('[data-testid="generated-avatar"]')).toHaveAttribute('data-seed', 'a1b2c3d4e5f6');
      const withImage = result.getByTestId(studioRow('project-image'));
      expect(withImage.querySelector('img')).toHaveAttribute('src', 'https://example.com/project.png');
    });

    it('keeps showing the org this file is connected to when Subscription has another one active', () => {
      signIn(paidOrg);
      const result = renderSettings(connectedTo(freeOrg));

      const connectedRow = result.getByTestId(studioRow('project-free'));
      expect(connectedRow).toHaveTextContent('active');
      expect(result.getByTestId(studioRow('project-seeded'))).not.toHaveTextContent('active');
      expect(result.getByTestId(studioRow('project-image'))).toBeInTheDocument();
      expect(result.queryByTestId('studio-plan-notice-variables')).not.toBeInTheDocument();
    });

    it('keeps the org picked in Subscription listed after a card of the file\'s org is applied', () => {
      signIn(freeOrg);
      const result = renderSettings(connectedTo(freeOrg));
      expect(result.queryByTestId(studioRow('project-seeded'))).not.toBeInTheDocument();

      act(() => useAuthStore.getState().setActiveOrganization('paid'));
      expect(result.getByTestId(studioRow('project-seeded'))).toBeInTheDocument();

      // What Apply does: the file's org becomes active for this file only.
      act(() => useAuthStore.getState().setActiveOrganization('free', { persist: false }));
      expect(useAuthStore.getState().activeOrganizationId).toBe('free');
      expect(result.getByTestId(studioRow('project-seeded'))).toBeInTheDocument();
      expect(result.getByTestId(studioRow('project-image'))).toBeInTheDocument();
      expect(result.getByTestId(studioRow('project-free'))).toHaveTextContent('active');
    });

    it('lists the active org when the picked one is no longer among the user\'s orgs', () => {
      signIn(paidOrg);
      useAuthStore.setState({ pickedOrganizationId: 'left-org' });
      const result = renderSettings();

      expect(result.getByTestId(studioRow('project-seeded'))).toBeInTheDocument();
      expect(result.queryByTestId(studioRow('project-free'))).not.toBeInTheDocument();
    });

    it('marks only the card of the project this file syncs with as active', () => {
      signIn(paidOrg);
      const result = renderSettings(connectedTo(paidOrg));

      expect(result.getByTestId(studioRow('project-seeded'))).toHaveTextContent('active');
      expect(result.getByTestId(studioRow('project-image'))).not.toHaveTextContent('active');
    });

    it.each([
      ['its own name', 'Unlisted project', 'Unlisted project'],
      ['a neutral label when the file stores no name', undefined, 'connectedProject'],
      ['a neutral label when the file stores the org\'s name', 'Org paid', 'connectedProject'],
    ])('keeps an active card for the file\'s project when the org does not list it, under %s', (_, name, expected) => {
      signIn(paidOrg);
      const connected = {
        provider: StorageProviderType.TOKENS_STUDIO_OAUTH,
        internalId: 'tokens-studio-paid',
        name,
        orgId: 'paid',
        id: 'project-unlisted',
      };
      const result = renderSettings(createMockStore({
        uiState: { ...defaultStore.uiState, storageType: connected, localApiState: connected } as any,
      }));

      const card = result.getByTestId(studioRow('project-unlisted'));
      expect(card).toHaveTextContent(expected);
      expect(card).toHaveTextContent('active');
      expect(result.getByTestId(studioRow('project-seeded'))).not.toHaveTextContent('active');
      expect(result.getByTestId(studioRow('project-image'))).not.toHaveTextContent('active');
    });

    it('lists no Studio orgs when signed out', () => {
      useAuthStore.setState({
        isAuthenticated: false, organizations: [paidOrg], activeOrganization: paidOrg, activeOrganizationId: 'paid',
      });
      const result = renderSettings();

      expect(result.queryByTestId(studioRow('project-seeded'))).not.toBeInTheDocument();
    });

    it('shows a notice instead of projects when the activated org is on the Variables plan', () => {
      signIn(variablesOrg);
      const result = renderSettings();

      const notice = result.getByTestId('studio-plan-notice-variables');
      expect(notice).toHaveTextContent('Org variables');
      expect(notice).toHaveTextContent('variablesPlanCantSync');
      expect(notice.querySelector('button')).toBeNull();
      expect(result.queryByTestId(studioRow('project-variables'))).not.toBeInTheDocument();
    });

    describe('an org whose plan can\'t sync', () => {
      const blockedOrg = makeOrg('blocked', { access: [], plan_status: 'expired' }, [
        { id: 'project-blocked-one', name: 'Blocked one' },
        { id: 'project-blocked-two', name: 'Blocked two' },
      ]);

      beforeEach(() => {
        useAuthStore.setState({
          isAuthenticated: true, organizations: [blockedOrg], activeOrganization: blockedOrg, activeOrganizationId: 'blocked',
        });
      });

      it('gets one row with the notice, not one per project', () => {
        const result = renderSettings();

        expect(result.getAllByTestId('storage-item-sync-blocked')).toHaveLength(1);
        const row = result.getByTestId(studioRow(''));
        expect(row).toHaveTextContent('Org blocked');
        expect(row).toHaveTextContent('planCantSync');
        expect(row.querySelector('[data-testid="button-storage-item-apply"]')).toBeDisabled();
        expect(result.queryByTestId(studioRow('project-blocked-one'))).not.toBeInTheDocument();
      });

      it('keeps the active card of the project this file syncs with', () => {
        const result = renderSettings(connectedTo(blockedOrg));

        const card = result.getByTestId(studioRow('project-blocked-one'));
        expect(card).toHaveTextContent('Blocked one');
        expect(card).toHaveTextContent('active');
        expect(card).toHaveTextContent('planCantSyncConnected');
        expect(result.getAllByTestId('storage-item-sync-blocked')).toHaveLength(1);
        expect(result.queryByTestId(studioRow('project-blocked-two'))).not.toBeInTheDocument();
      });
    });

    it('keeps the active row for a file already connected to a Variables-plan org', () => {
      signIn(paidOrg);
      const result = renderSettings(connectedTo(variablesOrg));

      expect(result.queryByTestId('studio-plan-notice-variables')).not.toBeInTheDocument();
      const row = result.getByTestId(studioRow('project-variables'));
      expect(row).toHaveTextContent('active');
      expect(row).toHaveTextContent('planCantSyncConnected');
    });

    it('keeps one row for an org whose projects are not loaded, so Apply can load them', () => {
      const unloaded = makeOrg('unloaded', { access: ['studio_platform'], plan_type: 'free', plan_status: 'free' }, []);
      useAuthStore.setState({
        isAuthenticated: true, organizations: [unloaded], activeOrganization: unloaded, activeOrganizationId: 'unloaded',
      });
      const result = renderSettings();

      expect(result.getByTestId(studioRow(''))).toHaveTextContent('Org unloaded');
    });
  });
});
