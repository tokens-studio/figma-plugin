import { renderHook } from '@testing-library/react';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { findDifferentState } from '@/utils/findDifferentState';
import { compareLastSyncedState } from '@/utils/compareLastSyncedState';

import {
  useChangedState,
  useChangedStateDiff,
  useHasChanges,
  useSyncCheckForChanges,
} from '../useChangedState';

const mockUpdateCheckForChanges = jest.fn();
const mockDispatch = {
  tokenState: {
    updateCheckForChanges: mockUpdateCheckForChanges,
  },
};

let mockTokens: Record<string, unknown[]> = {};
const mockThemes = [];
let mockStorageType = { provider: StorageProviderType.LOCAL };
let mockLastSyncedState: string | null = null;
const mockTokenFormat = 'dtcg';
let mockTokenSetMetadata: Record<string, unknown> = {};
let mockCheckForChanges = false;

jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector: any) => selector({
    tokenState: {
      tokens: mockTokens,
      themes: mockThemes,
      lastSyncedState: mockLastSyncedState,
      tokenFormat: mockTokenFormat,
      tokenSetMetadata: mockTokenSetMetadata,
      checkForChanges: mockCheckForChanges,
    },
    uiState: {
      storageType: mockStorageType,
    },
  }),
}));

jest.mock('@/selectors', () => ({
  lastSyncedStateSelector: (state: any) => state.tokenState.lastSyncedState,
  remoteDataSelector: (_state: any) => ({ tokens: {}, themes: [], metadata: {} }),
  storageTypeSelector: (state: any) => state.uiState.storageType,
  themesListSelector: (state: any) => state.tokenState.themes,
  tokensSelector: (state: any) => state.tokenState.tokens,
}));

jest.mock('@/selectors/tokenSetMetadataSelector', () => ({
  tokenSetMetadataSelector: (state: any) => state.tokenState.tokenSetMetadata,
}));

jest.mock('@/selectors/tokenFormatSelector', () => ({
  tokenFormatSelector: (state: any) => state.tokenState.tokenFormat,
}));

jest.mock('@/utils/compareLastSyncedState', () => ({
  compareLastSyncedState: jest.fn(() => false), // always "has changes" by default
}));

jest.mock('@/utils/findDifferentState', () => ({
  findDifferentState: jest.fn(() => []),
}));

describe('useChangedState', () => {
  const findDifferentStateMock = findDifferentState as jest.Mock;
  const compareLastSyncedStateMock = compareLastSyncedState as jest.Mock;

  beforeEach(() => {
    mockUpdateCheckForChanges.mockClear();
    findDifferentStateMock.mockClear();
    compareLastSyncedStateMock.mockClear();
    compareLastSyncedStateMock.mockReturnValue(false);
    mockStorageType = { provider: StorageProviderType.LOCAL };
    mockTokens = {};
    mockLastSyncedState = null;
    mockTokenSetMetadata = {};
    mockCheckForChanges = false;
  });

  it('dispatches hasChanges=true for LOCAL provider when state differs from lastSyncedState', () => {
    mockStorageType = { provider: StorageProviderType.LOCAL };
    renderHook(() => useChangedState());
    expect(mockUpdateCheckForChanges).toHaveBeenCalledWith(true);
  });

  it('always dispatches checkForChanges=false for TOKENS_STUDIO_OAUTH regardless of token diff', () => {
    mockStorageType = { provider: StorageProviderType.TOKENS_STUDIO_OAUTH };
    renderHook(() => useChangedState());
    expect(mockUpdateCheckForChanges).toHaveBeenCalledWith(false);
    expect(mockUpdateCheckForChanges).not.toHaveBeenCalledWith(true);
  });

  describe('buildMetadata shape passed to findDifferentState', () => {
    // The push-path metadata must match what the provider actually writes to disk.
    // Git providers persist only { tokenSetOrder }; including tokenSetsData produced a
    // permanent metadata diff that caused empty commits (see #<PR>).
    const gitProviders = [
      StorageProviderType.GITHUB,
      StorageProviderType.GITLAB,
      StorageProviderType.ADO,
      StorageProviderType.BITBUCKET,
    ];

    beforeEach(() => {
      mockTokens = { core: [], semantic: [] };
      mockTokenSetMetadata = { core: { isDynamic: false }, semantic: { isDynamic: true } };
    });

    gitProviders.forEach((provider) => {
      it(`passes { tokenSetOrder } only for ${provider} (no tokenSetsData)`, () => {
        mockStorageType = { provider };
        renderHook(() => useChangedState());

        // Both push (compareState arg) and pull (baseState arg) calls should have the trimmed shape.
        expect(findDifferentStateMock).toHaveBeenCalled();
        const pushCall = findDifferentStateMock.mock.calls[0];
        const pullCall = findDifferentStateMock.mock.calls[1];

        expect(pushCall[1].metadata).toEqual({ tokenSetOrder: ['core', 'semantic'] });
        expect(pushCall[1].metadata).not.toHaveProperty('tokenSetsData');

        expect(pullCall[0].metadata).toEqual({ tokenSetOrder: ['core', 'semantic'] });
        expect(pullCall[0].metadata).not.toHaveProperty('tokenSetsData');
      });
    });

    it('passes { tokenSetOrder, tokenSetsData } for TOKENS_STUDIO_OAUTH', () => {
      mockStorageType = { provider: StorageProviderType.TOKENS_STUDIO_OAUTH };
      renderHook(() => useChangedState());

      const pushCall = findDifferentStateMock.mock.calls[0];
      const pullCall = findDifferentStateMock.mock.calls[1];

      expect(pushCall[1].metadata).toEqual({
        tokenSetOrder: ['core', 'semantic'],
        tokenSetsData: mockTokenSetMetadata,
      });
      expect(pullCall[0].metadata).toEqual({
        tokenSetOrder: ['core', 'semantic'],
        tokenSetsData: mockTokenSetMetadata,
      });
    });

    it('passes empty metadata for LOCAL provider', () => {
      mockStorageType = { provider: StorageProviderType.LOCAL };
      renderHook(() => useChangedState());

      const pushCall = findDifferentStateMock.mock.calls[0];
      expect(pushCall[1].metadata).toEqual({});
    });
  });

  describe('split hooks (useHasChanges, useChangedStateDiff, useSyncCheckForChanges)', () => {
    it('useHasChanges memoizes compareLastSyncedState across multiple callers without running findDifferentState or dispatching', () => {
      mockTokens = { setA: [{ name: 'a', value: '1' }] };
      mockLastSyncedState = 'synced-1';

      const { result: r1 } = renderHook(() => useHasChanges());
      const { result: r2 } = renderHook(() => useHasChanges());

      expect(r1.current).toBe(true);
      expect(r2.current).toBe(true);
      expect(compareLastSyncedStateMock).toHaveBeenCalledTimes(1);
      expect(findDifferentStateMock).not.toHaveBeenCalled();
      expect(mockUpdateCheckForChanges).not.toHaveBeenCalled();
    });

    it('useChangedStateDiff computes only the requested direction without running compareLastSyncedState or dispatching', () => {
      mockStorageType = { provider: StorageProviderType.GITHUB };
      mockTokens = { core: [] };

      renderHook(() => useChangedStateDiff('push'));
      expect(findDifferentStateMock).toHaveBeenCalledTimes(1);
      expect(findDifferentStateMock.mock.calls[0][1].metadata).toEqual({ tokenSetOrder: ['core'] });
      expect(compareLastSyncedStateMock).not.toHaveBeenCalled();
      expect(mockUpdateCheckForChanges).not.toHaveBeenCalled();

      findDifferentStateMock.mockClear();
      renderHook(() => useChangedStateDiff('pull'));
      expect(findDifferentStateMock).toHaveBeenCalledTimes(1);
      expect(findDifferentStateMock.mock.calls[0][0].metadata).toEqual({ tokenSetOrder: ['core'] });
      expect(compareLastSyncedStateMock).not.toHaveBeenCalled();
      expect(mockUpdateCheckForChanges).not.toHaveBeenCalled();
    });

    it('useSyncCheckForChanges dispatches only when checkForChanges differs and never runs findDifferentState', () => {
      mockStorageType = { provider: StorageProviderType.GITHUB };
      mockTokens = { core: [{ name: 't', value: '1' }] };
      mockLastSyncedState = 'synced-2';
      mockCheckForChanges = false;

      renderHook(() => useSyncCheckForChanges());
      expect(mockUpdateCheckForChanges).toHaveBeenCalledTimes(1);
      expect(mockUpdateCheckForChanges).toHaveBeenCalledWith(true);
      expect(findDifferentStateMock).not.toHaveBeenCalled();

      // When checkForChanges already matches, no redundant dispatch occurs
      mockUpdateCheckForChanges.mockClear();
      mockCheckForChanges = true;
      renderHook(() => useSyncCheckForChanges());
      expect(mockUpdateCheckForChanges).not.toHaveBeenCalled();

      // For TOKENS_STUDIO_OAUTH, forces checkForChanges back to false when true
      mockStorageType = { provider: StorageProviderType.TOKENS_STUDIO_OAUTH };
      mockCheckForChanges = true;
      renderHook(() => useSyncCheckForChanges());
      expect(mockUpdateCheckForChanges).toHaveBeenCalledTimes(1);
      expect(mockUpdateCheckForChanges).toHaveBeenCalledWith(false);
    });
  });
});
