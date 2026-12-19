import React from 'react';
import { fireEvent, render, resetStore } from '../../../tests/config/setupTest';
import { store } from '../store';
import { ConvertToDTCGModal } from './ConvertToDTCGModal';
import * as useChangedStateModule from '@/hooks/useChangedState';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';

const mockPushTokens = jest.fn();

jest.mock('../store/remoteTokens', () => ({
  __esModule: true,
  default: () => ({
    pushTokens: mockPushTokens,
  }),
}));

describe('ConvertToDTCGModal', () => {
  beforeEach(() => {
    resetStore();
    mockPushTokens.mockReset();
  });

  it('does not mount hooks or render modal content while closed', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges');

    const { container } = render(<ConvertToDTCGModal />, { store });

    expect(container.firstChild).toBeNull();
    expect(hasChangesSpy).not.toHaveBeenCalled();
    hasChangesSpy.mockRestore();
  });

  it('mounts modal content and checks hasChanges when open', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges');
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.GITHUB });
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByRole } = render(<ConvertToDTCGModal />, { store });

    expect(hasChangesSpy).toHaveBeenCalled();
    expect(getByRole('dialog')).toBeInTheDocument();
    hasChangesSpy.mockRestore();
  });

  it('closes the modal when the close button is clicked', () => {
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.LOCAL });
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByTestId } = render(<ConvertToDTCGModal />, { store });
    fireEvent.click(getByTestId('close-button'));

    expect(store.getState().uiState.showConvertTokenFormatModal).toBe(false);
  });

  it('converts Legacy to DTCG locally without pushing tokens', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges').mockReturnValue(false);
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.LOCAL });
    store.dispatch.tokenState.setTokenFormat(TokenFormatOptions.Legacy);
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByRole } = render(<ConvertToDTCGModal />, { store });
    fireEvent.click(getByRole('button', { name: 'converttow3c' }));

    expect(store.getState().tokenState.tokenFormat).toBe(TokenFormatOptions.DTCG);
    expect(store.getState().uiState.showConvertTokenFormatModal).toBe(false);
    expect(mockPushTokens).not.toHaveBeenCalled();
    hasChangesSpy.mockRestore();
  });

  it('converts Legacy to DTCG on remote storage and pushes with conversion override', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges').mockReturnValue(false);
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.GITHUB });
    store.dispatch.tokenState.setTokenFormat(TokenFormatOptions.Legacy);
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByRole } = render(<ConvertToDTCGModal />, { store });
    fireEvent.click(getByRole('button', { name: 'converttow3c' }));

    expect(store.getState().tokenState.tokenFormat).toBe(TokenFormatOptions.DTCG);
    expect(store.getState().uiState.showConvertTokenFormatModal).toBe(false);
    expect(mockPushTokens).toHaveBeenCalledWith({
      overrides: {
        branch: 'w3c-dtcg-conversion',
        commitMessage: 'Convert to W3C DTCG format, read more at https://docs.tokens.studio/convert-to-dtcg-format',
      },
    });
    hasChangesSpy.mockRestore();
  });

  it('reverts DTCG to Legacy on remote storage and pushes with revert override', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges').mockReturnValue(false);
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.GITHUB });
    store.dispatch.tokenState.setTokenFormat(TokenFormatOptions.DTCG);
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByRole, getByText } = render(<ConvertToDTCGModal />, { store });
    expect(getByText('w3cformatmodaldescription')).toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: 'converttolegacy' }));

    expect(store.getState().tokenState.tokenFormat).toBe(TokenFormatOptions.Legacy);
    expect(store.getState().uiState.showConvertTokenFormatModal).toBe(false);
    expect(mockPushTokens).toHaveBeenCalledWith({
      overrides: {
        branch: 'w3c-dtcg-conversion-revert',
        commitMessage: 'Revert conversion to W3C DTCG format',
      },
    });
    hasChangesSpy.mockRestore();
  });

  it('disables conversion and shows error when remote storage has unsaved changes', () => {
    const hasChangesSpy = jest.spyOn(useChangedStateModule, 'useHasChanges').mockReturnValue(true);
    store.dispatch.uiState.setStorage({ provider: StorageProviderType.GITHUB });
    store.dispatch.tokenState.setTokenFormat(TokenFormatOptions.Legacy);
    store.dispatch.uiState.setShowConvertTokenFormatModal(true);

    const { getByRole, getByText } = render(<ConvertToDTCGModal />, { store });

    expect(getByRole('button', { name: 'converttow3c' })).toBeDisabled();
    expect(getByText('pushfirsterror')).toBeInTheDocument();
    hasChangesSpy.mockRestore();
  });
});
