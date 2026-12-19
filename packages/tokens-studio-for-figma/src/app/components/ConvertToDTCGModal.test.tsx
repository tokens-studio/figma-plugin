import React from 'react';
import { render, resetStore } from '../../../tests/config/setupTest';
import { store } from '../store';
import { ConvertToDTCGModal } from './ConvertToDTCGModal';
import * as useChangedStateModule from '@/hooks/useChangedState';
import { StorageProviderType } from '@/constants/StorageProviderType';

describe('ConvertToDTCGModal', () => {
  beforeEach(() => {
    resetStore();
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
});
