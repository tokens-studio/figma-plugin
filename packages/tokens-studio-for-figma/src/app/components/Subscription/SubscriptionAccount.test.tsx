import React from 'react';
import { act } from 'react-dom/test-utils';
import userEvent from '@testing-library/user-event';
import { render, resetStore, screen } from '../../../../tests/config/setupTest';
import SubscriptionAccount from './SubscriptionAccount';
import { useAuthStore } from '@/app/store/useAuthStore';
import type { Organization, UserData } from '@/types/oauth';
import enSubscription from '@/i18n/lang/en/subscription.json';

const user: UserData = {
  id: 'user-1',
  uuid: 'user-1',
  firstName: 'Test',
  lastName: 'User',
  email: 'test.user@example.com',
  avatar: '',
  fullName: 'Test User',
};

const makeOrg = (id: string, avatarUrl?: string): Organization => ({
  id,
  name: `Org ${id}`,
  avatarUrl,
  subscription: { id: `sub-${id}`, plan: { id: '', name: 'Essential' } },
  projects: { data: [] },
});

const withLogo = makeOrg('with-logo', 'https://example.com/logo.png');
const withoutLogo = makeOrg('without-logo');
const withSeed = { ...makeOrg('with-seed'), avatarSeed: 'a1b2c3d4e5f6' };

function signIn(activeOrganization: Organization) {
  useAuthStore.setState({
    isAuthenticated: true,
    user,
    organizations: [withLogo, withoutLogo, withSeed],
    activeOrganization,
    activeOrganizationId: activeOrganization.id,
  });
}

describe('SubscriptionAccount', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    act(() => {
      useAuthStore.setState({
        isAuthenticated: false, user: null, organizations: [], activeOrganization: null, activeOrganizationId: null,
      });
    });
  });

  describe('signed in to Studio', () => {
    it('leads the org dropdown trigger with the org\'s generated avatar when it has no image', () => {
      signIn(withoutLogo);
      render(<SubscriptionAccount />);

      const trigger = screen.getByTestId('subscription-org-trigger');
      const avatar = trigger.querySelector('[data-testid="generated-avatar"]');
      expect(avatar).toHaveAttribute('data-seed', 'without-logo');
    });

    it('leads each org in the dropdown with its image, or the avatar Studio generates for it', async () => {
      signIn(withoutLogo);
      render(<SubscriptionAccount />);

      await act(async () => {
        screen.getByTestId('subscription-org-trigger').focus();
        await userEvent.keyboard('[Enter]');
      });

      const items = await screen.findAllByTestId(/^subscription-org-item-/);
      expect(items).toHaveLength(3);

      const logoItem = screen.getByTestId('subscription-org-item-with-logo');
      const logo = logoItem.querySelector('img') as HTMLElement;
      expect(logo).toHaveAttribute('src', 'https://example.com/logo.png');
      expect(logoItem.firstElementChild).toContainElement(logo);

      // Studio draws an org without an image from its id.
      const plainItem = screen.getByTestId('subscription-org-item-without-logo');
      expect(plainItem.querySelector('[data-testid="generated-avatar"]')).toHaveAttribute('data-seed', 'without-logo');
      expect(plainItem.firstElementChild).toContainElement(plainItem.querySelector('[data-testid="generated-avatar"]') as HTMLElement);

      // A seed from the API wins over the id.
      const seededItem = screen.getByTestId('subscription-org-item-with-seed');
      expect(seededItem.querySelector('[data-testid="generated-avatar"]')).toHaveAttribute('data-seed', 'a1b2c3d4e5f6');
    });

    it('labels the org button "Open in Studio" and opens the org in Studio', async () => {
      const open = jest.spyOn(window, 'open').mockImplementation(() => null);
      signIn(withoutLogo);
      render(<SubscriptionAccount />);

      expect(screen.queryByText('manageOrg')).not.toBeInTheDocument();
      const button = screen.getByRole('button', { name: 'openInStudio' });
      await act(async () => {
        await userEvent.click(button);
      });

      expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/organizations\/without-logo$/), '_blank');
      expect(enSubscription.openInStudio).toBe('Open in Studio');
      open.mockRestore();
    });

    it('drops the license key section', () => {
      signIn(withoutLogo);
      render(<SubscriptionAccount />);

      expect(screen.queryByText('licence:licenseKey')).not.toBeInTheDocument();
      expect(screen.queryByText('subscription:signOutToEnterLicense')).not.toBeInTheDocument();
      expect(screen.queryByTestId('settings-license-key-input')).not.toBeInTheDocument();
    });
  });

  describe('signed out', () => {
    it('keeps the license key section', () => {
      render(<SubscriptionAccount />);

      expect(screen.getByText('licence:licenseKey')).toBeInTheDocument();
      expect(screen.getByTestId('settings-license-key-input')).toBeInTheDocument();
    });
  });
});
