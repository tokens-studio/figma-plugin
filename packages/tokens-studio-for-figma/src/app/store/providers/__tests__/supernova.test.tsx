import React from 'react';
import { Provider } from 'react-redux';
import { renderHook, act } from '@testing-library/react';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';
import { SupernovaTokenStorage } from '@/storage/SupernovaTokenStorage';
import { createMockStore } from '../../../../../tests/config/setupTest';
import { useSupernova } from '../supernova';

const mockPushDialog = jest.fn();
const mockClosePushDialog = jest.fn();
jest.mock('../../../hooks/usePushDialog', () => () => ({ pushDialog: mockPushDialog, closePushDialog: mockClosePushDialog }));

const context = {
  provider: StorageProviderType.SUPERNOVA,
  designSystemUrl: 'https://cloud.supernova.io/ws/workspace/ds/1234-tokens/latest',
  mapping: '{}',
  secret: 'secret',
} as any;

const token = { name: 'white', value: '#ffffff', type: TokenTypes.COLOR };
const tokens = { global: [{ ...token, $extensions: { 'studio.tokens': { id: 'generated' } } }] };

describe('useSupernova', () => {
  const setup = () => {
    const store = createMockStore({ tokenState: { tokens, themes: [] } });
    const { result } = renderHook(() => useSupernova(), {
      wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={store}>{children}</Provider>,
    });
    return { store, result };
  };

  it('pushes tokens without the generated id', async () => {
    mockPushDialog.mockResolvedValue({ commitMessage: '', customBranch: '' });
    const write = jest.spyOn(SupernovaTokenStorage.prototype, 'write').mockResolvedValue(true);
    const { store, result } = setup();

    const response = await act(() => result.current.pushTokensToSupernova(context));

    expect(response.status).toBe('success');
    expect(write.mock.calls[0][0]).toContainEqual({
      type: 'tokenSet', name: 'global', path: 'global.json', data: { white: { $value: '#ffffff', $type: 'color' } },
    });
    expect(store.getState().tokenState.tokens).toEqual({ global: [token] });
    expect(mockPushDialog).toHaveBeenLastCalledWith({ state: 'success' });
  });

  it('returns the message of a refused push', async () => {
    mockPushDialog.mockResolvedValue({ commitMessage: '', customBranch: '' });
    jest.spyOn(SupernovaTokenStorage.prototype, 'write').mockRejectedValue(new Error('{"message":"No access"}'));
    const { result } = setup();

    const response = await act(() => result.current.pushTokensToSupernova(context));

    expect(response).toEqual({ status: 'failure', errorMessage: 'No access' });
    expect(mockClosePushDialog).toHaveBeenCalledTimes(1);
  });
});
