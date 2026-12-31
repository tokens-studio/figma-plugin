import React from 'react';
import { Provider } from 'react-redux';
import TokenSetTree from './TokenSetTree';
import { createMockStore, render } from '../../../tests/config/setupTest';
import { TokenTypes } from '@/constants/TokenTypes';

describe('TokenSetTree', () => {
  it.each(['', 'red'])('renders when a set contains tokens without a name (filter "%s")', (tokenFilter) => {
    const store = createMockStore({
      uiState: { tokenFilter },
      tokenState: {
        tokens: {
          core: [
            { value: '#fff', type: TokenTypes.COLOR },
            { name: null, value: '#000', type: TokenTypes.COLOR },
            { name: 'red', value: '#f00', type: TokenTypes.COLOR },
          ] as any,
        },
      },
    });
    const noop = jest.fn();
    const { getByText } = render(
      <Provider store={store}>
        <TokenSetTree tokenSets={['core']} onReorder={noop} onRename={noop} onDelete={noop} onDuplicate={noop} saveScrollPositionSet={noop} />
      </Provider>,
    );
    expect(getByText('core')).toBeInTheDocument();
  });
});
