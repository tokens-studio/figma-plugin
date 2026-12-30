import { act, renderHook } from '@testing-library/react';
import { useGitHub } from './github';
import { AllTheProviders, resetStore } from '../../../../../tests/config/setupTest';
import { store } from '@/app/store';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';
import type { StorageTypeCredentials } from '@/types/StorageType';
import type { AnyTokenList } from '@/types/tokens';
import type { ThemeObjectsList } from '@/types';
import * as findDifferentStateModule from '@/utils/findDifferentState';

const mockSave = jest.fn();
const mockSaveOptimized = jest.fn();
const mockGetCommitSha = jest.fn();
const mockChangePath = jest.fn();
const mockSelectBranch = jest.fn();
const mockEnableMultiFile = jest.fn();
const mockCanWrite = jest.fn();
const mockPushDialog = jest.fn();
const mockClosePushDialog = jest.fn();
let mockIsProUser = true;

jest.mock('@/storage/GithubTokenStorage', () => ({
  GithubTokenStorage: jest.fn().mockImplementation(() => ({
    save: mockSave,
    saveOptimized: mockSaveOptimized,
    getCommitSha: mockGetCommitSha,
    changePath: mockChangePath,
    selectBranch: mockSelectBranch,
    enableMultiFile: mockEnableMultiFile,
    canWrite: mockCanWrite,
  })),
}));

jest.mock('@/app/hooks/usePushDialog', () => ({
  __esModule: true,
  default: () => ({
    pushDialog: mockPushDialog,
    closePushDialog: mockClosePushDialog,
  }),
}));

jest.mock('@/app/hooks/useIsProUser', () => ({
  useIsProUser: () => mockIsProUser,
}));

type GithubCredentials = Extract<StorageTypeCredentials, { provider: StorageProviderType.GITHUB }>;

const multiFileContext: GithubCredentials = {
  internalId: 'gh-1',
  name: 'tokens-repo',
  id: 'owner/repo',
  provider: StorageProviderType.GITHUB,
  secret: 'gh-secret',
  branch: 'main',
  filePath: 'tokens',
};

const singleFileContext: GithubCredentials = {
  ...multiFileContext,
  filePath: 'tokens/tokens.json',
};

const baseTokens: Record<string, AnyTokenList> = {
  global: [
    {
      name: 'color.primary',
      value: '#ff0000',
      type: TokenTypes.COLOR,
    },
  ],
};

const baseThemes: ThemeObjectsList = [
  {
    id: 'light',
    name: 'Light',
    selectedTokenSets: {},
  },
];

describe('useGitHub pushTokensToGitHub', () => {
  beforeEach(() => {
    resetStore();
    mockIsProUser = true;
    jest.clearAllMocks();
    mockCanWrite.mockResolvedValue(true);
    mockGetCommitSha.mockResolvedValue('abc123');
    mockSave.mockResolvedValue(true);
    mockSaveOptimized.mockResolvedValue(true);
    mockPushDialog.mockResolvedValue({
      commitMessage: 'Update tokens',
      customBranch: 'main',
    });
  });

  const setupStoreState = ({
    localTokens = baseTokens,
    localThemes = baseThemes,
    remoteTokens = baseTokens,
    remoteThemes = baseThemes,
    remoteMetadata = { tokenSetOrder: Object.keys(remoteTokens) } as { tokenSetOrder?: string[] } | null,
  }: {
    localTokens?: Record<string, AnyTokenList>;
    localThemes?: ThemeObjectsList;
    remoteTokens?: Record<string, AnyTokenList>;
    remoteThemes?: ThemeObjectsList;
    remoteMetadata?: { tokenSetOrder?: string[] } | null;
  } = {}) => {
    store.dispatch.tokenState.setTokenData({
      values: localTokens,
      themes: localThemes,
      activeTheme: {},
      usedTokenSet: {},
    });
    store.dispatch.tokenState.setRemoteData({
      tokens: remoteTokens,
      themes: remoteThemes,
      metadata: remoteMetadata,
    });
  };

  const pushWithAct = async (context: GithubCredentials) => {
    const { result } = renderHook(() => useGitHub(), { wrapper: AllTheProviders });
    let response: Awaited<ReturnType<typeof result.current.pushTokensToGitHub>> | undefined;
    await act(async () => {
      response = await result.current.pushTokensToGitHub(context);
    });
    return response!;
  };

  it('uses saveOptimized in multi-file mode when tokens changed', async () => {
    setupStoreState({
      remoteTokens: {
        global: [
          {
            name: 'color.primary',
            value: '#0000ff',
            type: TokenTypes.COLOR,
          },
        ],
      },
    });

    const response = await pushWithAct(multiFileContext);

    expect(response.status).toBe('success');
    expect(mockSaveOptimized).toHaveBeenCalledTimes(1);
    expect(mockSaveOptimized).toHaveBeenCalledWith(
      {
        themes: baseThemes,
        tokens: baseTokens,
        metadata: { tokenSetOrder: ['global'] },
      },
      {
        commitMessage: 'Update tokens',
        storeTokenIdInJsonEditor: false,
      },
      {
        tokens: {
          global: [
            {
              name: 'color.primary',
              value: '#ff0000',
              oldValue: '#0000ff',
              type: TokenTypes.COLOR,
              importType: 'UPDATE',
            },
          ],
        },
        themes: [],
        metadata: null,
        tokenSetChanges: undefined,
      },
    );
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('uses saveOptimized in multi-file mode when only themes changed', async () => {
    setupStoreState({
      remoteThemes: [
        {
          id: 'light',
          name: 'Light Old',
          selectedTokenSets: {},
        },
      ],
    });

    const response = await pushWithAct(multiFileContext);

    expect(response.status).toBe('success');
    expect(mockSaveOptimized).toHaveBeenCalledTimes(1);
    expect(mockSaveOptimized).toHaveBeenCalledWith(
      {
        themes: baseThemes,
        tokens: baseTokens,
        metadata: { tokenSetOrder: ['global'] },
      },
      {
        commitMessage: 'Update tokens',
        storeTokenIdInJsonEditor: false,
      },
      {
        tokens: {},
        themes: [
          {
            id: 'light',
            name: 'Light',
            selectedTokenSets: {},
            importType: 'UPDATE',
          },
        ],
        metadata: null,
        tokenSetChanges: undefined,
      },
    );
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('uses saveOptimized in multi-file mode when only metadata changed', async () => {
    const twoSets: Record<string, AnyTokenList> = {
      global: baseTokens.global,
      semantic: [
        {
          name: 'color.bg',
          value: '#ffffff',
          type: TokenTypes.COLOR,
        },
      ],
    };
    setupStoreState({
      localTokens: twoSets,
      remoteTokens: twoSets,
      remoteMetadata: { tokenSetOrder: ['semantic', 'global'] },
    });

    const response = await pushWithAct(multiFileContext);

    expect(response.status).toBe('success');
    expect(mockSaveOptimized).toHaveBeenCalledTimes(1);
    expect(mockSaveOptimized).toHaveBeenCalledWith(
      {
        themes: baseThemes,
        tokens: twoSets,
        metadata: { tokenSetOrder: ['global', 'semantic'] },
      },
      {
        commitMessage: 'Update tokens',
        storeTokenIdInJsonEditor: false,
      },
      {
        tokens: {},
        themes: [],
        metadata: { tokenSetOrder: ['global', 'semantic'] },
        tokenSetChanges: undefined,
      },
    );
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('uses saveOptimized in multi-file mode when only tokenSetChanges exist', async () => {
    setupStoreState();
    const diffSpy = jest.spyOn(findDifferentStateModule, 'findDifferentState').mockReturnValueOnce({
      tokens: {},
      themes: [],
      metadata: null,
      tokenSetChanges: {
        'new-set': 'NEW',
      },
    });

    const response = await pushWithAct(multiFileContext);

    expect(response.status).toBe('success');
    expect(mockSaveOptimized).toHaveBeenCalledTimes(1);
    expect(mockSaveOptimized).toHaveBeenCalledWith(
      {
        themes: baseThemes,
        tokens: baseTokens,
        metadata: { tokenSetOrder: ['global'] },
      },
      {
        commitMessage: 'Update tokens',
        storeTokenIdInJsonEditor: false,
      },
      {
        tokens: {},
        themes: [],
        metadata: null,
        tokenSetChanges: {
          'new-set': 'NEW',
        },
      },
    );
    expect(mockSave).not.toHaveBeenCalled();
    diffSpy.mockRestore();
  });

  it('falls back to save in multi-file mode when remoteData matches local state', async () => {
    setupStoreState();

    const response = await pushWithAct(multiFileContext);

    expect(response.status).toBe('success');
    expect(mockSaveOptimized).not.toHaveBeenCalled();
    expect(mockSave).toHaveBeenCalledTimes(1);
  });

  it('skips findDifferentState and uses save in single-file mode', async () => {
    setupStoreState({
      remoteTokens: {},
    });
    const diffSpy = jest.spyOn(findDifferentStateModule, 'findDifferentState');

    const response = await pushWithAct(singleFileContext);

    expect(response.status).toBe('success');
    expect(diffSpy).not.toHaveBeenCalled();
    expect(mockSaveOptimized).not.toHaveBeenCalled();
    expect(mockSave).toHaveBeenCalledTimes(1);
    diffSpy.mockRestore();
  });
});
