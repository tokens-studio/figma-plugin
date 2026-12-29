import React from 'react';
import { Provider } from 'react-redux';
import { act, renderHook } from '@testing-library/react';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';
import { GithubTokenStorage } from '@/storage/GithubTokenStorage';
import { createMockStore } from '../../../../../tests/config/setupTest';
import { useGitHub } from '../github';

jest.mock('@/app/hooks/useIsProUser', () => ({ useIsProUser: () => true }));
jest.mock('@/app/hooks/usePushDialog', () => () => ({
  pushDialog: async () => ({ commitMessage: 'Update tokens', customBranch: 'main' }),
  closePushDialog: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

it('pushes deprecation, type and order changes alongside a value edit in another set', async () => {
  const context = {
    provider: StorageProviderType.GITHUB,
    name: 'GitHub',
    internalId: 'github-test',
    id: 'owner/repo',
    filePath: 'tokens',
    branch: 'main',
    secret: 'mock',
  } as const;
  const small = { name: 'small', type: TokenTypes.SPACING, value: '4px' } as const;
  const large = { ...small, name: 'large', value: '8px' };
  const remote = {
    sizes: [small], deprecated: [small], retyped: [small], reordered: [small, large], unchanged: [small],
  };
  const warning = { severity: 'warning', message: 'Use large instead' } as const;
  const store = createMockStore({
    uiState: { storageType: context, api: context, localApiState: context },
    tokenState: {
      themes: [],
      remoteData: { tokens: remote, themes: [], metadata: { tokenSetOrder: Object.keys(remote) } },
      tokens: {
        ...remote,
        sizes: [{ ...small, value: '6px' }],
        deprecated: [{ ...small, $deprecated: warning }],
        retyped: [{ ...small, type: TokenTypes.SIZING }],
        reordered: [large, small],
      },
    },
  });
  jest.spyOn(GithubTokenStorage.prototype, 'fetchBranches').mockResolvedValue(['main']);
  jest.spyOn(GithubTokenStorage.prototype, 'getCommitSha').mockResolvedValue('new-sha');
  const write = jest.spyOn(GithubTokenStorage.prototype, 'createOrUpdate').mockResolvedValue(true);
  const { result } = renderHook(() => useGitHub(), {
    wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={store}>{children}</Provider>,
  });

  const response = await act(() => result.current.pushTokensToGitHub(context));

  expect(response.status).toBe('success');
  expect(write).toHaveBeenCalledTimes(1);
  const files = write.mock.calls[0][0];
  expect(Object.keys(files).sort()).toEqual([
    'tokens/deprecated.json', 'tokens/reordered.json', 'tokens/retyped.json', 'tokens/sizes.json',
  ]);
  expect(JSON.parse(files['tokens/sizes.json']).small.$value).toBe('6px');
  expect(JSON.parse(files['tokens/deprecated.json']).small.$deprecated).toEqual(warning);
  expect(JSON.parse(files['tokens/retyped.json']).small.$type).toBe('sizing');
  expect(Object.keys(JSON.parse(files['tokens/reordered.json']))).toEqual(['large', 'small']);
});
