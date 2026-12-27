import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { TokenTypes } from '@/constants/TokenTypes';
import useTokens from './useTokens';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { createMockStore } from '../../../tests/config/setupTest';
import { UpdateMode } from '@/constants/UpdateMode';
import updateTokensOnSources from './updateSources';

const mockConfirm = jest.fn();
jest.mock('../hooks/useConfirm', () => () => ({ confirm: mockConfirm }));
jest.mock('./updateSources', () => jest.fn());

describe('editor workflows', () => {
  const mockStore = createMockStore({});
  const { result } = renderHook(() => useTokens(), {
    wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={mockStore}>{children}</Provider>,
  });

  it('uses the exact rename list for both Figma adapters', async () => {
    const spy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message')
      .mockResolvedValueOnce({ type: AsyncMessageTypes.RENAME_VARIABLES, renameVariableToken: [] })
      .mockResolvedValueOnce({ type: AsyncMessageTypes.RENAME_STYLES, styleIds: [] });
    mockConfirm.mockResolvedValueOnce({ result: true, data: ['rename-style-token-group', 'rename-variable-token-group'] });
    const tokensToRename = [{ oldName: 'a.blue', newName: 'b.blue' }];
    await act(async () => {
      await result.current.remapTokensInGroup({
        oldGroupName: 'a', newGroupName: 'b', tokensToRename, type: TokenTypes.COLOR,
      });
    });
    expect(spy).toHaveBeenCalledWith({ type: AsyncMessageTypes.RENAME_VARIABLES, tokens: tokensToRename });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ type: AsyncMessageTypes.RENAME_STYLES, tokensToRename }));
    spy.mockRestore();
  });

  it('uses the format defaults and confirms only document-wide updates', async () => {
    const local = createMockStore({ settings: { updateMode: UpdateMode.DOCUMENT } });
    const hook = renderHook(() => useTokens(), {
      wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={local}>{children}</Provider>,
    });
    const spy = updateTokensOnSources as jest.MockedFunction<typeof updateTokensOnSources>;
    spy.mockClear();
    expect(hook.result.current.getFormattedTokens({})).toBeDefined();
    mockConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce({ result: false }).mockResolvedValueOnce({ result: true });
    await act(async () => { hook.result.current.handleUpdate(); });
    await act(async () => { hook.result.current.handleUpdate(); });
    expect(spy).not.toHaveBeenCalled();
    await act(async () => { hook.result.current.handleUpdate(); });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
