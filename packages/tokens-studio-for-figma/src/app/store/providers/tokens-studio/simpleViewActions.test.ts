import { store } from '@/app/store';
import { useAuthStore } from '@/app/store/useAuthStore';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { fetchProjectDataRest } from '@/utils/tokensStudio/fetchProjectDataRest';
import { RestTimeoutError } from '@/utils/tokensStudio/RestTimeoutError';
import { notifyToUI } from '@/plugin/notifiers';
import type { StudioSimpleCollection, StudioSimpleMode } from '@/types/StudioSimpleView';
import {
  addSimpleCollection,
  addSimpleMode,
  copySimpleModeValues,
  deleteSimpleCollection,
  deleteSimpleMode,
  renameSimpleCollection,
  renameSimpleMode,
  reorderSimpleModes,
  setSimpleDefaultMode,
} from './simpleViewActions';
import { findCollectionByFolder } from '@/utils/tokensStudio/simpleView';
import { whenStudioWritesIdle } from './studioWrites';
import { reloadStudioProject } from './tokensStudioOAuth';

jest.mock('@/utils/tokensStudio/fetchProjectDataRest', () => ({ fetchProjectDataRest: jest.fn() }));
jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));
jest.spyOn(console, 'error').mockImplementation(() => {});

const collection: StudioSimpleCollection = {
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
};
const [light, dark] = collection.modes;

type Sent = { method: string; path: string; query: string; body: unknown };
type Reply = { status: number; body: unknown };
let sent: Sent[] = [];
let respond: (request: Sent) => Reply | Promise<Reply> = () => ({ status: 200, body: { data: {} } });

function mockFetch() {
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const request = {
      method: init?.method ?? 'GET',
      path: url.pathname,
      query: url.search,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    sent.push(request);
    const { status, body } = await respond(request);
    return { ok: status < 400, status, json: async () => body } as Response;
  }) as any;
}

function connect({ simple }: { simple: boolean }) {
  store.dispatch.uiState.setApiData({
    provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p1', orgId: 'o1', branch: 'main', changeSetId: 'cs1', name: 'Northwind',
  } as any);
  store.dispatch.tokenState.setStudioSimpleView({ projectId: 'p1', active: simple, collections: simple ? [collection] : [] });
}

const writes = () => sent.map(({ method, path, body }) => [method, path, body]);

describe('Simple view theme management', () => {
  beforeEach(() => {
    sent = [];
    respond = () => ({ status: 200, body: { data: {} } });
    mockFetch();
    jest.mocked(notifyToUI).mockReset();
    jest.mocked(fetchProjectDataRest).mockReset().mockResolvedValue(null);
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
    connect({ simple: true });
  });

  it('adds a collection, then pulls the project for its Default mode and set', async () => {
    await addSimpleCollection('Density');

    expect(writes()).toEqual([['POST', '/api/v1/projects/p1/theme_groups', { theme_group: { name: 'Density' } }]]);
    expect(sent[0].query).toBe('?change_set_id=cs1');
    expect(fetchProjectDataRest).toHaveBeenCalledWith('token', expect.any(String), 'p1', 'main');
    expect(notifyToUI).toHaveBeenCalledWith('Added collection "Density" to Tokens Studio');
  });

  it('keeps a collection set to "None" empty through the pull after a write, and gives a collection added meanwhile its first mode', async () => {
    const theme = (id: string, name: string, group: string) => ({
      id, name, group, selectedTokenSets: { [`${group}/${name}`]: 'enabled' },
    });
    const colorModes = [theme('o-light', 'Light', 'Color-mode'), theme('o-dark', 'Dark', 'Color-mode')];
    const brandModes = [theme('b-default', 'Default', 'Brand'), theme('b-alt', 'Alt', 'Brand')];
    store.dispatch.tokenState.setTokenData({
      values: {
        'Color-mode/Light': [], 'Color-mode/Dark': [], 'Brand/Default': [], 'Brand/Alt': [],
      },
      themes: [...colorModes, ...brandModes] as any,
      activeTheme: { 'Color-mode': 'o-dark', Brand: 'b-default' },
    });
    store.dispatch.tokenState.setActiveTheme({ newActiveTheme: { 'Color-mode': 'o-dark' }, shouldUpdateNodes: false });
    jest.mocked(fetchProjectDataRest).mockResolvedValue({
      tokens: {
        'Color-mode/Light': [], 'Color-mode/Dark': [], 'Brand/Default': [], 'Brand/Alt': [], 'Density/Default': [],
      },
      themes: [...colorModes, ...brandModes, theme('d-default', 'Default', 'Density')],
      tokenSets: {},
      themeGroups: {},
      tokenSetOrder: ['Color-mode/Light', 'Color-mode/Dark', 'Brand/Default', 'Brand/Alt', 'Density/Default'],
      changeSetId: 'cs1',
      simpleView: { projectId: 'p1', active: true, collections: [collection] },
    } as any);

    await addSimpleCollection('Density');

    expect(store.getState().tokenState.activeTheme).toEqual({ 'Color-mode': 'o-dark', Density: 'd-default' });
  });

  it('adds a mode with its own set, never seeded from another mode', async () => {
    await addSimpleMode(collection, 'High contrast');

    expect(writes()).toEqual([[
      'POST', '/api/v1/projects/p1/theme_options',
      { theme_option: { theme_group_id: 'g1', name: 'High contrast', create_set: true } },
    ]]);
  });

  it('renames and deletes collections and modes', async () => {
    await renameSimpleCollection(collection, 'Appearance');
    await deleteSimpleCollection(collection);
    await renameSimpleMode(dark, 'Night');
    await deleteSimpleMode(dark);

    expect(writes()).toEqual([
      ['PATCH', '/api/v1/projects/p1/theme_groups/g1', { theme_group: { name: 'Appearance' } }],
      ['DELETE', '/api/v1/projects/p1/theme_groups/g1', undefined],
      ['PATCH', '/api/v1/projects/p1/theme_options/o-dark', { theme_option: { name: 'Night' } }],
      ['DELETE', '/api/v1/projects/p1/theme_options/o-dark', undefined],
    ]);
  });

  it('picks the default mode', async () => {
    await setSimpleDefaultMode(collection, dark);

    expect(writes()).toEqual([
      ['PATCH', '/api/v1/projects/p1/theme_groups/g1', { theme_group: { default_theme_option_id: 'o-dark' } }],
    ]);
  });

  it('reorders modes, and a mode moved to the top becomes the default', async () => {
    await reorderSimpleModes(collection, ['o-dark', 'o-light']);

    expect(writes()).toEqual([
      ['PATCH', '/api/v1/projects/p1/theme_options/reorder', { theme_group_id: 'g1', ordered_ids: ['o-dark', 'o-light'] }],
      ['PATCH', '/api/v1/projects/p1/theme_groups/g1', { theme_group: { default_theme_option_id: 'o-dark' } }],
    ]);
    expect(notifyToUI).toHaveBeenCalledWith('Reordered the modes of "Color-mode". "Dark" is now its default mode.');
  });

  it('reorders below the default without touching it', async () => {
    await reorderSimpleModes({ ...collection, modes: [...collection.modes, { id: 'o-hc', name: 'HC' }] }, ['o-light', 'o-hc', 'o-dark']);

    expect(writes().map(([method, path]) => `${method} ${path}`)).toEqual(['PATCH /api/v1/projects/p1/theme_options/reorder']);
  });

  it('keeps a default that isn\'t the first mode when the first mode stays first', async () => {
    const hc = { id: 'o-hc', name: 'HC' } as any;
    await reorderSimpleModes({ ...collection, defaultModeId: 'o-dark', modes: [light, dark, hc] }, ['o-light', 'o-hc', 'o-dark']);

    expect(writes().map(([method, path]) => `${method} ${path}`)).toEqual(['PATCH /api/v1/projects/p1/theme_options/reorder']);
  });

  it('copies the values of one mode into another', async () => {
    respond = () => ({ status: 200, body: { data: { written_count: 12 } } });

    await copySimpleModeValues(dark, light);

    expect(writes()).toEqual([['POST', '/api/v1/projects/p1/theme_options/o-dark/copy_values', { from_option_id: 'o-light' }]]);
    expect(notifyToUI).toHaveBeenCalledWith('Copied 12 values from "Light" to "Dark"');
  });

  it('words a Studio refusal in the plugin\'s terms and pulls the project again', async () => {
    respond = () => ({
      status: 422,
      body: {
        errors: [{
          code: 'project_not_in_simple_view',
          detail: 'Editing a token in every mode at once needs a project in Simple view. Edit each token with PATCH tokens/:id instead.',
        }],
      },
    });

    const ok = await addSimpleMode(collection, 'Sepia');

    expect(ok).toBe(false);
    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t add mode "Sepia": This project no longer uses Simple view in Tokens Studio. The project was reloaded: try again.',
      { error: true },
    );
    expect(notifyToUI).not.toHaveBeenCalledWith(expect.stringContaining('PATCH'), expect.anything());
    expect(fetchProjectDataRest).toHaveBeenCalled();
  });

  it('shows Studio\'s own detail for other refusals, such as a name it doesn\'t take', async () => {
    respond = () => ({ status: 422, body: { errors: [{ detail: 'Theme group name must contain only letters, numbers, and hyphens' }] } });

    await addSimpleCollection('Color mode');

    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t add collection "Color mode": Theme group name must contain only letters, numbers, and hyphens',
      { error: true },
    );
  });

  it('sends nothing for a project that isn\'t in Simple view', async () => {
    connect({ simple: false });

    expect(await addSimpleCollection('Density')).toBe(false);
    expect(await addSimpleMode(collection, 'HC')).toBe(false);
    expect(await reorderSimpleModes(collection, ['o-dark', 'o-light'])).toBe(false);
    expect(sent).toEqual([]);
    // A submit from a dialog opened while the project was still in Simple view gets an answer.
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringMatching(/^This project no longer uses Simple view in Tokens Studio/), { error: true });
  });
});

describe('Simple view theme management is optimistic', () => {
  const view = () => store.getState().tokenState.studioSimpleView;
  const sets = () => Object.keys(store.getState().tokenState.tokens);
  const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });
  const until = async (condition: () => boolean) => {
    for (let i = 0; i < 50 && !condition(); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await flush();
    }
  };

  // Each request waits until the test answers it.
  let replies: Array<(reply: Reply) => void> = [];
  const answer = (reply: Reply) => {
    const next = replies.shift();
    if (!next) throw new Error('No request is waiting for an answer');
    next(reply);
  };
  const ok = (body: unknown = { data: {} }) => answer({ status: 200, body });
  const refuse = (detail = 'Something went wrong') => answer({ status: 422, body: { errors: [{ detail }] } });

  beforeEach(() => {
    sent = [];
    replies = [];
    respond = () => new Promise<Reply>((resolve) => { replies.push(resolve); });
    mockFetch();
    jest.mocked(notifyToUI).mockReset();
    jest.mocked(fetchProjectDataRest).mockReset().mockResolvedValue(null);
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
    connect({ simple: true });
    store.dispatch.tokenState.setTokens({
      'Color-mode/Light': [],
      'Color-mode/Dark': [],
    });
    store.dispatch.tokenState.setTokenSetMetadata({
      'Color-mode/Light': { id: 's-light' },
      'Color-mode/Dark': { id: 's-dark' },
    });
  });

  afterEach(async () => {
    // Answer whatever is still waiting so no write leaks into the next test.
    while (replies.length) ok();
    await whenStudioWritesIdle();
  });

  it('shows a new collection with its Default mode and set before Studio answers, then takes Studio\'s ids', async () => {
    const write = addSimpleCollection('Density');

    const added = view()!.collections[1];
    expect(added).toMatchObject({ name: 'Density', modes: [{ name: 'Default', tokenSetName: 'Density/Default' }] });
    expect(added.defaultModeId).toBe(added.modes[0].id);
    expect(sets()).toContain('Density/Default');

    await until(() => replies.length === 1);
    ok({ data: { id: 'g-density' }, meta: { theme_option_id: 'o-density-default', token_set_id: 's-density-default' } });
    expect(await write).toBe(true);

    expect(view()!.collections[1]).toEqual({
      id: 'g-density',
      name: 'Density',
      defaultModeId: 'o-density-default',
      modes: [{
        id: 'o-density-default', name: 'Default', tokenSetId: 's-density-default', tokenSetName: 'Density/Default',
      }],
    });
    expect(store.getState().tokenState.tokenSetMetadata['Density/Default']).toEqual({ id: 's-density-default', isDynamic: false });
  });

  it('takes a refused collection back out and says so', async () => {
    const viewBefore = view();
    const tokensBefore = store.getState().tokenState.tokens;

    const write = addSimpleCollection('Density');
    expect(view()!.collections.map((c) => c.name)).toEqual(['Color-mode', 'Density']);
    await until(() => replies.length === 1);
    refuse('Your plan includes 1 theme group. Upgrade to add more.');

    expect(await write).toBe(false);
    expect(view()).toEqual(viewBefore);
    expect(store.getState().tokenState.tokens).toEqual(tokensBefore);
    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t add collection "Density": Your plan includes 1 theme group. Upgrade to add more.',
      { error: true },
    );
  });

  it('shows a new mode and its set before Studio answers, then takes Studio\'s ids', async () => {
    const write = addSimpleMode(collection, 'Sepia');

    expect(view()!.collections[0].modes.map((mode) => mode.name)).toEqual(['Light', 'Dark', 'Sepia']);
    expect(sets()).toEqual(['Color-mode/Light', 'Color-mode/Dark', 'Color-mode/Sepia']);

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    expect(await write).toBe(true);

    expect(view()!.collections[0].modes[2]).toEqual({
      id: 'o-sepia', name: 'Sepia', tokenSetId: 's-sepia', tokenSetName: 'Color-mode/Sepia',
    });
    expect(store.getState().tokenState.tokenSetMetadata['Color-mode/Sepia']).toEqual({ id: 's-sepia', isDynamic: false });
  });

  it('takes a refused mode back out and says so', async () => {
    const viewBefore = view();
    const tokensBefore = store.getState().tokenState.tokens;

    const write = addSimpleMode(collection, 'Sepia');
    expect(view()!.collections[0].modes.map((mode) => mode.name)).toEqual(['Light', 'Dark', 'Sepia']);
    await until(() => replies.length === 1);
    refuse('Name is taken');

    expect(await write).toBe(false);
    expect(view()).toEqual(viewBefore);
    expect(store.getState().tokenState.tokens).toEqual(tokensBefore);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t add mode "Sepia": Name is taken', { error: true });
  });

  it('saves the Figma document again once a refused mode\'s set is taken back out', async () => {
    const write = addSimpleMode(collection, 'Sepia');
    await until(() => replies.length === 1);
    const updateDocument = jest.spyOn(store.dispatch.tokenState, 'updateDocument');
    try {
      refuse('Name is taken');
      await write;
      expect(updateDocument).toHaveBeenCalledWith({ updateRemote: false, shouldUpdateNodes: false });
    } finally {
      updateDocument.mockRestore();
    }
  });

  it('takes a mode added while signed out back out, and says why', async () => {
    const viewBefore = view();
    useAuthStore.setState({ oauthTokens: null } as any);

    expect(await addSimpleMode(collection, 'Sepia')).toBe(false);

    expect(sent).toEqual([]);
    expect(view()).toEqual(viewBefore);
    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t add mode "Sepia": Sign in to Tokens Studio again to keep syncing this file.',
      { error: true },
    );
  });

  it('reorders modes before Studio answers, and puts the order and default back when it refuses', async () => {
    const viewBefore = view();

    const write = reorderSimpleModes(collection, ['o-dark', 'o-light']);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-dark', 'o-light']);
    expect(view()!.collections[0].defaultModeId).toBe('o-dark');

    await until(() => replies.length === 1);
    refuse('Reorder failed');

    expect(await write).toBe(false);
    expect(view()).toEqual(viewBefore);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t reorder the modes of "Color-mode": Reorder failed', { error: true });
  });

  it('puts the order back when the second step of a reorder, setting the new default, is refused', async () => {
    const viewBefore = view();

    const write = reorderSimpleModes(collection, ['o-dark', 'o-light']);
    expect(view()!.collections[0].defaultModeId).toBe('o-dark');
    await until(() => replies.length === 1);
    ok();
    await until(() => replies.length === 1);
    refuse('Default failed');

    expect(await write).toBe(false);
    expect(view()).toEqual(viewBefore);
  });

  it('pulls the project when only the first step of a reorder could be sent', async () => {
    // Without a change set in the credentials, each step looks it up. The branch is gone by the second step.
    store.dispatch.uiState.setApiData({ ...(store.getState().uiState.api as any), changeSetId: undefined });
    let lookups = 0;
    respond = ({ path }) => {
      if (!path.endsWith('/branches')) return { status: 200, body: { data: {} } };
      lookups += 1;
      return { status: 200, body: { data: lookups === 1 ? [{ id: 'b1', attributes: { name: 'main', is_main: true, active_change_set_id: 'cs1' } }] : [] } };
    };

    expect(await reorderSimpleModes(collection, ['o-dark', 'o-light'])).toBe(false);

    expect(writes().filter(([method]) => method !== 'GET').map(([method, path]) => `${method} ${path}`))
      .toEqual(['PATCH /api/v1/projects/p1/theme_options/reorder']);
    expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
  });

  it('switches the default mode before Studio answers, and back when it refuses', async () => {
    const viewBefore = view();

    const write = setSimpleDefaultMode(collection, dark);
    expect(view()!.collections[0].defaultModeId).toBe('o-dark');

    await until(() => replies.length === 1);
    refuse();

    expect(await write).toBe(false);
    expect(view()).toEqual(viewBefore);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t make "Dark" the default mode: Something went wrong', { error: true });
  });

  it('renames a collection and a mode before Studio answers, and back when it refuses', async () => {
    const viewBefore = view();

    const renameCollection = renameSimpleCollection(collection, 'Appearance');
    const renameMode = renameSimpleMode(dark, 'Night');
    expect(view()!.collections[0].name).toBe('Appearance');
    expect(view()!.collections[0].modes[1].name).toBe('Night');

    await until(() => replies.length === 1);
    refuse();
    await until(() => replies.length === 1);
    refuse();

    expect(await renameCollection).toBe(false);
    expect(await renameMode).toBe(false);
    expect(view()).toEqual(viewBefore);
  });

  it('renames a mode\'s set with the mode before Studio answers, and back when it refuses', async () => {
    const viewBefore = view();
    const metadata = () => store.getState().tokenState.tokenSetMetadata;

    const write = renameSimpleMode(dark, 'Night');
    expect(sets()).toEqual(['Color-mode/Light', 'Color-mode/Night']);
    expect(view()!.collections[0].modes[1]).toMatchObject({ name: 'Night', tokenSetName: 'Color-mode/Night' });
    expect(metadata()['Color-mode/Night']).toMatchObject({ id: 's-dark' });
    expect(findCollectionByFolder(view(), 'Color-mode')).not.toBeNull();

    await until(() => replies.length === 1);
    refuse('Name is taken');
    expect(await write).toBe(false);

    expect(sets()).toEqual(['Color-mode/Light', 'Color-mode/Dark']);
    expect(metadata()['Color-mode/Dark']).toMatchObject({ id: 's-dark' });
    expect(view()).toEqual(viewBefore);
  });

  it('renames a collection\'s sets with it, so a mode added meanwhile lands in the same folder', async () => {
    const viewBefore = view();

    const rename = renameSimpleCollection(collection, 'Appearance');
    expect(sets()).toEqual(['Appearance/Light', 'Appearance/Dark']);
    expect(findCollectionByFolder(view(), 'Appearance')).not.toBeNull();
    const addMode = addSimpleMode(view()!.collections[0], 'Sepia');
    expect(sets()).toEqual(['Appearance/Light', 'Appearance/Dark', 'Appearance/Sepia']);

    await until(() => replies.length === 1);
    refuse('Name is taken');
    await until(() => replies.length === 1);
    expect(sets()).toContain('Color-mode/Light');
    expect(sets()).toContain('Color-mode/Dark');
    expect(view()!.collections[0].name).toBe(viewBefore!.collections[0].name);
    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    expect(await rename).toBe(false);
    await addMode;
  });

  it('removes a mode and a collection before Studio answers, and puts them back where they were when it refuses', async () => {
    const viewBefore = view();

    const deleteMode = deleteSimpleMode(light);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-dark']);
    const deleteCollection = deleteSimpleCollection(collection);
    expect(view()!.collections).toEqual([]);

    await until(() => replies.length === 1);
    refuse();
    await until(() => replies.length === 1);
    refuse();

    expect(await deleteMode).toBe(false);
    expect(await deleteCollection).toBe(false);
    expect(view()).toEqual(viewBefore);
  });

  it('sends a reorder made before a new mode was confirmed with the mode\'s Studio id', async () => {
    addSimpleMode(collection, 'Sepia');
    const sepia = view()!.collections[0].modes[2];
    const reorder = reorderSimpleModes(view()!.collections[0], ['o-light', sepia.id, 'o-dark']);
    expect(view()!.collections[0].modes.map((mode) => mode.name)).toEqual(['Light', 'Sepia', 'Dark']);

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    await until(() => replies.length === 1);
    ok();
    expect(await reorder).toBe(true);

    expect(writes()[1]).toEqual(['PATCH', '/api/v1/projects/p1/theme_options/reorder', { theme_group_id: 'g1', ordered_ids: ['o-light', 'o-sepia', 'o-dark'] }]);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-light', 'o-sepia', 'o-dark']);
  });

  it('adds a mode to a collection that Studio hasn\'t confirmed yet under the collection\'s Studio id', async () => {
    addSimpleCollection('Density');
    const density = view()!.collections[1];
    const addMode = addSimpleMode(density, 'Compact');
    expect(view()!.collections[1].modes.map((mode) => mode.name)).toEqual(['Default', 'Compact']);

    await until(() => replies.length === 1);
    ok({ data: { id: 'g-density' }, meta: { theme_option_id: 'o-density-default', token_set_id: 's-density-default' } });
    await until(() => replies.length === 1);
    ok({ data: { id: 'o-compact' }, meta: { token_set_id: 's-compact' } });
    expect(await addMode).toBe(true);

    expect(writes()[1]).toEqual(['POST', '/api/v1/projects/p1/theme_options', { theme_option: { theme_group_id: 'g-density', name: 'Compact', create_set: true } }]);
    expect(view()!.collections[1].modes.map((mode) => mode.id)).toEqual(['o-density-default', 'o-compact']);
  });

  it('undoes a refused new mode and the reorder made on top of it, leaving the project as it was', async () => {
    const viewBefore = view();
    const tokensBefore = store.getState().tokenState.tokens;

    const addMode = addSimpleMode(collection, 'Sepia');
    const sepia = view()!.collections[0].modes[2];
    const reorder = reorderSimpleModes(view()!.collections[0], [sepia.id, 'o-light', 'o-dark']);

    await until(() => replies.length === 1);
    refuse('Name is taken');

    expect(await addMode).toBe(false);
    expect(await reorder).toBe(false);
    // The reorder needed the mode, so it never reached Studio.
    expect(writes()).toHaveLength(1);
    expect(view()).toEqual(viewBefore);
    expect(store.getState().tokenState.tokens).toEqual(tokensBefore);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t add mode "Sepia": Name is taken', { error: true });
  });

  it('keeps the later order when an earlier reorder is refused while the later one is on its way', async () => {
    const first = reorderSimpleModes(collection, ['o-dark', 'o-light']);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-dark', 'o-light']);
    const second = reorderSimpleModes(view()!.collections[0], ['o-light', 'o-dark']);

    await until(() => replies.length === 1);
    refuse('First failed');
    // Studio still has Light first, and the second reorder keeps it there.
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-light', 'o-dark']);
    // The second reorder moves Light back to the top, so it also makes Light the default again.
    await until(() => replies.length === 1);
    ok();
    await until(() => replies.length === 1);
    ok();

    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-light', 'o-dark']);
    expect(view()!.collections[0].defaultModeId).toBe('o-light');
  });

  it('restores the earlier order Studio confirmed when a later reorder is refused', async () => {
    const withSepia = { ...collection, modes: [...collection.modes, { id: 'o-sepia', name: 'Sepia' }] };
    store.dispatch.tokenState.setStudioSimpleView({ projectId: 'p1', active: true, collections: [withSepia] });

    const first = reorderSimpleModes(withSepia, ['o-light', 'o-sepia', 'o-dark']);
    const second = reorderSimpleModes(view()!.collections[0], ['o-light', 'o-dark', 'o-sepia']);

    await until(() => replies.length === 1);
    ok();
    await until(() => replies.length === 1);
    refuse('Second failed');

    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(view()!.collections[0].modes.map((mode) => mode.id)).toEqual(['o-light', 'o-sepia', 'o-dark']);
  });

  it('creates a token added to a new mode\'s set before Studio confirmed the mode in that set', async () => {
    const addMode = addSimpleMode(collection, 'Sepia');
    store.dispatch.tokenState.createToken({
      parent: 'Color-mode/Sepia', name: 'bg', value: '#fff', type: 'color', shouldUpdate: true,
    } as any);

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    await until(() => replies.length === 1);

    expect(writes()[1]).toEqual(['POST', '/api/v1/projects/p1/tokens', expect.objectContaining({
      token: expect.objectContaining({ name: 'bg', token_set_id: 's-sepia' }),
    })]);
    ok({ data: { id: 't-bg' } });
    expect(await addMode).toBe(true);
  });

  it('deletes a mode by its Studio id from a dialog opened before Studio confirmed it, once every write is through', async () => {
    const addMode = addSimpleMode(collection, 'Temp');
    // A confirm dialog opened now holds on to the mode as it is shown, with its placeholder id.
    const temp = view()!.collections[0].modes[2];

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-temp' }, meta: { token_set_id: 's-temp' } });
    await addMode;
    await whenStudioWritesIdle();

    const deleteMode = deleteSimpleMode(temp);
    await until(() => replies.length === 1);
    expect(writes()[1]).toEqual(['DELETE', '/api/v1/projects/p1/theme_options/o-temp', undefined]);
    ok();
    expect(await deleteMode).toBe(true);
  });

  it('says why a token added to a new mode\'s set wasn\'t sent when Studio didn\'t return the set\'s id, and pulls the project', async () => {
    const addMode = addSimpleMode(collection, 'Sepia');
    store.dispatch.tokenState.createToken({
      parent: 'Color-mode/Sepia', name: 'bg', value: '#fff', type: 'color', shouldUpdate: true,
    } as any);

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-sepia' }, meta: {} });
    expect(await addMode).toBe(true);
    await whenStudioWritesIdle();

    expect(writes()).toHaveLength(1);
    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t create token "bg": Tokens Studio saved an earlier change without returning its id. The project was reloaded: try again.',
      { error: true },
    );
    expect(fetchProjectDataRest).toHaveBeenCalled();
  });

  it('holds a pull asked for while a write is on its way until Studio has the write', async () => {
    const write = addSimpleMode(collection, 'Sepia');
    const pulled = reloadStudioProject();
    await until(() => replies.length === 1);
    expect(fetchProjectDataRest).not.toHaveBeenCalled();

    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    await Promise.all([write, pulled]);
    expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
  });

  it('pulls the project once after a run of writes, not after each', async () => {
    const first = addSimpleMode(collection, 'Sepia');
    const second = setSimpleDefaultMode(collection, dark);

    await until(() => replies.length === 1);
    ok({ data: { id: 'o-sepia' }, meta: { token_set_id: 's-sepia' } });
    await until(() => replies.length === 1);
    ok();
    await Promise.all([first, second]);

    expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
  });

  // A dialog or menu holds on to the mode or collection as it was shown when it opened, with its placeholder ids.
  describe('from a dialog opened before Studio answered the create', () => {
    const notices = () => jest.mocked(notifyToUI).mock.calls;
    const refused = 'it needed an earlier change that wasn\'t saved.';
    const unconfirmed = 'it needed an earlier change that Tokens Studio didn\'t confirm in time. The project was reloaded: try again.';
    const missing = 'Tokens Studio saved an earlier change without returning its id. The project was reloaded: try again.';

    beforeEach(() => {
      // The pull after the writes finds the project without what was created.
      jest.mocked(fetchProjectDataRest).mockImplementation(async () => ({
        tokens: { 'Color-mode/Light': [], 'Color-mode/Dark': [] },
        themes: [],
        tokenSetOrder: ['Color-mode/Light', 'Color-mode/Dark'],
        tokenSets: { 'Color-mode/Light': { id: 's-light' }, 'Color-mode/Dark': { id: 's-dark' } },
        themeGroups: {},
        changeSetId: 'cs1',
        simpleView: { projectId: 'p1', active: true, collections: [collection] },
      }) as any);
    });

    type Shown = { mode: StudioSimpleMode; collection: StudioSimpleCollection };
    type Outcome = () => void | Promise<void>;
    type Act = (shown: Shown) => Promise<boolean>;
    const newMode = (): Shown => {
      addSimpleMode(collection, 'Ghost');
      const shown = view()!.collections[0];
      return { mode: shown.modes[2], collection: shown };
    };
    const newCollection = (): Shown => {
      addSimpleCollection('Ghost');
      const shown = view()!.collections[1];
      return { mode: shown.modes[0], collection: shown };
    };
    /** From here on: nothing sent or said yet, and Studio knows no id it is sent. */
    const startOver = () => {
      respond = () => ({ status: 404, body: { errors: [{ detail: 'Theme option not found' }] } });
      sent = [];
      jest.mocked(notifyToUI).mockClear();
      jest.mocked(fetchProjectDataRest).mockClear();
    };
    /** Creates something, answers the create, and waits until the queue is idle. */
    const settle = async (create: () => Shown, outcome: Outcome) => {
      const shown = create();
      await until(() => replies.length === 1);
      await outcome();
      await whenStudioWritesIdle();
      startOver();
      return shown;
    };
    const timedOut = (create: () => Shown) => async () => {
      respond = async () => { throw new RestTimeoutError(); };
      const shown = create();
      await whenStudioWritesIdle();
      startOver();
      return shown;
    };

    const refusedActions: Array<[string, () => Shown, Act]> = [
      ['renaming the mode', newMode, ({ mode }) => renameSimpleMode(mode, 'Spirit')],
      ['making the mode the default', newMode, (shown) => setSimpleDefaultMode(shown.collection, shown.mode)],
      ['reordering the mode', newMode, (shown) => reorderSimpleModes(shown.collection, [shown.mode.id, 'o-light', 'o-dark'])],
      ['copying values into the mode', newMode, ({ mode }) => copySimpleModeValues(mode, light)],
      ['copying values from the mode', newMode, ({ mode }) => copySimpleModeValues(light, mode)],
      ['renaming the collection', newCollection, (shown) => renameSimpleCollection(shown.collection, 'Spirit')],
      ['adding a mode to the collection', newCollection, (shown) => addSimpleMode(shown.collection, 'Compact')],
      ['making a mode of the collection the default', newCollection, (shown) => setSimpleDefaultMode(shown.collection, shown.mode)],
    ];
    it.each(refusedActions)('sends nothing and says why when %s that Studio refused', async (_, create, act) => {
      const viewBefore = view();
      const tokensBefore = store.getState().tokenState.tokens;
      const shown = await settle(create, () => refuse('Name is taken'));

      expect(await act(shown)).toBe(false);

      expect(writes()).toEqual([]);
      expect(notices()).toEqual([[expect.stringMatching(new RegExp(`^Couldn't .*: ${refused}$`)), { error: true }]]);
      expect(view()).toEqual(viewBefore);
      expect(store.getState().tokenState.tokens).toEqual(tokensBefore);
    });

    const refusedDeletes: Array<[string, () => Shown, Act]> = [
      ['mode', newMode, ({ mode }) => deleteSimpleMode(mode)],
      ['collection', newCollection, (shown) => deleteSimpleCollection(shown.collection)],
      ['collection\'s Default mode', newCollection, ({ mode }) => deleteSimpleMode(mode)],
    ];
    it.each(refusedDeletes)('sends and says nothing when deleting a %s that Studio refused: it is already gone', async (_, create, act) => {
      const viewBefore = view();
      const shown = await settle(create, () => refuse('Name is taken'));

      await act(shown);

      expect(writes()).toEqual([]);
      expect(fetchProjectDataRest).not.toHaveBeenCalled();
      expect(notices()).toEqual([]);
      expect(view()).toEqual(viewBefore);
    });

    it('says only that the mode wasn\'t added when it is deleted before Studio refuses it', async () => {
      const viewBefore = view();
      const { mode } = newMode();
      const deleteMode = deleteSimpleMode(mode);
      await until(() => replies.length === 1);
      refuse('Name is taken');
      await deleteMode;

      expect(writes()).toHaveLength(1);
      expect(notices()).toEqual([['Couldn\'t add mode "Ghost": Name is taken', { error: true }]]);
      expect(view()).toEqual(viewBefore);
    });

    const unknownOutcomes: Array<[string, () => Promise<Shown>, Act, string]> = [
      ['deleting a mode Studio didn\'t confirm in time', timedOut(newMode), ({ mode }) => deleteSimpleMode(mode), unconfirmed],
      ['renaming a mode Studio didn\'t confirm in time', timedOut(newMode), ({ mode }) => renameSimpleMode(mode, 'Spirit'), unconfirmed],
      ['deleting a collection Studio didn\'t confirm in time', timedOut(newCollection), (shown) => deleteSimpleCollection(shown.collection), unconfirmed],
      ['deleting a mode Studio returned no id for', () => settle(newMode, () => ok({ data: {} })), ({ mode }) => deleteSimpleMode(mode), missing],
      ['deleting a collection Studio returned no id for', () => settle(newCollection, () => ok({ data: {} })), (shown) => deleteSimpleCollection(shown.collection), missing],
    ];
    it.each(unknownOutcomes)('sends nothing and asks to try again when %s', async (_, create, act, reason) => {
      const shown = await create();

      expect(await act(shown)).toBe(false);

      expect(writes()).toEqual([]);
      expect(notices()).toEqual([[expect.stringContaining(reason), { error: true }]]);
    });
  });
});
