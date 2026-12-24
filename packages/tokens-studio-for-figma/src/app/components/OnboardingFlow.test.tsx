import React from 'react';
import { Provider } from 'react-redux';
import OnboardingFlow from './OnboardingFlow';
import {
  render, resetStore, createMockStore, fireEvent,
} from '../../../tests/config/setupTest';

// Hide error calls unless they are expected. This is mainly related to react-modal
jest.spyOn(console, 'error').mockImplementation(() => { });

describe('Settings Component', () => {
  beforeEach(() => {
    resetStore();
  });

  it('renders correctly', async () => {
    const mockStore = createMockStore({
      uiState: {
        lastOpened: 0,
      },
    });

    const result = render(
      <Provider store={mockStore}>
        <OnboardingFlow />
      </Provider>,
    );
    expect(result.getByText('welcome')).toBeInTheDocument();
  });

  it('introduces Studio before the last step', () => {
    const mockStore = createMockStore({
      uiState: {
        lastOpened: 0,
      },
    });

    const result = render(
      <Provider store={mockStore}>
        <OnboardingFlow />
      </Provider>,
    );
    const titles = result.getAllByRole('heading').map((heading) => heading.textContent);
    expect(titles).toEqual(['welcome', 'createTokens', 'reference', 'apply', 'studio', 'knowMore']);

    // Every step before the last has a Next button, the last one closes the flow.
    for (let step = 0; step < titles.length - 1; step += 1) {
      fireEvent.click(result.getByTestId('button-changelog-next'));
    }
    expect(result.queryByTestId('button-changelog-next')).not.toBeInTheDocument();
    expect(result.getByTestId('button-changelog-close')).toBeInTheDocument();
  });
});
