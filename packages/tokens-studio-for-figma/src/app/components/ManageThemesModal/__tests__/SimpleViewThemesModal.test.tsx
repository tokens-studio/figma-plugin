import React from 'react';
import { Provider } from 'react-redux';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMockStore, render } from '../../../../../tests/config/setupTest';
import { ManageThemesModal } from '../ManageThemesModal';
import { StorageProviderType } from '@/constants/StorageProviderType';
import {
  addSimpleCollection, addSimpleMode, deleteSimpleCollection, deleteSimpleMode, reorderSimpleModes, renameSimpleCollection,
  renameSimpleMode,
} from '@/app/store/providers/tokens-studio/simpleViewActions';
import { enqueueStudioWrite, newPlaceholder } from '@/app/store/providers/tokens-studio/studioWrites';

jest.mock('@/app/store/providers/tokens-studio/simpleViewActions', () => ({
  addSimpleCollection: jest.fn(),
  addSimpleMode: jest.fn(),
  copySimpleModeValues: jest.fn(),
  deleteSimpleCollection: jest.fn(),
  deleteSimpleMode: jest.fn(),
  renameSimpleCollection: jest.fn(),
  renameSimpleMode: jest.fn(),
  reorderSimpleModes: jest.fn(),
  setSimpleDefaultMode: jest.fn(),
}));
const mockConfirm = jest.fn();
jest.mock('../../../hooks/useConfirm', () => ({
  __esModule: true,
  default: () => ({ confirm: mockConfirm }),
}));

const collection = {
  id: 'g1',
  name: 'Color-mode',
  defaultModeId: 'o-light',
  modes: [
    { id: 'o-light', name: 'Light', tokenSetName: 'Color-mode/Light' },
    { id: 'o-dark', name: 'Dark', tokenSetName: 'Color-mode/Dark' },
  ],
};

const themes = [
  {
    id: 'o-light', name: 'Light', group: 'Color-mode', selectedTokenSets: { 'Color-mode/Light': 'enabled' },
  },
  {
    id: 'o-dark', name: 'Dark', group: 'Color-mode', selectedTokenSets: { 'Color-mode/Light': 'enabled', 'Color-mode/Dark': 'enabled' },
  },
];

const renderModal = ({ provider = StorageProviderType.TOKENS_STUDIO_OAUTH, active = true, collections = [collection] } = {}) => {
  const api = {
    provider, id: 'p1', orgId: 'o1', name: 'Northwind',
  };
  const mockStore = createMockStore({
    uiState: { api, storageType: api } as any,
    tokenState: {
      tokens: { 'Color-mode/Light': [], 'Color-mode/Dark': [] },
      themes,
      studioSimpleView: { projectId: 'p1', active, collections: active ? collections : [] },
    } as any,
  });
  const result = render(
    <Provider store={mockStore}>
      <ManageThemesModal />
    </Provider>,
  );
  return Object.assign(result, { mockStore });
};

describe('ManageThemesModal for a Tokens Studio project in Simple view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfirm.mockResolvedValue(true);
  });

  it('shows collections and modes, with the default mode, and no set picker', () => {
    const result = renderModal();

    expect(result.getByTestId('simple-view-themes')).toBeInTheDocument();
    expect(result.getByText('Color-mode')).toBeInTheDocument();
    expect(result.getByTestId('simple-mode-Color-mode-Light')).toHaveTextContent('simpleView.default');
    expect(result.getByTestId('simple-mode-Color-mode-Dark')).not.toHaveTextContent('simpleView.default');
    expect(result.queryByText('newTheme')).not.toBeInTheDocument();
    expect(result.queryByTestId('button-manage-themes-modal-new-theme')).not.toBeInTheDocument();
  });

  it('adds a collection', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('button-simple-new-collection'));
    await user.type(result.getByTestId('simple-new-collection-input'), 'Density');
    await user.click(result.getByTestId('simple-new-collection-submit'));

    expect(addSimpleCollection).toHaveBeenCalledWith('Density');
  });

  it('adds a mode to a collection', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-collection-Color-mode-add-mode'));
    await user.type(result.getByTestId('simple-new-mode-input'), 'High-contrast');
    await user.click(result.getByTestId('simple-new-mode-submit'));

    expect(addSimpleMode).toHaveBeenCalledWith(collection, 'High-contrast');
  });

  it('reorders modes', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    expect(result.getByTestId('simple-mode-Light-up')).toBeDisabled();
    await user.click(result.getByTestId('simple-mode-Light-down'));

    expect(reorderSimpleModes).toHaveBeenCalledWith(collection, ['o-dark', 'o-light']);
  });

  it('keeps a form open, with what was typed, when Studio confirms the collection it is in', async () => {
    const user = userEvent.setup();
    const placeholder = newPlaceholder('collection');
    const density = {
      id: placeholder, name: 'Density', defaultModeId: undefined, modes: [],
    };
    const result = renderModal({ collections: [collection, density] as any });

    await user.click(result.getByTestId('simple-collection-Density-add-mode'));
    await user.type(result.getByTestId('simple-new-mode-input'), 'Compact');

    await act(async () => {
      await enqueueStudioWrite({
        failure: 'x', creates: [placeholder], send: async () => ({}), confirm: () => ({ [placeholder]: 'g-density' }),
      });
      result.mockStore.dispatch.tokenState.setStudioSimpleView({
        projectId: 'p1', active: true, collections: [collection, { ...density, id: 'g-density' }],
      } as any);
    });

    expect(result.getByTestId('simple-new-mode-input')).toHaveValue('Compact');
  });

  it('renames a collection from its menu', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-collection-Color-mode-menu'));
    await user.click(await result.findByText('simpleView.rename'));
    const input = result.getByTestId('simple-rename-collection-input');
    await user.clear(input);
    await user.type(input, 'Appearance');
    await user.click(result.getByTestId('simple-rename-collection-submit'));

    expect(renameSimpleCollection).toHaveBeenCalledWith(collection, 'Appearance');
  });

  it('sends nothing when a collection is saved under the name it has', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-collection-Color-mode-menu'));
    await user.click(await result.findByText('simpleView.rename'));
    await user.click(result.getByTestId('simple-rename-collection-submit'));

    expect(renameSimpleCollection).not.toHaveBeenCalled();
    expect(result.queryByTestId('simple-rename-collection-form')).not.toBeInTheDocument();
  });

  it('renames a mode from its menu', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-mode-Dark-menu'));
    await user.click(await result.findByText('simpleView.rename'));
    const input = result.getByTestId('simple-rename-mode-input');
    expect(input).toHaveValue('Dark');
    await user.clear(input);
    await user.type(input, 'Night');
    await user.click(result.getByTestId('simple-rename-mode-submit'));

    expect(renameSimpleMode).toHaveBeenCalledWith(collection.modes[1], 'Night');
  });

  it.each([true, false])('deletes a mode only once the user confirms (confirmed: %s)', async (confirmed) => {
    mockConfirm.mockResolvedValue(confirmed);
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-mode-Dark-menu'));
    await user.click(await result.findByText('simpleView.deleteMode'));

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(jest.mocked(deleteSimpleMode).mock.calls).toEqual(confirmed ? [[collection.modes[1]]] : []);
  });

  it.each([true, false])('deletes a collection only once the user confirms (confirmed: %s)', async (confirmed) => {
    mockConfirm.mockResolvedValue(confirmed);
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('simple-collection-Color-mode-menu'));
    await user.click(await result.findByText('simpleView.deleteCollection'));

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(jest.mocked(deleteSimpleCollection).mock.calls).toEqual(confirmed ? [[collection]] : []);
  });

  it('doesn\'t offer to delete the only mode of a collection', async () => {
    const user = userEvent.setup();
    const result = renderModal({ collections: [{ ...collection, modes: [collection.modes[0]] }] });

    await user.click(result.getByTestId('simple-mode-Light-menu'));

    expect(await result.findByText('simpleView.lastModeHint')).toHaveAttribute('data-disabled');
  });

  it('closes an open form on Escape, not the modal', async () => {
    const user = userEvent.setup();
    const result = renderModal();

    await user.click(result.getByTestId('button-simple-new-collection'));
    await user.type(result.getByTestId('simple-new-collection-input'), 'Density{Escape}');

    expect(result.queryByTestId('simple-new-collection-form')).not.toBeInTheDocument();
    expect(result.getByTestId('simple-view-themes')).toBeInTheDocument();
    expect(addSimpleCollection).not.toHaveBeenCalled();
  });

  it('explains collections in a project without any, until one is being added', async () => {
    const user = userEvent.setup();
    const result = renderModal({ collections: [] });

    expect(result.getByText('simpleView.emptyTitle')).toBeInTheDocument();
    await user.click(result.getByTestId('button-simple-new-collection'));

    expect(result.queryByText('simpleView.emptyTitle')).not.toBeInTheDocument();
  });
});

describe('ManageThemesModal for every other project', () => {
  it('keeps the theme editor for an Advanced Studio project', () => {
    const result = renderModal({ active: false });

    expect(result.queryByTestId('simple-view-themes')).not.toBeInTheDocument();
    expect(result.getByTestId('button-manage-themes-modal-new-theme')).toBeInTheDocument();
  });

  it('keeps the theme editor for another provider, whatever Simple view was read before', () => {
    const result = renderModal({ provider: StorageProviderType.GITHUB });

    expect(result.queryByTestId('simple-view-themes')).not.toBeInTheDocument();
    expect(result.getByTestId('button-manage-themes-modal-new-theme')).toBeInTheDocument();
  });
});
