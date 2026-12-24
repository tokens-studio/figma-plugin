import React from 'react';
import userEvent from '@testing-library/user-event';
import {
  act, render, screen,
} from '../../../../tests/config/setupTest';
import SubscriptionAccount from './SubscriptionAccount';
import { useAuthStore } from '@/app/store/useAuthStore';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import type { Organization, UserData } from '@/types/oauth';

const user: UserData = {
  id: 'user-1',
  uuid: 'user-1',
  firstName: 'Ada',
  lastName: 'Example',
  fullName: 'Ada Example',
  email: 'ada@example.com',
  avatar: '',
};

const makeOrg = (id: string, name: string, avatarUrl?: string): Organization => ({
  id, name, avatarUrl, projects: { data: [] },
});

const acme = makeOrg('org-1', 'Acme');
const globex = makeOrg('org-2', 'Globex', 'https://example.com/globex.png');

describe('SubscriptionAccount', () => {
  const initialState = useAuthStore.getState();
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const logout = jest.fn();
  const setActiveOrganization = jest.fn();

  const signIn = (state: Partial<ReturnType<typeof useAuthStore.getState>> = {}) => useAuthStore.setState({
    isAuthenticated: true,
    user,
    organizations: [acme, globex],
    activeOrganization: acme,
    logout,
    setActiveOrganization,
    ...state,
  });

  afterEach(() => {
    act(() => useAuthStore.setState(initialState, true));
    jest.clearAllMocks();
  });

  afterAll(() => openSpy.mockRestore());

  it('shows the login when signed out', () => {
    render(<SubscriptionAccount />);

    expect(screen.getByText('login')).toBeTruthy();
    expect(screen.queryByText('logout')).toBeNull();
  });

  it('shows the signed-in user and logs out', async () => {
    signIn();
    render(<SubscriptionAccount />);

    expect(screen.getByText('Ada Example')).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.queryByText('login')).toBeNull();

    await userEvent.click(screen.getByText('logout'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('shows the user avatar, or a placeholder when there is no name or avatar', () => {
    signIn({ user: { ...user, avatar: 'https://example.com/ada.png' } });
    const { unmount } = render(<SubscriptionAccount />);
    expect(screen.getByAltText('User avatar').getAttribute('src')).toBe('https://example.com/ada.png');
    unmount();

    signIn({ user: { ...user, fullName: '' } });
    render(<SubscriptionAccount />);
    expect(screen.queryByAltText('User avatar')).toBeNull();
    expect(screen.getByText('studioUser')).toBeTruthy();
    expect(screen.getByText('U')).toBeTruthy();
  });

  it('switches to the organization picked in the menu', async () => {
    signIn();
    render(<SubscriptionAccount />);

    await userEvent.click(screen.getByRole('button', { name: /Acme/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Globex' }));
    expect(setActiveOrganization).toHaveBeenCalledWith('org-2');
  });

  it('opens the active organization in Studio', async () => {
    signIn({ activeOrganization: globex });
    render(<SubscriptionAccount />);

    await userEvent.click(screen.getByText('manageOrg'));
    expect(openSpy).toHaveBeenCalledWith(`https://${TOKENS_STUDIO_APP_URL}/organizations/org-2`, '_blank');
  });

  it('hides the organization section without an organization', () => {
    signIn({ organizations: [], activeOrganization: null });
    render(<SubscriptionAccount />);

    expect(screen.getByText('Ada Example')).toBeTruthy();
    expect(screen.queryByText('manageOrg')).toBeNull();
  });
});
