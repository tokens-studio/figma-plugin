import React from 'react';
import { Provider } from 'react-redux';
import { renderHook } from '@testing-library/react';
import { createMockStore } from '../../../../tests/config/setupTest';
import { useStudioExportUrl } from './useStudioExportUrl';
import { useAuthStore } from '@/app/store/useAuthStore';
import { StorageProviderType } from '@/constants/StorageProviderType';
import type { Organization } from '@/types/oauth';

const makeOrg = (id: string, subscription: Partial<NonNullable<Organization['subscription']>>): Organization => ({
  id,
  name: `Org ${id}`,
  current_user_seat_type: 'EDITOR',
  subscription: { id: `sub-${id}`, plan: { id: '', name: 'Team' }, ...subscription },
  projects: { data: [{ id: `project-${id}`, name: `Project ${id}` }] },
});

const syncedWith = (orgId: string) => ({
  provider: StorageProviderType.TOKENS_STUDIO_OAUTH, internalId: `tokens-studio-${orgId}`, orgId, id: `project-${orgId}`, name: 'Org',
});

const render = (storageType: Record<string, unknown>) => {
  const mockStore = createMockStore({ uiState: { storageType } as any });
  return renderHook(() => useStudioExportUrl(), {
    wrapper: ({ children }: { children: React.ReactNode }) => <Provider store={mockStore}>{children}</Provider>,
  }).result.current;
};

describe('useStudioExportUrl', () => {
  beforeEach(() => {
    useAuthStore.setState({
      organizations: [
        makeOrg('team', { access: ['studio_platform', 'figma_plugin'], plan_type: 'regular', plan_status: 'paid' }),
        makeOrg('free', { access: ['studio_platform'], plan_type: 'free', plan_status: 'free' }),
      ],
    });
  });

  it('links a paid user in a synced file to the project exports', () => {
    expect(render(syncedWith('team'))).toMatch(/\/projects\/project-team\/exports$/);
  });

  it('shows the steps to a Free org', () => {
    expect(render(syncedWith('free'))).toBeNull();
  });

  it('shows the steps in a file that does not sync with Studio', () => {
    expect(render({ provider: StorageProviderType.LOCAL })).toBeNull();
  });
});
