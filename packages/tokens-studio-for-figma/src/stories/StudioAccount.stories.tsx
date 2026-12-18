import React from 'react';
import { Provider } from 'react-redux';
import '@/i18n';
import { store } from '@/app/store';
import { useAuthStore } from '@/app/store/useAuthStore';
import SyncSettings from '@/app/components/SyncSettings';
import SubscriptionAccount from '@/app/components/Subscription/SubscriptionAccount';
import { StorageProviderType } from '@/constants/StorageProviderType';
import type { Organization } from '@/types/oauth';

// Made-up account: a user in three orgs, Subscription set to "Design Team", and this file
// connected to a project of "Sandbox".
const subscription = (plan: string, planStatus: string) => ({
  id: `sub-${plan}`,
  plan: { id: plan, name: plan },
  plan_type: 'regular',
  plan_status: planStatus,
  access: ['figma_plugin', 'studio_platform'],
});

const designTeam: Organization = {
  id: '7c1e2a10-4b8f-4e55-9a3d-2f6b1c0d9e11',
  name: 'Design Team',
  subscription: subscription('Essential', 'paid'),
  projects: {
    data: [
      { id: 'p-core', name: 'Core tokens', avatarSeed: 'k3v9x2m7q1' },
      { id: 'p-web', name: 'Web app', avatarSeed: 'r8t4w0z6c2' },
      { id: 'p-brand', name: 'Brand refresh', avatarSeed: 'h5n1b7y3d9' },
    ],
  },
};

const sandbox: Organization = {
  id: 'a2d4f6b8-1c3e-4a5b-8d7f-9e0a1b2c3d4e',
  name: 'Sandbox',
  subscription: subscription('Free', 'free'),
  projects: { data: [{ id: 'p-play', name: 'Playground', avatarSeed: 'm2p6s0u4w8' }] },
};

const marketing: Organization = {
  id: '3f5a7c9e-0b2d-4f6a-8c1e-5d7b9f1a3c5e',
  name: 'Marketing Site',
  subscription: subscription('Essential', 'paid'),
  projects: { data: [{ id: 'p-site', name: 'Website', avatarSeed: 'q9w3e7r1t5' }] },
};

function useFakeAccount() {
  React.useState(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'user', uuid: 'user', firstName: 'Sam', lastName: 'Sample', email: 'sam@example.com', avatar: '', fullName: 'Sam Sample',
      },
      organizations: [designTeam, marketing, sandbox],
      activeOrganization: designTeam,
      activeOrganizationId: designTeam.id,
      activeProject: designTeam.projects.data[0],
    });
    const connected = {
      provider: StorageProviderType.TOKENS_STUDIO_OAUTH,
      internalId: `tokens-studio-${sandbox.id}`,
      name: sandbox.name,
      orgId: sandbox.id,
      id: 'p-play',
    } as const;
    store.dispatch.uiState.setApiData(connected);
    store.dispatch.uiState.setStorage(connected);
    return true;
  });
}

export default {
  title: 'Studio account',
};

export const Settings = () => {
  useFakeAccount();
  return (
    <Provider store={store}>
      <div style={{ width: 400, paddingTop: 16 }}>
        <SyncSettings />
      </div>
    </Provider>
  );
};

export const Subscription = () => {
  useFakeAccount();
  return (
    <Provider store={store}>
      <div style={{ width: 400, height: 640, display: 'flex' }}>
        <SubscriptionAccount />
      </div>
    </Provider>
  );
};
