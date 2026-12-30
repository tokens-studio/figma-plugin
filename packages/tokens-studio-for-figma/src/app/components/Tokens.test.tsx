import React from 'react';
import { Provider } from 'react-redux';
import {
  act, createMockStore, render,
} from '../../../tests/config/setupTest';
import Tokens from './Tokens';
import { TokenTypes } from '@/constants/TokenTypes';
import { SingleToken } from '@/types/tokens';

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid'),
}));

const renderCountByToken: Record<string, number> = {};

jest.mock('./MoreButton', () => ({
  MoreButton: ({ token }: { token: SingleToken }) => {
    renderCountByToken[token.name] = (renderCountByToken[token.name] ?? 0) + 1;
    return <button type="button" data-testid={`token-btn-${token.name}`}>{token.name}</button>;
  },
}));

describe('Tokens', () => {
  beforeEach(() => {
    Object.keys(renderCountByToken).forEach((key) => {
      delete renderCountByToken[key];
    });
  });

  it('keeps token type schemas stable across filter changes so unchanged TokenButtons skip re-rendering', () => {
    const tokenAlpha: SingleToken = {
      name: 'spacing.alpha',
      value: '4',
      type: TokenTypes.SPACING,
    };
    const tokenBeta: SingleToken = {
      name: 'spacing.beta',
      value: '8',
      type: TokenTypes.SPACING,
    };
    const customTypeToken = {
      name: 'custom.entry',
      value: '12',
      type: 'customUnknownType' as TokenTypes,
    } as SingleToken;

    const mockStore = createMockStore({
      tokenState: {
        activeTokenSet: 'global',
        tokens: {
          global: [tokenAlpha, tokenBeta, customTypeToken],
        },
      },
      uiState: {
        tokenFilter: '',
        activeTokensTab: 'list',
      },
    });

    const { getByTestId, queryByTestId } = render(
      <Provider store={mockStore}>
        <Tokens isActive />
      </Provider>,
    );

    expect(getByTestId('token-btn-spacing.alpha')).toBeInTheDocument();
    expect(getByTestId('token-btn-spacing.beta')).toBeInTheDocument();
    expect(getByTestId('token-btn-custom.entry')).toBeInTheDocument();
    const alphaRendersBeforeFilter = renderCountByToken['spacing.alpha'];

    act(() => {
      mockStore.dispatch.uiState.setTokenFilter('alpha');
    });

    expect(getByTestId('token-btn-spacing.alpha')).toBeInTheDocument();
    expect(queryByTestId('token-btn-spacing.beta')).not.toBeInTheDocument();
    expect(renderCountByToken['spacing.alpha']).toBe(alphaRendersBeforeFilter);
  });
});
