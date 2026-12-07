import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import LaunchScreen from '../LaunchScreen/LaunchScreen';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';

describe('LaunchScreen', () => {
  it('calls the matching handler for each button', () => {
    const onCreateAccount = jest.fn();
    const onLogIn = jest.fn();
    const onContinueWithoutAccount = jest.fn();
    const { getByTestId } = render(
      <LaunchScreen
        onCreateAccount={onCreateAccount}
        onLogIn={onLogIn}
        onContinueWithoutAccount={onContinueWithoutAccount}
      />,
    );

    fireEvent.click(getByTestId('launch-screen-create-account'));
    fireEvent.click(getByTestId('launch-screen-log-in'));
    fireEvent.click(getByTestId('launch-screen-continue'));

    expect(onCreateAccount).toHaveBeenCalledTimes(1);
    expect(onLogIn).toHaveBeenCalledTimes(1);
    expect(onContinueWithoutAccount).toHaveBeenCalledTimes(1);
  });

  it('disables Log In while logging in and shows the login error', () => {
    const { getByTestId, getByRole } = render(<LaunchScreen isLoggingIn error="Login failed" />);

    expect(getByTestId('launch-screen-log-in')).toHaveProperty('disabled', true);
    expect(getByRole('alert').textContent).toBe('Login failed');
  });

  it('loads the animation from the Studio host of this build', () => {
    const { getByTestId } = render(<LaunchScreen />);

    expect(getByTestId('launch-screen-animation').getAttribute('src'))
      .toBe(`https://${TOKENS_STUDIO_APP_URL}/figma-plugin/launch-screen-v1.webm`);
  });

  it('renders the footer links', () => {
    const { getByText } = render(<LaunchScreen />);

    expect(getByText('joinSlackShort').closest('a')?.getAttribute('href')).toBe('https://tokens.studio/slack');
    expect(getByText('docs').closest('a')?.getAttribute('target')).toBe('_blank');
    expect(getByText('reportIssue').closest('a')?.getAttribute('href')).toBe('https://github.com/tokens-studio/figma-plugin/issues');
  });
});
