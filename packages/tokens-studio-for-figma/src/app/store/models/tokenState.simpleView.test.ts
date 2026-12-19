import { init, RematchStore } from '@rematch/core';
import { RootModel } from '@/types/RootModel';
import { models } from './index';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth, reloadStudioProject } from '../providers/tokens-studio/tokensStudioOAuth';
import { renameSimpleMode } from '../providers/tokens-studio/simpleViewActions';
import { notifyToUI } from '@/plugin/notifiers';
import { whenStudioWritesIdle } from '../providers/tokens-studio/studioWrites';

jest.mock('../updateSources', () => jest.fn());
jest.mock('../providers/tokens-studio/tokensStudioOAuth', () => ({
  pushToTokensStudioOAuth: jest.fn(async () => ({ data: { id: 'new-id' } })),
  reloadStudioProject: jest.fn(async () => {}),
}));
jest.mock('../providers/tokens-studio/simpleViewActions', () => ({
  renameSimpleMode: jest.fn(async () => true),
}));
jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));

const mockPush = jest.mocked(pushToTokensStudioOAuth);
const mockReload = jest.mocked(reloadStudioProject);
const actions = () => mockPush.mock.calls.map(([args]) => args.action);

type Store = RematchStore<RootModel, Record<string, never>>;

function setup({ simple, provider = StorageProviderType.TOKENS_STUDIO_OAUTH }: { simple: boolean; provider?: StorageProviderType }): Store {
  const store = init<RootModel>({ models }) as Store;
  store.dispatch.uiState.setApiData({
    provider, id: 'p1', orgId: 'o1', changeSetId: 'cs1', name: 'Northwind',
  } as any);
  store.dispatch.tokenState.setTokens({
    'Color-mode/Light': [{ name: 'bg', value: '#fff', type: 'color' }],
    'Color-mode/Dark': [{ name: 'bg', value: '#000', type: 'color' }],
  } as any);
  store.dispatch.tokenState.setTokenSetMetadata({
    'Color-mode/Light': { id: 's-light' },
    'Color-mode/Dark': { id: 's-dark' },
  });
  store.dispatch.tokenState.setStudioSimpleView({
    projectId: 'p1',
    active: simple,
    collections: simple ? [{
      id: 'g1',
      name: 'Color-mode',
      defaultModeId: 'o-light',
      modes: [
        {
          id: 'o-light', name: 'Light', tokenSetId: 's-light', tokenSetName: 'Color-mode/Light',
        },
        {
          id: 'o-dark', name: 'Dark', tokenSetId: 's-dark', tokenSetName: 'Color-mode/Dark',
        },
      ],
    }] : [],
  });
  return store;
}

// Writes to Studio go one after the other: wait until all are sent.
const flush = async () => {
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  await whenStudioWritesIdle();
};

describe('token set writes in a Tokens Studio project in Simple view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates no set: the local one is undone by a reload', async () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.addTokenSet('Brand');
    await flush();

    expect(actions()).not.toContain('CREATE_TOKEN_SET');
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('Add a collection or a mode'), { error: true });
    expect(mockReload).toHaveBeenCalled();
  });

  it('deletes no set', async () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.deleteTokenSet('Color-mode/Dark');
    await flush();

    expect(actions()).not.toContain('DELETE_TOKEN_SET');
    expect(mockReload).toHaveBeenCalled();
  });

  it('renames a mode set by renaming its mode', async () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.renameTokenSet({ oldName: 'Color-mode/Dark', newName: 'Color-mode/Night' });
    await flush();

    expect(renameSimpleMode).toHaveBeenCalledWith(expect.objectContaining({ id: 'o-dark' }), 'Night');
    expect(actions()).not.toContain('UPDATE_TOKEN_SET');
  });

  it('refuses a rename that moves the set out of its collection', async () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.renameTokenSet({ oldName: 'Color-mode/Dark', newName: 'Brand/Dark' });
    await flush();

    expect(renameSimpleMode).not.toHaveBeenCalled();
    expect(actions()).not.toContain('UPDATE_TOKEN_SET');
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('Rename the collection or the mode instead'), { error: true });
    expect(mockReload).toHaveBeenCalled();
  });

  it('sends no set order', async () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.setTokenSetOrder(['Color-mode/Dark', 'Color-mode/Light']);
    await flush();

    expect(actions()).not.toContain('UPDATE_TOKEN_SET');
  });
});

describe('variable imports and deletes in a Tokens Studio project in Simple view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const importedDark = {
    id: 'color-mode-dark',
    name: 'Dark',
    group: 'Color-mode',
    selectedTokenSets: { 'Color-mode/Dark': 'enabled' },
    $figmaStyleReferences: {},
    $figmaVariableReferences: { bg: 'key-bg', accent: 'key-accent' },
    $figmaCollectionId: 'c1',
    $figmaModeId: 'm2',
  };
  const studioDark = {
    ...importedDark,
    id: 'o-dark',
    selectedTokenSets: { 'Color-mode/Light': 'enabled', 'Color-mode/Dark': 'enabled' },
    $figmaStyleReferences: { bg: 'S:1,' },
    $figmaVariableReferences: { bg: 'key-bg' },
  };

  it('adds an imported mode\'s variable references and keeps its Studio id, sets and styles', () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.replaceThemes([studioDark] as any);

    store.dispatch.tokenState.setThemesFromVariables([importedDark] as any);

    expect(store.getState().tokenState.importedThemes).toEqual({
      newThemes: [],
      updatedThemes: [{ ...studioDark, $figmaVariableReferences: { bg: 'key-bg', accent: 'key-accent' } }],
    });
  });

  it('updates nothing when the references are already there', () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.replaceThemes([{ ...studioDark, $figmaVariableReferences: importedDark.$figmaVariableReferences }] as any);

    store.dispatch.tokenState.setThemesFromVariables([importedDark] as any);

    expect(store.getState().tokenState.importedThemes.updatedThemes).toEqual([]);
  });

  it('keeps today\'s merge in an Advanced project', () => {
    const store = setup({ simple: false });
    store.dispatch.tokenState.replaceThemes([studioDark] as any);

    store.dispatch.tokenState.setThemesFromVariables([importedDark] as any);

    expect(store.getState().tokenState.importedThemes.updatedThemes).toEqual([
      { ...importedDark, selectedTokenSets: studioDark.selectedTokenSets },
    ]);
  });

  it('merges a renamed mode once the file syncs with GitHub instead', () => {
    const store = setup({ simple: true });
    store.dispatch.tokenState.replaceThemes([studioDark] as any);
    store.dispatch.uiState.setApiData({ provider: StorageProviderType.GITHUB, id: 'acme/tokens', name: 'GitHub' } as any);
    const renamed = { ...importedDark, name: 'Night' };

    store.dispatch.tokenState.setThemesFromVariables([renamed] as any);

    expect(store.getState().tokenState.importedThemes.updatedThemes).toEqual([
      { ...renamed, selectedTokenSets: studioDark.selectedTokenSets },
    ]);
  });

  it('forgets the Simple view read when the file switches to local tokens or another project', () => {
    const local = setup({ simple: true });
    local.dispatch.uiState.setStorage({ provider: StorageProviderType.LOCAL });
    expect(local.getState().tokenState.studioSimpleView).toBeNull();

    const otherProject = setup({ simple: true });
    otherProject.dispatch.uiState.setApiData({
      provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p2', orgId: 'o1', name: 'Other',
    } as any);
    expect(otherProject.getState().tokenState.studioSimpleView).toBeNull();

    const sameProject = setup({ simple: true });
    sameProject.dispatch.uiState.setApiData({
      provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p1', orgId: 'o1', changeSetId: 'cs2', name: 'Northwind',
    } as any);
    expect(sameProject.getState().tokenState.studioSimpleView?.projectId).toBe('p1');
  });

  it('takes refused sets out of the imported tokens', () => {
    const store = setup({ simple: true });
    const token = (parent?: string) => ({
      name: 'bg', value: '#fff', type: 'color', parent,
    });
    store.dispatch.tokenState.setTokensFromVariables({ colors: [token('Color-mode/New'), token('Motion/Mode 1')] } as any);

    store.dispatch.tokenState.removeImportedTokensOfSets(['Motion/Mode 1']);

    expect(store.getState().tokenState.importedTokens.newTokens.map(({ parent }) => parent)).toEqual(['Color-mode/New']);
  });

  it('keeps a set order that is older than the sets from adding or dropping one', () => {
    const store = setup({ simple: true });

    store.dispatch.tokenState.setTokenSetOrder(['Color-mode/Dark', 'Motion/Mode 1']);

    const { tokens } = store.getState().tokenState;
    expect(Object.keys(tokens)).toEqual(['Color-mode/Dark', 'Color-mode/Light']);
    expect(Object.values(tokens).every(Array.isArray)).toBe(true);
  });

  const deleteFrom = async (store: Store, parent: string) => {
    store.dispatch.tokenState.deleteToken({ parent, path: 'bg', id: 't1' } as any);
    await flush();
    mockPush.mock.calls.find(([args]) => args.action === 'DELETE_TOKEN')?.[0].successCallback?.({});
  };

  it('reloads after a delete from the default mode, which deletes the other modes\' values too', async () => {
    const store = setup({ simple: true });

    await deleteFrom(store, 'Color-mode/Light');

    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('reloads nothing after a delete from another mode or in an Advanced project', async () => {
    await deleteFrom(setup({ simple: true }), 'Color-mode/Dark');
    await deleteFrom(setup({ simple: false }), 'Color-mode/Light');

    expect(actions()).toEqual(['DELETE_TOKEN', 'DELETE_TOKEN']);
    expect(mockReload).not.toHaveBeenCalled();
  });
});

describe('token set writes in any other project keep today\'s payloads', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates, renames, reorders and deletes sets in an Advanced Studio project', async () => {
    const store = setup({ simple: false });
    store.dispatch.tokenState.addTokenSet('Brand');
    store.dispatch.tokenState.renameTokenSet({ oldName: 'Color-mode/Dark', newName: 'Color-mode/Night' });
    store.dispatch.tokenState.setTokenSetOrder(['Color-mode/Light', 'Color-mode/Night']);
    store.dispatch.tokenState.deleteTokenSet('Color-mode/Light');
    await flush();

    expect(mockPush.mock.calls.map(([args]) => [args.action, args.data])).toEqual([
      ['CREATE_TOKEN_SET', { name: 'Brand' }],
      ['UPDATE_TOKEN_SET', { id: 's-dark', name: 'Color-mode/Night' }],
      ['UPDATE_TOKEN_SET', { id: 's-light', order_index: 0 }],
      ['DELETE_TOKEN_SET', { id: 's-light' }],
    ]);
    expect(renameSimpleMode).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it('ignores a Simple view read once the file syncs with another provider', async () => {
    const store = setup({ simple: true, provider: StorageProviderType.GITHUB });
    store.dispatch.tokenState.addTokenSet('Brand');
    store.dispatch.tokenState.deleteTokenSet('Color-mode/Light');
    await flush();

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
    expect(Object.keys(store.getState().tokenState.tokens)).toEqual(['Color-mode/Dark', 'Brand']);
  });
});
