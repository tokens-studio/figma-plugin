import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import useManageTokens from './useManageTokens';
import { createMockStore } from '../../../tests/config/setupTest';
import { TokenTypes } from '@/constants/TokenTypes';
import { BackgroundJobs } from '@/constants/BackgroundJobs';

const mockConfirm = jest.fn();

jest.mock('../hooks/useConfirm', () => ({
  __esModule: true,
  default: () => ({
    confirm: mockConfirm,
  }),
}));

describe('useManageTokens', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function renderUseManageTokens(mockStore: ReturnType<typeof createMockStore>) {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={mockStore}>{children}</Provider>
    );
    return renderHook(() => useManageTokens(), { wrapper });
  }

  describe('deleteDuplicates', () => {
    it('dispatches batched deleteDuplicateTokens once when confirmed with duplicates', async () => {
      mockConfirm.mockResolvedValueOnce({ result: true });
      const mockStore = createMockStore({});
      const deleteDuplicateTokensSpy = jest.spyOn(mockStore.dispatch.tokenState, 'deleteDuplicateTokens');
      const startJobSpy = jest.spyOn(mockStore.dispatch.uiState, 'startJob');
      const completeJobSpy = jest.spyOn(mockStore.dispatch.uiState, 'completeJob');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.deleteDuplicates([
          { set: 'global', path: 'color.primary', index: 1 },
          { set: 'global', path: 'color.secondary', index: 3 },
        ]);
      });

      expect(startJobSpy).toHaveBeenCalledWith({
        name: BackgroundJobs.UI_DELETETOKENGROUP,
        isInfinite: true,
      });
      expect(deleteDuplicateTokensSpy).toHaveBeenCalledTimes(1);
      expect(deleteDuplicateTokensSpy).toHaveBeenCalledWith([
        { parent: 'global', path: 'color.primary', index: 1 },
        { parent: 'global', path: 'color.secondary', index: 3 },
      ]);
      expect(completeJobSpy).toHaveBeenCalledWith(BackgroundJobs.UI_DELETETOKENGROUP);
    });

    it('skips deleteDuplicateTokens when confirmed with an empty duplicates list', async () => {
      mockConfirm.mockResolvedValueOnce({ result: true });
      const mockStore = createMockStore({});
      const deleteDuplicateTokensSpy = jest.spyOn(mockStore.dispatch.tokenState, 'deleteDuplicateTokens');
      const completeJobSpy = jest.spyOn(mockStore.dispatch.uiState, 'completeJob');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.deleteDuplicates([]);
      });

      expect(deleteDuplicateTokensSpy).not.toHaveBeenCalled();
      expect(completeJobSpy).toHaveBeenCalledWith(BackgroundJobs.UI_DELETETOKENGROUP);
    });

    it('does nothing when confirmation is cancelled', async () => {
      mockConfirm.mockResolvedValueOnce(false);
      const mockStore = createMockStore({});
      const deleteDuplicateTokensSpy = jest.spyOn(mockStore.dispatch.tokenState, 'deleteDuplicateTokens');
      const startJobSpy = jest.spyOn(mockStore.dispatch.uiState, 'startJob');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.deleteDuplicates([
          { set: 'global', path: 'color.primary', index: 1 },
        ]);
      });

      expect(startJobSpy).not.toHaveBeenCalled();
      expect(deleteDuplicateTokensSpy).not.toHaveBeenCalled();
    });
  });

  describe('createSingleToken & editSingleToken', () => {
    it('adds missing token set before creating a token and skips addTokenSet when set exists', async () => {
      const mockStore = createMockStore({
        tokenState: {
          tokens: {
            global: [],
          },
        },
      });
      const addTokenSetSpy = jest.spyOn(mockStore.dispatch.tokenState, 'addTokenSet');
      const createTokenSpy = jest.spyOn(mockStore.dispatch.tokenState, 'createToken');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.createSingleToken({
          parent: 'newSet',
          type: TokenTypes.COLOR,
          name: 'accent',
          value: '#00ff00',
        });
      });

      expect(addTokenSetSpy).toHaveBeenCalledWith('newSet');
      expect(createTokenSpy).toHaveBeenCalledWith(expect.objectContaining({
        parent: 'newSet',
        name: 'accent',
        value: '#00ff00',
        shouldUpdate: true,
      }));

      addTokenSetSpy.mockClear();

      await act(async () => {
        await result.current.createSingleToken({
          parent: 'global',
          type: TokenTypes.COLOR,
          name: 'base',
          value: '#000000',
          shouldUpdateDocument: false,
        });
      });

      expect(addTokenSetSpy).not.toHaveBeenCalled();
      expect(createTokenSpy).toHaveBeenCalledWith(expect.objectContaining({
        parent: 'global',
        name: 'base',
        shouldUpdate: false,
      }));
    });

    it('renames style and variable references only when oldName is provided on editSingleToken', async () => {
      const mockStore = createMockStore({});
      const editTokenSpy = jest.spyOn(mockStore.dispatch.tokenState, 'editToken');
      const renameStyleSpy = jest.spyOn(mockStore.dispatch.tokenState, 'renameStyleNamesToCurrentTheme');
      const renameVarSpy = jest.spyOn(mockStore.dispatch.tokenState, 'renameVariableNamesToThemes');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.editSingleToken({
          parent: 'global',
          type: TokenTypes.COLOR,
          name: 'brand.primary',
          oldName: 'brand.old',
          value: '#123456',
        });
      });

      expect(editTokenSpy).toHaveBeenCalledWith(expect.objectContaining({
        parent: 'global',
        name: 'brand.primary',
        oldName: 'brand.old',
      }));
      expect(renameStyleSpy).toHaveBeenCalledWith([{ oldName: 'brand.old', newName: 'brand.primary' }]);
      expect(renameVarSpy).toHaveBeenCalledWith([{ oldName: 'brand.old', newName: 'brand.primary' }]);

      renameStyleSpy.mockClear();
      renameVarSpy.mockClear();

      await act(async () => {
        await result.current.editSingleToken({
          parent: 'global',
          type: TokenTypes.COLOR,
          name: 'brand.primary',
          value: '#654321',
        });
      });

      expect(renameStyleSpy).not.toHaveBeenCalled();
      expect(renameVarSpy).not.toHaveBeenCalled();
    });
  });

  describe('importMultipleTokens', () => {
    it('dispatches editMultipleTokens and createMultipleTokens when non-empty arrays are provided', async () => {
      const mockStore = createMockStore({});
      const editMultipleSpy = jest.spyOn(mockStore.dispatch.tokenState, 'editMultipleTokens');
      const createMultipleSpy = jest.spyOn(mockStore.dispatch.tokenState, 'createMultipleTokens');
      const { result } = renderUseManageTokens(mockStore);

      await act(async () => {
        await result.current.importMultipleTokens({
          multipleUpdatedTokens: [{
            parent: 'global',
            type: TokenTypes.COLOR,
            name: 'updated',
            value: '#111111',
          }],
          multipleNewTokens: [{
            parent: 'global',
            type: TokenTypes.COLOR,
            name: 'created',
            value: '#222222',
          }],
        });
      });

      expect(editMultipleSpy).toHaveBeenCalledTimes(1);
      expect(createMultipleSpy).toHaveBeenCalledTimes(1);

      editMultipleSpy.mockClear();
      createMultipleSpy.mockClear();

      await act(async () => {
        await result.current.importMultipleTokens({
          multipleUpdatedTokens: [],
          multipleNewTokens: [],
        });
      });

      expect(editMultipleSpy).not.toHaveBeenCalled();
      expect(createMultipleSpy).not.toHaveBeenCalled();
    });
  });
});
