import React from 'react';
import { act, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { createMockStore, render } from '../../../tests/config/setupTest';
import TokenSetSelector from './TokenSetSelector';
import { StorageProviderType } from '@/constants/StorageProviderType';
import {
  addSimpleCollection, addSimpleMode, renameSimpleCollection, renameSimpleMode,
} from '@/app/store/providers/tokens-studio/simpleViewActions';
import { notifyToUI } from '@/plugin/notifiers';
import { enqueueStudioWrite, newPlaceholder } from '@/app/store/providers/tokens-studio/studioWrites';

jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));
jest.mock('@/app/store/providers/tokens-studio/simpleViewActions', () => ({
  addSimpleCollection: jest.fn(),
  addSimpleMode: jest.fn(),
  renameSimpleCollection: jest.fn(),
  renameSimpleMode: jest.fn(),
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

const noop = () => {};

const renderSelector = ({
  provider = StorageProviderType.TOKENS_STUDIO_OAUTH, active = true, extraSets = [] as string[],
} = {}) => {
  const api = {
    provider, id: 'p1', orgId: 'o1', name: 'Northwind',
  };
  const mockStore = createMockStore({
    uiState: { api, storageType: api, sidebarWidth: 200 } as any,
    tokenState: {
      tokens: { 'Color-mode/Light': [], 'Color-mode/Dark': [], ...Object.fromEntries(extraSets.map((set) => [set, []])) },
      usedTokenSet: {},
      activeTokenSet: 'Color-mode/Light',
      studioSimpleView: { projectId: 'p1', active, collections: active ? [collection] : [] },
    } as any,
  });
  return Object.assign(render(
    <Provider store={mockStore}>
      <TokenSetSelector saveScrollPositionSet={noop} />
    </Provider>,
  ), { store: mockStore });
};

// A pull, a rebuild or a confirmed write stores a new Simple view object, often with the same content.
const pullSameView = (store: ReturnType<typeof createMockStore>) => act(() => {
  store.dispatch.tokenState.setStudioSimpleView({
    projectId: 'p1', active: true, collections: [{ ...collection, modes: collection.modes.map((mode) => ({ ...mode })) }],
  });
});

describe('TokenSetSelector for a Tokens Studio project in Simple view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('offers Add collection instead of New set, and a "+" on the collection folder', () => {
    const result = renderSelector();

    expect(result.getByTestId('button-simple-add-collection')).toBeInTheDocument();
    expect(result.queryByTestId('button-simple-add-mode')).not.toBeInTheDocument();
    expect(result.queryByTestId('button-new-token-set')).not.toBeInTheDocument();
    expect(result.getByTestId('tokensetitem-Color-mode-add')).toBeInTheDocument();
  });

  it('offers no "+" on a folder that is no collection', () => {
    const result = renderSelector({ extraSets: ['Loose/One'] });

    expect(result.queryByTestId('tokensetitem-Loose-add')).not.toBeInTheDocument();
  });

  it('adds a collection', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.click(result.getByTestId('button-simple-add-collection'));
    await user.type(result.getByTestId('simple-add-name-input'), 'Density');
    await user.click(result.getByTestId('simple-add-submit'));

    expect(addSimpleCollection).toHaveBeenCalledWith('Density');
  });

  it('renames a mode set by renaming its mode, and offers no duplicate, delete or treat as source', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Dark') });
    expect(result.queryByText('duplicate')).not.toBeInTheDocument();
    expect(result.queryByText('delete')).not.toBeInTheDocument();
    expect(result.queryByText('sets.treatAsSource')).not.toBeInTheDocument();
    await user.click(await result.findByText('rename'));
    const input = result.getByTestId('simple-rename-input');
    await waitFor(() => expect(input).toHaveValue('Dark'));
    await user.clear(input);
    await user.type(input, 'Night');
    await user.click(result.getByTestId('simple-rename-submit'));

    expect(renameSimpleMode).toHaveBeenCalledWith(collection.modes[1], 'Night');
  });
});

describe('TokenSetSelector renames and adds in a Simple project', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renames a collection folder by renaming the collection', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode') });
    await user.click(await result.findByText('rename'));
    const input = result.getByTestId('simple-rename-input');
    await waitFor(() => expect(input).toHaveValue('Color-mode'));
    await user.clear(input);
    await user.type(input, 'Appearance');
    await user.click(result.getByTestId('simple-rename-submit'));

    expect(renameSimpleCollection).toHaveBeenCalledWith(collection, 'Appearance');
  });

  it('closes the rename without a call when it is cancelled or unchanged', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Light') });
    await user.click(await result.findByText('rename'));
    await user.click(result.getByText('cancel'));
    expect(result.queryByTestId('simple-rename-input')).not.toBeInTheDocument();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Light') });
    await user.click(await result.findByText('rename'));
    await user.click(result.getByTestId('simple-rename-submit'));

    expect(renameSimpleMode).not.toHaveBeenCalled();
    expect(renameSimpleCollection).not.toHaveBeenCalled();
  });

  it('refuses to rename a set that is no mode\'s set', async () => {
    const user = userEvent.setup();
    const result = renderSelector({ extraSets: ['Loose'] });

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Loose') });
    await user.click(await result.findByText('rename'));

    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('Rename the collection or the mode instead'), { error: true });
    expect(result.queryByTestId('simple-rename-input')).not.toBeInTheDocument();
  });

  it('adds a mode to the collection whose "+" was clicked', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.click(result.getByTestId('tokensetitem-Color-mode-add'));
    expect(result.getByText('simpleView.addModeTo')).toBeInTheDocument();
    await user.type(result.getByTestId('simple-add-name-input'), 'Sepia');
    await user.click(result.getByTestId('simple-add-submit'));

    expect(addSimpleMode).toHaveBeenCalledWith(collection, 'Sepia');
  });

  it('keeps the mode name typed into Add mode when a pull lands', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.click(result.getByTestId('tokensetitem-Color-mode-add'));
    await user.type(result.getByTestId('simple-add-name-input'), 'Sepia');
    pullSameView(result.store);

    expect(result.getByTestId('simple-add-name-input')).toHaveValue('Sepia');
  });

  it('keeps the name typed into Rename when a pull lands', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Dark') });
    await user.click(await result.findByText('rename'));
    const input = result.getByTestId('simple-rename-input');
    await waitFor(() => expect(input).toHaveValue('Dark'));
    await user.clear(input);
    await user.type(input, 'Night');
    pullSameView(result.store);

    expect(result.getByTestId('simple-rename-input')).toHaveValue('Night');
  });

  it('keeps the mode name typed into Add mode when Studio confirms the collection', async () => {
    const user = userEvent.setup();
    const result = renderSelector();
    const placeholder = newPlaceholder('collection');
    const pending = { ...collection, id: placeholder };
    act(() => {
      result.store.dispatch.tokenState.setStudioSimpleView({ projectId: 'p1', active: true, collections: [pending] });
    });

    await user.click(result.getByTestId('tokensetitem-Color-mode-add'));
    await user.type(result.getByTestId('simple-add-name-input'), 'Sepia');
    await act(async () => {
      await enqueueStudioWrite({
        failure: 'x', creates: [placeholder], send: async () => ({}), confirm: () => ({ [placeholder]: 'g1' }),
      });
      result.store.dispatch.tokenState.setStudioSimpleView({ projectId: 'p1', active: true, collections: [collection] });
    });

    expect(result.getByTestId('simple-add-name-input')).toHaveValue('Sepia');
  });

  it('starts from the right name when the dialog opens for another mode or collection', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Dark') });
    await user.click(await result.findByText('rename'));
    await waitFor(() => expect(result.getByTestId('simple-rename-input')).toHaveValue('Dark'));
    await user.type(result.getByTestId('simple-rename-input'), '-edited');
    await user.click(result.getByText('cancel'));
    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode') });
    await user.click(await result.findByText('rename'));

    await waitFor(() => expect(result.getByTestId('simple-rename-input')).toHaveValue('Color-mode'));
  });

  it('cancels adding without a call', async () => {
    const user = userEvent.setup();
    const result = renderSelector();

    await user.click(result.getByTestId('button-simple-add-collection'));
    await user.click(result.getByText('cancel'));

    expect(addSimpleCollection).not.toHaveBeenCalled();
    expect(result.queryByTestId('simple-add-name-input')).not.toBeInTheDocument();
  });
});

describe('TokenSetSelector for every other project', () => {
  it('keeps New set and the full set menu for an Advanced Studio project', async () => {
    const user = userEvent.setup();
    const result = renderSelector({ active: false });

    expect(result.getByTestId('button-new-token-set')).toBeInTheDocument();
    expect(result.queryByTestId('button-simple-add-collection')).not.toBeInTheDocument();
    await user.pointer({ keys: '[MouseRight]', target: result.getByTestId('tokensetitem-Color-mode/Dark') });
    expect(await result.findByText('duplicate')).toBeInTheDocument();
    expect(result.getByText('delete')).toBeInTheDocument();
    expect(result.getByText('sets.treatAsSource')).toBeInTheDocument();
    expect(result.queryByTestId('tokensetitem-Color-mode-add')).not.toBeInTheDocument();
  });

  it('keeps New set for another provider', () => {
    const result = renderSelector({ provider: StorageProviderType.GITHUB });

    expect(result.getByTestId('button-new-token-set')).toBeInTheDocument();
    expect(result.queryByTestId('button-simple-add-collection')).not.toBeInTheDocument();
    expect(result.queryByTestId('tokensetitem-Color-mode-add')).not.toBeInTheDocument();
  });
});
