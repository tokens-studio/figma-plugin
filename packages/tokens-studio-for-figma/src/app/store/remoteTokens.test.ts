import { renderHook, waitFor } from '@testing-library/react';
import { Selector } from 'reselect';
import { TokenFormatOptions } from '@/core/formats/keys';
import useRemoteTokens from './remoteTokens';
import { hasRemoteChangeSelector } from './providers/useGitProvider';
import {
  GenericVersionedStorageFlow, StorageProviderType, StorageTypeCredentials, StorageTypeFormValues,
} from '@/types/StorageType';
import {
  apiSelector, themesListSelector,
  tokensSelector,
  remoteDataSelector, lastSyncedStateSelector, storageTypeSelector,
} from '@/selectors';
import { notifyToUI } from '@/plugin/notifiers';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { JSONBinTokenStorage } from '@/storage';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import { BITBUCKET_SECURITY_NOTICE_MAX_VIEWS } from '@/constants/BitbucketSecurityNotice';
import { apiProvidersSelector } from '@/selectors/fields';

const mockStartJob = jest.fn();
const mockSetBitbucketSecurityNoticeViews = jest.fn();
let mockApiProviders: unknown[] = [];
let mockRemoteChanged = false;
const mockRetrieve = jest.fn();
const mockCanWrite = jest.fn();
const mockChangePath = jest.fn();
const mockSelectBrach = jest.fn();
const mockEnableMultiFile = jest.fn();
const mockSetLastSyncedState = jest.fn();
const mockSetTokenData = jest.fn();
const mockSetTokenFormat = jest.fn();
const mockSetEditProhibited = jest.fn();
const mockCompleteJob = jest.fn();
const mockSetProjectURL = jest.fn();
const mockSetApiData = jest.fn();
const mockSetLocalApiState = jest.fn();
const mockSetStorage = jest.fn();
const mockFetchBranches = jest.fn();
const mockSetBranches = jest.fn();
const mockConfirm = jest.fn();
const mockSetShowConfirm = jest.fn();
const mockPushDialog = jest.fn();
const mockClosePushDialog = jest.fn();
const mockShowPullDialog = jest.fn();
const mockClosePullDialog = jest.fn();
const mockShowPullDialogError = jest.fn();
const mockCreateBranch = jest.fn();
const mockSave = jest.fn();
const mockSetCollapsedTokenSets = jest.fn();
const mocksetChangedState = jest.fn();
const mockResetChangedState = jest.fn();
const mockGetCommitSha = jest.fn();
const mockGetLatestCommitDate = jest.fn();
const mockSetRemoteData = jest.fn();
const mockSetHasRemoteChange = jest.fn();
const mockUpdateCheckForChanges = jest.fn();
const mockSetLastError = jest.fn();

// Hide log calls unless they are expected
jest.spyOn(console, 'log').mockImplementation(() => { });

const gitHubContext = {
  branch: 'main',
  filePath: 'data/tokens.json',
  id: 'six7/figma-tokens',
  provider: 'github',
  secret: 'github',
  commitSha: '234',
};

const mockSelector = (selector: Selector) => {
  switch (selector) {
    case apiSelector:
      return gitHubContext;
    case hasRemoteChangeSelector:
      return mockRemoteChanged;
    case tokensSelector:
      return {
        global: [
          {
            value: '#ffffff',
            type: 'color',
            name: 'white',
          },
        ],
      };
    case themesListSelector:
      return [
        {
          id: 'light',
          name: 'Light',
          selectedTokenSets: {
            global: 'enabled',
          },
        },
      ];
    case remoteDataSelector:
      return {
        tokens: {},
        themes: [],
        metadata: null,
      };
    case lastSyncedStateSelector:
      return JSON.stringify([{ global: [] }, []], null, 2);
    case storageTypeSelector:
      return { provider: 'local' };
    case tokenFormatSelector:
      return 'legacy';
    case apiProvidersSelector:
      return mockApiProviders;
    default:
      return {};
  }
};

jest.mock('react-redux', () => ({
  useDispatch: jest.fn().mockImplementation(() => ({
    uiState: {
      startJob: mockStartJob,
      completeJob: mockCompleteJob,
      setProjectURL: mockSetProjectURL,
      setLocalApiState: mockSetLocalApiState,
      setApiData: mockSetApiData,
      setStorage: mockSetStorage,
      setShowConfirm: mockSetShowConfirm,
      setHasRemoteChange: mockSetHasRemoteChange,
      setLastError: mockSetLastError,
    },
    tokenState: {
      setLastSyncedState: mockSetLastSyncedState,
      setTokenData: mockSetTokenData,
      setEditProhibited: mockSetEditProhibited,
      setCollapsedTokenSets: mockSetCollapsedTokenSets,
      setChangedState: mocksetChangedState,
      resetChangedState: mockResetChangedState,
      setRemoteData: mockSetRemoteData,
      setTokenFormat: mockSetTokenFormat,
      updateCheckForChanges: mockUpdateCheckForChanges,
    },
    branchState: {
      setBranches: mockSetBranches,
    },
    settings: {
      setBitbucketSecurityNoticeViews2026: mockSetBitbucketSecurityNoticeViews,
    },
  })),
  useSelector: (selector: Selector) => mockSelector(selector),
}));

function mockGitClient() {
  return {
    retrieve: mockRetrieve,
    canWrite: mockCanWrite,
    changePath: mockChangePath,
    selectBranch: mockSelectBrach,
    enableMultiFile: mockEnableMultiFile,
    fetchBranches: mockFetchBranches,
    save: mockSave,
    createBranch: mockCreateBranch,
  };
}

jest.mock('../../storage/GithubTokenStorage', () => ({
  GithubTokenStorage: jest.fn(() => ({ ...mockGitClient(), getCommitSha: mockGetCommitSha })),
}));
jest.mock('../../storage/GitlabTokenStorage', () => ({
  GitlabTokenStorage: jest.fn(() => ({
    ...mockGitClient(),
    assignProjectId: jest.fn(() => ({ ...mockGitClient(), getLatestCommitDate: mockGetLatestCommitDate })),
  })),
}));
jest.mock('../../storage/BitbucketTokenStorage', () => ({
  BitbucketTokenStorage: jest.fn(() => mockGitClient()),
}));
jest.mock('../../storage/ADOTokenStorage', () => ({
  ADOTokenStorage: jest.fn(() => mockGitClient()),
}));
jest.mock('../../storage/GenericVersionedStorage', () => ({
  GenericVersionedStorage: Object.assign(jest.fn(() => ({ retrieve: mockRetrieve })), { create: jest.fn(async () => true) }),
}));
jest.mock('../../storage/JSONBinTokenStorage', () => ({
  JSONBinTokenStorage: jest.fn().mockImplementation(() => (
    {
      retrieve: mockRetrieve,
    }
  )),
}));
jest.mock('../../storage/UrlTokenStorage', () => ({
  UrlTokenStorage: jest.fn().mockImplementation(() => (
    {
      retrieve: mockRetrieve,
    }
  )),
}));
jest.mock('../../storage/FileTokenStorage', () => ({
  FileTokenStorage: jest.fn().mockImplementation(() => (
    {
      retrieve: mockRetrieve,
      enableMultiFile: mockEnableMultiFile,
    }
  )),
}));

jest.mock('../hooks/useConfirm', () => ({
  __esModule: true,
  default: () => ({
    confirm: mockConfirm,
  }),
}));
jest.mock('../hooks/usePushDialog', () => ({
  __esModule: true,
  default: () => ({
    pushDialog: mockPushDialog,
    closePushDialog: mockClosePushDialog,
  }),
}));
jest.mock('../hooks/usePullDialog', () => ({
  __esModule: true,
  default: () => ({
    showPullDialog: mockShowPullDialog,
    closePullDialog: mockClosePullDialog,
    showPullDialogError: mockShowPullDialogError,
  }),
}));
jest.mock('../../plugin/notifiers', (() => ({
  notifyToUI: jest.fn(),
})));

const gitLabContext = {
  name: 'six7',
  branch: 'main',
  filePath: 'data/tokens.json',
  id: 'six7/figma-tokens',
  provider: 'gitlab',
  secret: 'gitlab',
  commitDate: 'Fri Apr 28 2023 22:01:01 GMT+0900',
};
const bitbucketContext = {
  name: 'six7',
  id: 'six7/figma-tokens',
  provider: 'bitbucket',
  secret: 'bitbucket',
};
const jsonbinContext = {
  name: 'six7',
  id: 'six7/figma-tokens',
  provider: 'jsonbin',
  secret: 'jsonbin',
};
const adoContext = {
  name: 'six7',
  id: 'six7/figma-tokens',
  provider: 'ado',
  secret: 'ado',
};
const urlContext = {
  name: 'six7',
  id: 'six7/figma-tokens',
  provider: 'url',
  secret: 'url',
};
const files = {
  0: {
    name: 'tokens.json',
    path: 'Downloads\\tokens.json',
    webkitRelativePath: '',
  },
  length: 1,
};

const contextMap = {
  GitHub: gitHubContext,
  GitLab: gitLabContext,
  Bitbucket: bitbucketContext,
  ADO: adoContext,
  jsonbin: jsonbinContext,
  url: urlContext,
};

// Use ErrorMessages constants for provider-specific credential errors
const credentialErrorMap = {
  GitHub: ErrorMessages.GITHUB_CREDENTIAL_ERROR,
  GitLab: ErrorMessages.GITLAB_CREDENTIAL_ERROR,
  Bitbucket: ErrorMessages.BITBUCKET_CREDENTIAL_ERROR,
  ADO: ErrorMessages.ADO_CREDENTIAL_ERROR,
  jsonbin: ErrorMessages.JSONBIN_CREDENTIAL_ERROR,
  url: ErrorMessages.URL_CREDENTIAL_ERROR,
};

function remoteContent() {
  return {
    themes: [{ id: 'light', name: 'Light', selectedTokenSets: { global: 'enabled' } }],
    tokens: { global: [{ name: 'white', type: 'color', value: '#ffffff' }] },
  };
}

describe('remoteTokens', () => {
  let { result } = renderHook(() => useRemoteTokens());

  beforeEach(() => {
    result = renderHook(() => useRemoteTokens()).result;
    mockRetrieve.mockResolvedValue({
      ...remoteContent(),
      metadata: { commitMessage: 'Initial commit' },
      status: 'success',
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
    mockRemoteChanged = false;
  });

  it('keeps a matching Git connection as the accepted base without asking to replace the document', async () => {
    mockRetrieve.mockResolvedValueOnce({
      ...remoteContent(), tokens: mockSelector(tokensSelector), tokenFormat: TokenFormatOptions.Legacy, status: 'success',
    });
    mockFetchBranches.mockResolvedValueOnce(['main']);
    await result.current.restoreStoredProvider(gitHubContext as StorageTypeCredentials);
    expect(mockSetRemoteData).toHaveBeenCalledWith(expect.objectContaining(remoteContent()));
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(mockSetTokenData).not.toHaveBeenCalled();
  });

  it.each([urlContext, jsonbinContext, {
    name: 'Team',
    id: 'https://example.com/tokens',
    provider: StorageProviderType.GENERIC_VERSIONED_STORAGE,
    flow: GenericVersionedStorageFlow.READ_ONLY,
    additionalHeaders: [],
  }])('loads the detected format from $provider', async (context) => {
    mockRetrieve.mockResolvedValueOnce({
      ...remoteContent(), metadata: { tokenSetOrder: ['global'] }, tokenFormat: TokenFormatOptions.DTCG, status: 'success',
    });
    await result.current.addNewProviderItem(context as StorageTypeFormValues);
    expect(mockSetTokenData).toHaveBeenCalledWith(expect.objectContaining({ tokenFormat: TokenFormatOptions.DTCG }));
  });

  it('uses the conversion format even if the current render still has the old selector value', async () => {
    mockPushDialog.mockResolvedValueOnce({ commitMessage: 'Convert', customBranch: 'conversion' });
    mockSave.mockResolvedValueOnce(true);
    await result.current.pushTokens({ context: gitHubContext as StorageTypeCredentials, format: TokenFormatOptions.DTCG });
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({ tokenFormat: TokenFormatOptions.DTCG }),
      expect.objectContaining({ format: TokenFormatOptions.DTCG }),
    );
    expect(mockSetRemoteData).toHaveBeenCalledWith(expect.objectContaining({ tokenFormat: TokenFormatOptions.DTCG }));
    expect(mockSetTokenData).not.toHaveBeenCalled();
  });

  it('blocks a stale push without changing the last accepted snapshot', async () => {
    mockRemoteChanged = true;
    const hook = renderHook(() => useRemoteTokens());
    mockRetrieve.mockResolvedValueOnce({ status: 'success', tokens: { incoming: [] }, themes: [] });
    mockPushDialog.mockResolvedValueOnce({ commitMessage: 'test', customBranch: 'main' });
    await hook.result.current.pushTokens({ context: gitHubContext as StorageTypeCredentials });
    expect(mockRetrieve).toHaveBeenCalledWith({ preserveFormat: true });
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockSetRemoteData).not.toHaveBeenCalled();
    expect(mockSetLastSyncedState).not.toHaveBeenCalled();
    expect(mockClosePushDialog).toHaveBeenCalled();
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('incoming'), { error: true });
  });

  it('does not apply URL data before the pull is accepted', async () => {
    mockRetrieve.mockResolvedValueOnce({ status: 'success', tokens: { incoming: [] }, themes: [] });
    mockShowPullDialog.mockResolvedValueOnce(false);
    await result.current.pullTokens({ context: urlContext as StorageTypeCredentials });
    expect(mockSetRemoteData).toHaveBeenLastCalledWith({ tokens: {}, themes: [], metadata: null });
    expect(mockSetLastSyncedState).not.toHaveBeenCalled();
    expect(mockSetTokenData).not.toHaveBeenCalled();
  });

  it('keeps the previous Git base if a pull preview is declined', async () => {
    mockRetrieve.mockResolvedValueOnce({ status: 'success', tokens: { incoming: [] }, themes: [] });
    mockShowPullDialog.mockResolvedValueOnce(false);
    await result.current.pullTokens({ context: gitHubContext as StorageTypeCredentials });
    expect(mockSetRemoteData).toHaveBeenLastCalledWith({ tokens: {}, themes: [], metadata: null });
    expect(mockSetHasRemoteChange).toHaveBeenLastCalledWith(true);
    expect(mockSetLastSyncedState).not.toHaveBeenCalled();
    expect(mockSetTokenData).not.toHaveBeenCalled();
  });

  Object.values(contextMap).forEach((context) => {
    it(`Pull tokens from ${context.provider}`, async () => {
      const metadata = context === jsonbinContext ? { tokenSetOrder: ['global'] } : { commitMessage: 'Initial commit' };
      expect(await result.current.pullTokens({ context: context as StorageTypeCredentials })).toEqual({
        ...remoteContent(), metadata, status: 'success',
      });
      if (context !== jsonbinContext) expect(mockSetRemoteData).toBeCalledWith({ ...remoteContent(), metadata });
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Pull tokens from ${context.provider}, should return error message when fetch data failed`, async () => {
      await result.current.pullTokens({ context: context as StorageTypeCredentials });
      mockRetrieve.mockImplementation(() => (
        Promise.resolve({
          status: 'failure',
          errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
        })
      ));
      expect(await result.current.pullTokens({ context: context as StorageTypeCredentials })).toEqual({
        status: 'failure',
        errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
      });
    });
  });

  Object.entries(contextMap).forEach(([contextName, context]) => {
    it(`Pull tokens from ${context.provider}, should return credential error message when fetching a data throws an error`, async () => {
      await result.current.pullTokens({ context: context as StorageTypeCredentials });
      mockRetrieve.mockImplementation(() => {
        throw new Error('401 Unauthorized');
      });
      expect(await result.current.pullTokens({ context: context as StorageTypeCredentials })).toEqual({
        status: 'failure',
        errorMessage: credentialErrorMap[contextName as keyof typeof credentialErrorMap],
      });
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Pull tokens from ${context.provider}, should return null when there is no file on remote storage`, async () => {
      await result.current.pullTokens({ context: context as StorageTypeCredentials });
      mockRetrieve.mockImplementation(() => null);
      expect(await result.current.pullTokens({ context: context as StorageTypeCredentials })).toEqual(null);
    });
  });

  it('Pull tokens from JSONbin, should return error message when secret is not defined', async () => {
    const jsonbinContextWithoutSecret = {
      name: 'six7',
      id: 'six7/figma-tokens',
      provider: 'jsonbin',
    };
    await result.current.pullTokens({ context: jsonbinContextWithoutSecret as StorageTypeCredentials });
    expect(await result.current.pullTokens({ context: jsonbinContextWithoutSecret as StorageTypeCredentials })).toEqual({
      status: 'failure',
      errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
    });
  });

  it('Pull tokens from url, should return error message when ID and secret are not defined', async () => {
    const urlContextWithoutId = {
      name: 'six7',
      provider: 'url',
    };
    await result.current.pullTokens({ context: urlContextWithoutId as StorageTypeCredentials });
    expect(await result.current.pullTokens({ context: urlContextWithoutId as StorageTypeCredentials })).toEqual({
      status: 'failure',
      errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
    });
  });

  Object.entries(contextMap).forEach(([contextName, context]) => {
    it(`Restore storedProvider from ${context.provider}, should pull tokens if the user agrees`, async () => {
      mockFetchBranches.mockImplementationOnce(() => (
        Promise.resolve(['main'])
      ));
      mockRetrieve.mockImplementation(() => (
        Promise.resolve(
          {
            metadata: {
              commitMessage: 'Initial commit',
            },
            themes: [
              {
                id: 'black',
                name: 'Black',
                selectedTokenSets: {
                  global: 'enabled',
                },
              },
            ],
            tokens: {
              global: [
                {
                  value: '#000000',
                  type: 'color',
                  name: 'black',
                },
              ],
            },
            status: 'success',
          },
        )
      ));
      mockConfirm.mockImplementation(() => (
        Promise.resolve(true)
      ));
      await waitFor(() => { result.current.restoreStoredProvider(context as StorageTypeCredentials); });
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        expect(notifyToUI).toBeCalledTimes(1);
        expect(notifyToUI).toBeCalledWith(`Pulled tokens from ${contextName}`);
        expect(mockSetRemoteData).toBeCalledTimes(1);
        expect(mockSetRemoteData).toBeCalledWith({
          tokens: { global: [{ name: 'black', type: 'color', value: '#000000' }] },
          themes: [{
            id: 'black',
            name: 'Black',
            selectedTokenSets: {
              global: 'enabled',
            },
          }],
          metadata: { commitMessage: 'Initial commit' },
        });
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Restore storedProvider from ${context.provider}, doesn't pull tokens if the user doesn't agree`, async () => {
      mockFetchBranches.mockImplementationOnce(() => (
        Promise.resolve(['main'])
      ));
      mockRetrieve.mockImplementation(() => (
        Promise.resolve(
          {
            metadata: {
              commitMessage: 'Initial commit',
            },
            themes: [
              {
                id: 'black',
                name: 'Black',
                selectedTokenSets: {
                  global: 'enabled',
                },
              },
            ],
            tokens: {
              global: [
                {
                  value: '#000000',
                  type: 'color',
                  name: 'black',
                },
              ],
            },
            status: 'success',
          },
        )
      ));
      mockConfirm.mockImplementation(() => (
        Promise.resolve(false)
      ));
      await waitFor(() => { result.current.restoreStoredProvider(context as StorageTypeCredentials); });
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        expect(notifyToUI).toBeCalledTimes(0);
        expect(mockSetTokenData).toBeCalledTimes(0);
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Restore storedProvider from ${context.provider}, should return null when fetching data failed`, async () => {
      await result.current.restoreStoredProvider(context as StorageTypeCredentials);
      mockFetchBranches.mockImplementationOnce(() => (
        Promise.resolve(['main'])
      ));
      mockRetrieve.mockImplementation(() => (
        Promise.resolve({
          status: 'failure',
          errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
        })
      ));
      expect(await result.current.restoreStoredProvider(context as StorageTypeCredentials)).toEqual({
        errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
        status: 'failure',
      });
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Restore storedProvider from ${context.provider}, should push tokens if there is no content`, async () => {
      mockFetchBranches.mockImplementationOnce(() => (
        Promise.resolve(['main'])
      ));
      mockRetrieve.mockImplementation(() => (
        Promise.resolve(null)
      ));
      await waitFor(() => { result.current.restoreStoredProvider(context as StorageTypeCredentials); });
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        expect(mockPushDialog).toBeCalledTimes(1);
      }
    });
  });

  Object.entries(contextMap).forEach(([contextName, context]) => {
    it(`Restore storedProvider from ${context.provider}, should notify error message when it throws an error`, async () => {
      mockFetchBranches.mockImplementationOnce(() => (
        Promise.resolve(['main'])
      ));
      mockRetrieve.mockImplementation(() => {
        throw new Error('401 Unauthorized');
      });
      await waitFor(() => { result.current.restoreStoredProvider(context as StorageTypeCredentials); });
      expect(notifyToUI).toBeCalledTimes(1);
      expect(notifyToUI).toBeCalledWith(credentialErrorMap[contextName as keyof typeof credentialErrorMap], { error: true });
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`push tokens to ${context.provider}`, async () => {
      mockRetrieve.mockImplementation(() => (
        Promise.resolve(null)
      ));
      mockPushDialog.mockImplementation(() => (
        Promise.resolve({
          customBranch: 'development',
          commitMessage: 'Initial commit',
        })
      ));
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        await waitFor(() => { result.current.pushTokens({ context: context as StorageTypeCredentials }); });
        expect(mockPushDialog).toBeCalledTimes(2);
        expect(mockPushDialog.mock.calls[1][0].state).toBe('success');
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`push tokens to ${context.provider} when local data is different from remote data`, async () => {
      mockRetrieve.mockImplementation(() => (
        Promise.resolve(
          {
            metadata: {
              commitMessage: 'Initial commit',
            },
            themes: [
              {
                id: 'dark',
                name: 'Dark',
                selectedTokenSets: {
                  global: 'enabled',
                },
              },
            ],
            tokens: {
              global: [
                {
                  value: '12px',
                  type: 'sizing',
                  name: 'primary',
                },
              ],
            },
            status: 'success',
          },
        )));
      mockPushDialog.mockImplementation(() => (
        Promise.resolve({
          customBranch: 'development',
          commitMessage: 'Initial commit',
        })
      ));
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        await waitFor(() => { result.current.pushTokens({ context: context as StorageTypeCredentials }); });

        expect(mockSetTokenData).not.toHaveBeenCalled();
        expect(mockSetRemoteData).toBeCalledWith({
          tokenFormat: 'legacy',
          tokens: { global: [{ name: 'white', type: 'color', value: '#ffffff' }] },
          themes: [{
            id: 'light',
            name: 'Light',
            selectedTokenSets: {
              global: 'enabled',
            },
          }],
          metadata: { tokenSetOrder: ['global'] },
        });

        expect(mockPushDialog).toBeCalledTimes(2);
        expect(mockPushDialog.mock.calls[1][0].state).toBe('success');
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
      it(`push tokens to ${context.provider}, should close push dialog when there is a permission error`, async () => {
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(null)
        ));
        mockPushDialog.mockImplementation(() => (
          Promise.resolve({
            customBranch: 'development',
            commitMessage: 'Initial commit',
          })
        ));
        mockSave.mockImplementationOnce(() => {
          throw new Error(ErrorMessages.GIT_MULTIFILE_PERMISSION_ERROR);
        });
        await waitFor(() => { result.current.pushTokens({ context: context as StorageTypeCredentials }); });
        expect(mockClosePushDialog).toBeCalledTimes(1);
      });
    }
  });

  Object.values(contextMap).forEach((context) => {
    if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
      it(`Add newProviderItem to ${context.provider}, should push tokens and return status data if there is no content`, async () => {
        mockFetchBranches.mockImplementation(() => (
          Promise.resolve(['main'])
        ));
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(null)
        ));
        mockPushDialog.mockImplementation(() => (
          Promise.resolve({
            customBranch: 'development',
            commitMessage: 'Initial commit',
          })
        ));
        await waitFor(() => { result.current.addNewProviderItem(context as StorageTypeFormValues); });
        expect(mockPushDialog).toBeCalledTimes(2);
        expect(mockPushDialog.mock.calls[1][0].state).toBe('success');
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'success',
        });
        // None of these save a Bitbucket API token, so the Bitbucket security notice is left alone.
        expect(mockSetBitbucketSecurityNoticeViews).not.toHaveBeenCalled();
      });
    } else {
      it(`Add newProviderItem to ${context.provider}, should pull tokens and return error message if there is no content`, async () => {
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(null)
        ));
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
          status: 'failure',
        });
      });
    }
  });

  it.each([
    [gitHubContext, 'success'],
    [bitbucketContext, 'success'],
    [gitLabContext, 'failure'],
    [adoContext, 'failure'],
  ] as const)('handles a cancelled initial push for %p', async (context, status) => {
    mockFetchBranches.mockResolvedValueOnce(['main']);
    mockRetrieve.mockResolvedValueOnce(null);
    mockPushDialog.mockResolvedValueOnce(null);
    const response = await result.current.addNewProviderItem(context as StorageTypeFormValues);
    expect(response.status).toEqual(status);
    expect(mockSave).not.toHaveBeenCalled();
    if (status === 'failure') {
      expect(response.errorMessage).toEqual('Push to remote cancelled!');
      expect(mockSetLocalApiState).toHaveBeenLastCalledWith({ ...context, branch: undefined, filePath: undefined });
    }
  });

  describe('Bitbucket security notice', () => {
    const withToken = (apiToken: string) => ({
      ...bitbucketContext, internalId: 'b', username: 'jane@example.test', apiToken,
    });

    beforeEach(() => {
      mockFetchBranches.mockImplementation(() => Promise.resolve(['main']));
      mockRetrieve.mockImplementation(() => Promise.resolve(null));
      mockPushDialog.mockImplementation(() => Promise.resolve({ customBranch: 'development', commitMessage: 'Initial commit' }));
    });

    afterEach(() => {
      mockApiProviders = [];
    });

    it('marks the notice done when a new or replaced API token is saved', async () => {
      mockApiProviders = [withToken('old-token')];
      // The hook reads the saved syncs when it renders.
      result = renderHook(() => useRemoteTokens()).result;

      expect(await result.current.addNewProviderItem(withToken('new-token') as StorageTypeFormValues)).toEqual({ status: 'success' });
      expect(mockSetBitbucketSecurityNoticeViews).toHaveBeenCalledWith(BITBUCKET_SECURITY_NOTICE_MAX_VIEWS);
    });

    it('leaves the notice alone when the sync is saved with the same token', async () => {
      mockApiProviders = [withToken('old-token')];
      // The hook reads the saved syncs when it renders.
      result = renderHook(() => useRemoteTokens()).result;

      expect(await result.current.addNewProviderItem(withToken('old-token') as StorageTypeFormValues)).toEqual({ status: 'success' });
      expect(mockSetBitbucketSecurityNoticeViews).not.toHaveBeenCalled();
    });

    it('leaves the notice alone when saving fails', async () => {
      mockSave.mockImplementation(() => {
        throw new Error(ErrorMessages.GENERAL_CONNECTION_ERROR);
      });

      expect((await result.current.addNewProviderItem(withToken('new-token') as StorageTypeFormValues)).status).toBe('failure');
      expect(mockSetBitbucketSecurityNoticeViews).not.toHaveBeenCalled();
    });
  });

  Object.entries(contextMap).forEach(([contextName, context]) => {
    if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
      it(`Add newProviderItem to ${context.provider}, should return error message when there is a error while saving the data`, async () => {
        mockFetchBranches.mockImplementation(() => (
          Promise.resolve(['main'])
        ));
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(null)
        ));
        mockPushDialog.mockImplementation(() => (
          Promise.resolve({
            customBranch: 'development',
            commitMessage: 'Initial commit',
          })
        ));
        mockSave.mockImplementation(() => {
          throw new Error(ErrorMessages.GENERAL_CONNECTION_ERROR);
        });

        await waitFor(() => { result.current.addNewProviderItem(context as StorageTypeFormValues); });
        expect(mockClosePushDialog).toBeCalledTimes(1);
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'failure',
          errorMessage: (context === adoContext || context === gitLabContext) ? ErrorMessages.GENERAL_CONNECTION_ERROR : credentialErrorMap[contextName as keyof typeof credentialErrorMap],
        });
      });
    }
  });

  Object.entries(contextMap).forEach(([_contextName, context]) => {
    if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
      it(`Add newProviderItem to ${context.provider}, should notify that no tokens stored on remote if there is no tokens on remote`, async () => {
        mockFetchBranches.mockImplementation(() => (
          Promise.resolve(['main'])
        ));
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(
            {
              metadata: {
                commitMessage: 'Initial commit',
              },
              status: 'success',
              themes: [],
            },
          )
        ));
        mockConfirm.mockImplementation(() => (
          Promise.resolve(true)
        ));
        await waitFor(() => { result.current.addNewProviderItem(context as StorageTypeFormValues); });
        expect(notifyToUI).toBeCalledTimes(2);
        expect(notifyToUI).toBeCalledWith('No tokens stored on remote');
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'success',
        });
      });
    } else {
      it(`Add newProviderItem to ${context.provider}, should pull tokens and return error message if there is no tokens on remote`, async () => {
        mockRetrieve.mockImplementation(() => (
          Promise.resolve(
            {
              metadata: {
                commitMessage: 'Initial commit',
              },
              themes: [
                {
                  id: 'light',
                  name: 'Light',
                  selectedTokenSets: {
                    global: 'enabled',
                  },
                },
              ],
              tokens: null,
              status: 'success',
            },
          )
        ));
        if (context === urlContext) {
          expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
            errorMessage: ErrorMessages.URL_CREDENTIAL_ERROR,
            status: 'failure',
          });
        } else {
          expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
            errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
            status: 'failure',
          });
        }
      });
    }
  });

  Object.values(contextMap).forEach((context) => {
    it(`Add newProviderItem to ${context.provider}, should pull tokens and return token data`, async () => {
      mockFetchBranches.mockImplementation(() => (
        Promise.resolve(['main'])
      ));
      await waitFor(() => { result.current.addNewProviderItem(context as StorageTypeFormValues); });
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'success',
        });
      } else {
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'success',
        });
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`Add newProviderItem to ${context.provider}, should return error message when there is no branch`, async () => {
      mockFetchBranches.mockImplementation(() => (
        Promise.resolve([])
      ));
      await waitFor(() => { result.current.addNewProviderItem(context as StorageTypeFormValues); });
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        expect(await result.current.addNewProviderItem(context as StorageTypeFormValues)).toEqual({
          status: 'failure',
          errorMessage: ErrorMessages.EMPTY_BRANCH_ERROR,
        });
      }
    });
  });

  it('Add newProviderItem to JSONbin, should return error message when the secret is not defined', async () => {
    const jsonbinContextWithoutSecret = {
      name: 'six7',
      id: 'six7/figma-tokens',
      provider: 'jsonbin',
    };
    await waitFor(() => { result.current.addNewProviderItem(jsonbinContextWithoutSecret as StorageTypeFormValues); });
    expect(await result.current.addNewProviderItem(jsonbinContextWithoutSecret as StorageTypeFormValues)).toEqual({
      status: 'failure',
      errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
    });
  });

  it('Add newProviderItem to JSONbin, should return error message when there is a error while retrieving the data', async () => {
    const jsonbinContextWithoutSecret = {
      name: 'six7',
      id: 'six7/figma-tokens',
      provider: 'jsonbin',
      secret: 'jsonbin',
    };
    mockRetrieve.mockImplementation(() => (
      Promise.resolve({
        status: 'failure',
        errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
      })
    ));
    expect(await result.current.addNewProviderItem(jsonbinContextWithoutSecret as StorageTypeFormValues)).toEqual({
      status: 'failure',
      errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
    });
  });

  it('Add newProviderItem to JSONbin, should create new jsonbin storage', async () => {
    const jsonbinContextWithoutId = {
      name: 'six7',
      provider: 'jsonbin',
      secret: 'jsonbin',
    };
    const mockCreate = jest.fn().mockReturnValueOnce({
      metadata: {
        id: 'jsonbinId',
      },
    });
    JSONBinTokenStorage.create = mockCreate;
    await waitFor(() => { result.current.addNewProviderItem(jsonbinContextWithoutId as StorageTypeFormValues); });
    expect(await result.current.addNewProviderItem(jsonbinContextWithoutId as StorageTypeFormValues)).toEqual({
      status: 'success',
    });
  });

  it('Add newProviderItem to JSONbin, should return error message when there is a error while creating token storage', async () => {
    const jsonbinContextWithoutId = {
      name: 'six7',
      provider: 'jsonbin',
      secret: 'jsonbin',
    };
    const mockCreate = jest.fn().mockReturnValueOnce(null);
    JSONBinTokenStorage.create = mockCreate;
    expect(await result.current.addNewProviderItem(jsonbinContextWithoutId as StorageTypeFormValues)).toEqual({
      status: 'failure',
      errorMessage: ErrorMessages.JSONBIN_CREATE_ERROR,
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`create branch on ${context.provider}`, async () => {
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        mockCreateBranch.mockImplementation(() => (
          Promise.resolve(true)
        ));
        expect(await result.current.addNewBranch(context as StorageTypeCredentials, 'newBranch')).toEqual(true);
      }
    });
  });

  Object.values(contextMap).forEach((context) => {
    it(`fetch branches on ${context.provider}`, async () => {
      if (context === gitHubContext || context === gitLabContext || context === adoContext || context === bitbucketContext) {
        mockFetchBranches.mockImplementation(() => (
          Promise.resolve(['main'])
        ));
        expect(await result.current.fetchBranches(context as StorageTypeCredentials)).toEqual(['main']);
      } else {
        expect(await result.current.fetchBranches(context as StorageTypeCredentials)).toEqual(null);
      }
    });
  });

  it('Read tokens from File, should return token data', async () => {
    expect(await result.current.fetchTokensFromFileOrDirectory({ files: files as unknown as FileList })).toEqual({
      metadata: {
        commitMessage: 'Initial commit',
      },
      status: 'success',
      themes: [
        {
          id: 'light',
          name: 'Light',
          selectedTokenSets: {
            global: 'enabled',
          },
        },
      ],
      tokens: {
        global: [
          {
            value: '#ffffff',
            type: 'color',
            name: 'white',
          },
        ],
      },
    });
  });

  it('Read tokens from File, should return null if there is no tokens on file', async () => {
    mockRetrieve.mockImplementation(() => (
      Promise.resolve(null)
    ));
    expect(await result.current.fetchTokensFromFileOrDirectory({ files: files as unknown as FileList })).toEqual(null);
  });

  it('Read tokens from File, should return null if there is no file', async () => {
    expect(await result.current.fetchTokensFromFileOrDirectory({ files: null })).toEqual(null);
  });

  [...Object.values(contextMap), { provider: 'genericVersionedStorage' }, { provider: 'unknown new provider' }].forEach((context) => {
    it(`checkRemoteChange from ${context.provider}`, async () => {
      if (context === gitHubContext) {
        mockGetCommitSha.mockImplementation(() => (
          Promise.resolve('456')
        ));
        expect(await result.current.checkRemoteChange(context as StorageTypeCredentials)).toEqual(true);
      } else if (context === gitLabContext) {
        mockGetLatestCommitDate.mockImplementation(() => (
          Promise.resolve('Fri Apr 28 2023 23:01:01 GMT+0900')
        ));
        expect(await result.current.checkRemoteChange(context as StorageTypeCredentials)).toEqual(true);
      } else {
        expect(await result.current.checkRemoteChange(context as StorageTypeCredentials)).toEqual(false);
      }
    });
  });
});
