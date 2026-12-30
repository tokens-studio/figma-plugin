import { store } from '@/app/store';
import { useAuthStore } from '@/app/store/useAuthStore';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';
import { notifyToUI } from '@/plugin/notifiers';
import { fetchProjectDataRest } from '@/utils/tokensStudio/fetchProjectDataRest';
import { RestTimeoutError } from '@/utils/tokensStudio/RestTimeoutError';
import { hasPendingStudioWrites, whenStudioWritesIdle } from '../providers/tokens-studio/studioWrites';
import { REORDER_CONCURRENCY } from './effects/tokenState/utils/studioTokenWrites';
import { reloadStudioProject } from '../providers/tokens-studio/tokensStudioOAuth';

// Writes to Tokens Studio show in the plugin at once. Studio answers later; a refusal takes the change back out.

jest.mock('../updateSources', () => jest.fn());
jest.mock('@/utils/tokensStudio/fetchProjectDataRest', () => ({ fetchProjectDataRest: jest.fn(async () => null) }));
jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));
jest.spyOn(console, 'error').mockImplementation(() => {});

type Sent = { method: string; path: string; body: any };
type Reply = { status: number; body: unknown };
let sent: Sent[] = [];
let replies: Array<(reply: Reply) => void> = [];

const answer = (reply: Reply) => {
  const next = replies.shift();
  if (!next) throw new Error('No request is waiting for an answer');
  next(reply);
};
const ok = (body: unknown = { data: {} }) => answer({ status: 200, body });
const refuse = (detail = 'Something went wrong') => answer({ status: 422, body: { errors: [{ detail }] } });

const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const until = async (condition: () => boolean) => {
  for (let i = 0; i < 50 && !condition(); i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await flush();
  }
};
const waiting = (count: number) => until(() => replies.length === count);
const requests = () => sent.map(({ method, path }) => `${method} ${path}`);

const tokens = () => store.getState().tokenState.tokens;
const sets = () => Object.keys(tokens());
const color = (name: string, value = '#000') => ({
  parent: 'global', name, value, type: TokenTypes.COLOR, shouldUpdate: true,
} as any);

describe('Tokens Studio writes are optimistic', () => {
  beforeEach(() => {
    sent = [];
    replies = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      sent.push({ method: init?.method ?? 'GET', path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const { status, body } = await new Promise<Reply>((resolve) => { replies.push(resolve); });
      return { ok: status < 400, status, json: async () => body } as Response;
    }) as any;
    jest.mocked(notifyToUI).mockReset();
    useAuthStore.setState({
      oauthTokens: {
        accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
      },
    });
    store.dispatch.uiState.setApiData({
      provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p1', orgId: 'o1', branch: 'main', changeSetId: 'cs1', name: 'Northwind',
    } as any);
    store.dispatch.tokenState.setStudioSimpleView(null);
    store.dispatch.tokenState.setTokens({
      global: [{
        name: 'existing', value: '#fff', type: TokenTypes.COLOR, $extensions: { id: 't-existing' },
      }],
      brand: [],
    } as any);
    store.dispatch.tokenState.setTokenSetMetadata({ global: { id: 's-global' }, brand: { id: 's-brand' } });
    store.dispatch.tokenState.setRemoteData({
      tokens: tokens(), themes: [], metadata: { tokenSetOrder: ['global', 'brand'] },
    } as any);
    store.dispatch.tokenState.replaceThemes([]);
  });

  afterEach(async () => {
    for (let i = 0; i < 20 && replies.length; i += 1) {
      ok();
      // eslint-disable-next-line no-await-in-loop
      await flush();
    }
    await whenStudioWritesIdle();
  });

  describe('creating a token', () => {
    it('keeps the token and takes Studio\'s id for it', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      expect(tokens().global.map((token) => token.name)).toEqual(['existing', 'primary']);

      await waiting(1);
      expect(sent[0].body.token).toMatchObject({ name: 'primary', token_set_id: 's-global' });
      ok({ data: { id: 't-primary' } });
      await whenStudioWritesIdle();

      expect(tokens().global[1].$extensions?.id).toBe('t-primary');
    });

    it('takes the token back out when Studio refuses it, and says so', async () => {
      const before = tokens();
      store.dispatch.tokenState.createToken(color('primary'));

      await waiting(1);
      refuse('Name is taken');
      await whenStudioWritesIdle();

      expect(tokens()).toEqual(before);
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t create token "primary": Name is taken', { error: true });
    });

    it('sends an edit made before Studio confirmed the token as an edit of that token, not a second create', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      store.dispatch.tokenState.editToken(color('primary', '#f00'));

      await waiting(1);
      ok({ data: { id: 't-primary' } });
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens', 'PATCH /api/v1/projects/p1/tokens/t-primary']);
      expect(sent[1].body.token).toMatchObject({ value: '#f00' });
    });

    it('deletes a token deleted before Studio confirmed it', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      store.dispatch.tokenState.deleteToken({ parent: 'global', path: 'primary' });

      await waiting(1);
      ok({ data: { id: 't-primary' } });
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens', 'DELETE /api/v1/projects/p1/tokens/t-primary']);
    });
  });

  describe('a refused write', () => {
    const savedWithoutPush = { updateRemote: false, shouldUpdateNodes: false };

    it.each([
      ['a token', () => store.dispatch.tokenState.createToken(color('primary')), 1],
      ['a token set', () => store.dispatch.tokenState.addTokenSet('motion'), 1],
      ['a set order', () => store.dispatch.tokenState.setTokenSetOrder(['brand', 'global']), 2],
    ])('saves the Figma document again once %s is taken back out', async (_, change, requestCount) => {
      change();
      await waiting(requestCount);
      const updateDocument = jest.spyOn(store.dispatch.tokenState, 'updateDocument');
      try {
        while (replies.length) refuse();
        await whenStudioWritesIdle();
        expect(updateDocument).toHaveBeenCalledWith(savedWithoutPush);
      } finally {
        updateDocument.mockRestore();
      }
    });
  });

  describe('signed out', () => {
    it('takes a new token back out and says why, and says why an edit wasn\'t saved', async () => {
      const before = tokens();
      useAuthStore.setState({ oauthTokens: null } as any);

      store.dispatch.tokenState.createToken(color('primary'));
      store.dispatch.tokenState.editToken(color('existing', '#eee'));
      await whenStudioWritesIdle();

      expect(sent).toEqual([]);
      expect(tokens().global.map((token) => token.name)).toEqual(before.global.map((token) => token.name));
      expect(notifyToUI).toHaveBeenCalledWith(
        'Couldn\'t create token "primary": Sign in to Tokens Studio again to keep syncing this file.',
        { error: true },
      );
      expect(notifyToUI).toHaveBeenCalledWith(
        'Couldn\'t update token "existing": Sign in to Tokens Studio again to keep syncing this file.',
        { error: true },
      );
    });
  });

  describe('a refused edit or delete', () => {
    // What Studio still has after refusing: the pull after the refusal brings it back.
    const studioCopy = () => ({
      tokens: {
        global: [{
          name: 'existing', value: '#fff', type: TokenTypes.COLOR, $extensions: { id: 't-existing' },
        }],
        brand: [],
      },
      themes: [],
      tokenSetOrder: ['global', 'brand'],
      tokenSets: { global: { id: 's-global' }, brand: { id: 's-brand' } },
      themeGroups: {},
      changeSetId: 'cs1',
      simpleView: null,
    });
    const errorNotices = () => jest.mocked(notifyToUI).mock.calls.filter(([, options]) => (options as any)?.error).map(([message]) => message);

    beforeEach(() => {
      jest.mocked(fetchProjectDataRest).mockReset().mockImplementation(async () => studioCopy() as any);
    });

    afterEach(() => {
      jest.mocked(fetchProjectDataRest).mockReset().mockResolvedValue(null);
    });

    it('makes the project read-only when Studio says the user may not change it', async () => {
      jest.mocked(fetchProjectDataRest).mockImplementation(async () => ({ ...studioCopy(), canEdit: false }) as any);
      await reloadStudioProject();
      expect(store.getState().tokenState.editProhibited).toBe(true);

      jest.mocked(fetchProjectDataRest).mockImplementation(async () => ({ ...studioCopy(), canEdit: true }) as any);
      await reloadStudioProject();
      expect(store.getState().tokenState.editProhibited).toBe(false);
    });

    it('puts a refused edit back to what Studio has, and says which edit failed', async () => {
      store.dispatch.tokenState.editToken({ ...color('existing', '#eee'), $extensions: { id: 't-existing' } });
      expect(tokens().global[0].value).toBe('#eee');

      await waiting(1);
      refuse('Value is invalid');
      await whenStudioWritesIdle();

      expect(tokens().global[0].value).toBe('#fff');
      expect(errorNotices()).toEqual(['Couldn\'t update token "existing": Value is invalid']);
    });

    it('puts a token back when Studio refuses to delete it, and says so', async () => {
      store.dispatch.tokenState.deleteToken({ parent: 'global', path: 'existing', id: 't-existing' } as any);
      expect(tokens().global).toEqual([]);

      await waiting(1);
      answer({ status: 403, body: { errors: [{ detail: 'Not allowed' }] } });
      await whenStudioWritesIdle();

      expect(tokens().global.map((token) => token.name)).toEqual(['existing']);
      expect(errorNotices()).toEqual(['Couldn\'t delete token "existing": Not allowed']);
    });

    it.each([
      ['renamed', () => store.dispatch.tokenState.renameTokenSet({ oldName: 'brand', newName: 'marque' }), 'Couldn\'t update token set "brand": Not allowed'],
      ['deleted', () => store.dispatch.tokenState.deleteTokenSet('brand'), 'Couldn\'t delete token set "brand": Not allowed'],
    ])('puts back a set Studio refused to have %s, and says so', async (_, change, notice) => {
      change();
      expect(sets()).not.toContain('brand');

      await waiting(1);
      answer({ status: 403, body: { errors: [{ detail: 'Not allowed' }] } });
      await whenStudioWritesIdle();

      expect(sets()).toEqual(['global', 'brand']);
      expect(errorNotices()).toEqual([notice]);
    });
  });

  describe('a write whose sign-in Studio no longer accepts', () => {
    const { refreshTokens, logout } = useAuthStore.getState();
    const unauthorized = () => answer({ status: 401, body: { errors: [{ detail: 'Unauthorized' }] } });
    const tokenSent = (index: number) => (jest.mocked(global.fetch).mock.calls[index][1]?.headers as any)?.Authorization;

    beforeEach(() => {
      useAuthStore.setState({
        refreshTokens: jest.fn(async () => {
          useAuthStore.setState({
            oauthTokens: {
              accessToken: 'renewed', refreshToken: 'refresh-2', tokenType: 'Bearer', expiresAt: Date.now() + 60 * 60 * 1000,
            },
          });
        }),
        logout: jest.fn(async () => { useAuthStore.setState({ oauthTokens: null }); }),
      } as any);
    });

    afterEach(() => {
      useAuthStore.setState({ refreshTokens, logout } as any);
    });

    it('renews the sign-in and sends the write again, without a notice', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      await waiting(1);
      unauthorized();
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens', 'POST /api/v1/projects/p1/tokens']);
      expect(tokenSent(1)).toBe('Bearer renewed');
      ok({ data: { id: 't-primary' } });
      await whenStudioWritesIdle();

      expect(tokens().global.map((token) => token.$extensions?.id)).toEqual(['t-existing', 't-primary']);
      expect(notifyToUI).not.toHaveBeenCalledWith(expect.anything(), { error: true });
    });

    it('signs out and asks the user to sign in when Studio refuses the renewed sign-in too', async () => {
      const before = tokens();
      store.dispatch.tokenState.createToken(color('primary'));
      await waiting(1);
      unauthorized();
      await waiting(1);
      unauthorized();
      await whenStudioWritesIdle();

      expect(useAuthStore.getState().logout).toHaveBeenCalled();
      expect(tokens()).toEqual(before);
      expect(notifyToUI).toHaveBeenCalledWith(
        'Couldn\'t create token "primary": Sign in to Tokens Studio again to keep syncing this file.',
        { error: true },
      );
    });
  });

  describe('importing while signed out', () => {
    const signInNotices = () => jest.mocked(notifyToUI).mock.calls
      .filter(([message]) => String(message).includes('Sign in to Tokens Studio again'));
    const token = (parent: string) => ({
      name: 'size', value: '4', type: TokenTypes.NUMBER, parent,
    });

    beforeEach(() => {
      useAuthStore.setState({ oauthTokens: null } as any);
    });

    it('says once that the user must sign in, for a confirmed import into several new sets', async () => {
      await store.dispatch.tokenState.createMultipleTokens([token('a'), token('b'), token('c')] as any);

      expect(sent).toEqual([]);
      expect(signInNotices()).toHaveLength(1);
    });

    it('says once that the user must sign in, for a variables import into several new sets', async () => {
      await store.dispatch.tokenState.setTokensFromVariables({
        a: [token('A/Mode 1')], b: [token('B/Mode 1')], c: [token('C/Mode 1')],
      } as any);

      expect(sent).toEqual([]);
      expect(signInNotices()).toHaveLength(1);
    });
  });

  describe('an import\'s writes and a pull', () => {
    const importEdit = () => store.dispatch.tokenState.editMultipleTokens([{
      parent: 'global', name: 'existing', value: '#eee', type: TokenTypes.COLOR, $extensions: { id: 't-existing' },
    }] as any);

    afterEach(() => {
      jest.mocked(fetchProjectDataRest).mockReset().mockResolvedValue(null);
    });

    it('holds a pull asked for while an import\'s write is on its way until Studio has it', async () => {
      jest.mocked(fetchProjectDataRest).mockClear();
      importEdit();
      await waiting(1);

      const pulled = reloadStudioProject();
      await flush();
      expect(fetchProjectDataRest).not.toHaveBeenCalled();

      ok({ data: { id: 't-existing' } });
      await pulled;
      expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
    });

    it('pulls the project when Studio didn\'t answer an import\'s write in time', async () => {
      jest.mocked(fetchProjectDataRest).mockClear();
      jest.mocked(global.fetch).mockImplementationOnce(async () => { throw new RestTimeoutError(); });

      await importEdit();
      await whenStudioWritesIdle();

      expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
    });

    it('pulls again when an import\'s write lands while a pull is reading the project', async () => {
      let readProject!: (data: null) => void;
      jest.mocked(fetchProjectDataRest).mockReset()
        .mockImplementationOnce(() => new Promise((resolve) => { readProject = resolve; }))
        .mockResolvedValue(null);
      const pulled = reloadStudioProject();
      await until(() => !!readProject);

      importEdit();
      await waiting(1);
      ok({ data: { id: 't-existing' } });
      await flush();
      readProject(null);
      await pulled;
      await whenStudioWritesIdle();

      expect(fetchProjectDataRest).toHaveBeenCalledTimes(2);
    });
  });

  describe('switching project while a write is on its way', () => {
    it('records nothing Studio assigned in the project the plugin shows now', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      store.dispatch.tokenState.addTokenSet('motion');
      await waiting(1);

      store.dispatch.uiState.setApiData({
        provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p2', orgId: 'o1', branch: 'main', changeSetId: 'cs2', name: 'Other',
      } as any);
      store.dispatch.tokenState.setTokens({ global: [{ name: 'primary', value: '#123', type: TokenTypes.COLOR }], motion: [] } as any);
      store.dispatch.tokenState.setTokenSetMetadata({});

      ok({ data: { id: 't-primary' } });
      await waiting(1);
      ok({ data: { id: 's-motion' } });
      await whenStudioWritesIdle();

      expect(tokens().global[0].$extensions?.id).toBeUndefined();
      expect(store.getState().tokenState.tokenSetMetadata).toEqual({});
    });
  });

  describe('renaming something Studio hasn\'t confirmed yet', () => {
    const rename = (oldName: string, name: string) => store.dispatch.tokenState.editToken({ ...color(name), oldName });

    it('keeps the Studio id of a token renamed twice, and sends both renames as edits of it', async () => {
      store.dispatch.tokenState.createToken(color('primary'));
      rename('primary', 'secondary');
      rename('secondary', 'tertiary');

      await waiting(1);
      ok({ data: { id: 't-primary' } });
      await waiting(1);
      ok({ data: {} });
      await waiting(1);
      ok({ data: {} });
      await whenStudioWritesIdle();

      expect(requests()).toEqual([
        'POST /api/v1/projects/p1/tokens',
        'PATCH /api/v1/projects/p1/tokens/t-primary',
        'PATCH /api/v1/projects/p1/tokens/t-primary',
      ]);
      expect(tokens().global.find((token) => token.name === 'tertiary')?.$extensions?.id).toBe('t-primary');
    });

    it('takes a refused token out under its new name, and says so once', async () => {
      const before = tokens();
      store.dispatch.tokenState.createToken(color('primary'));
      rename('primary', 'secondary');

      await waiting(1);
      refuse('Name is taken');
      await whenStudioWritesIdle();

      expect(tokens()).toEqual(before);
      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens']);
      expect(jest.mocked(notifyToUI).mock.calls.filter(([, options]) => (options as any)?.error)).toEqual([
        ['Couldn\'t create token "primary": Name is taken', { error: true }],
      ]);
    });

    it('keeps the Studio id of a renamed set, and creates a token added to it in that set', async () => {
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.renameTokenSet({ oldName: 'motion', newName: 'animation' });
      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'animation' });

      await waiting(1);
      ok({ data: { id: 's-motion' } });
      await waiting(1);
      expect(requests()[1]).toBe('PATCH /api/v1/projects/p1/token_sets/s-motion');
      ok();
      await waiting(1);
      expect(sent[2].body.token).toMatchObject({ name: 'fast', token_set_id: 's-motion' });
      ok({ data: { id: 't-fast' } });
      await whenStudioWritesIdle();

      expect(store.getState().tokenState.tokenSetMetadata.animation).toMatchObject({ id: 's-motion' });
    });

    it('takes a refused set out under its new name', async () => {
      const before = tokens();
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.renameTokenSet({ oldName: 'motion', newName: 'animation' });

      await waiting(1);
      refuse();
      await whenStudioWritesIdle();

      expect(tokens()).toEqual(before);
      expect(requests()).toEqual(['POST /api/v1/projects/p1/token_sets']);
    });
  });

  describe('duplicating a token', () => {
    it('takes the copy back out when Studio refuses it', async () => {
      const before = tokens();
      store.dispatch.tokenState.duplicateToken({
        parent: 'global', newName: 'existing-copy', oldName: 'existing', value: '#fff', type: TokenTypes.COLOR, tokenSets: ['global'],
      } as any);
      expect(tokens().global.map((token) => token.name)).toEqual(['existing', 'existing-copy']);

      await waiting(1);
      refuse();
      await whenStudioWritesIdle();

      expect(tokens()).toEqual(before);
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t create token "existing-copy": Something went wrong', { error: true });
    });
  });

  describe('creating a token set', () => {
    it('takes the set back out when Studio refuses it, and says so', async () => {
      const before = tokens();
      store.dispatch.tokenState.addTokenSet('motion');
      expect(sets()).toEqual(['global', 'brand', 'motion']);

      await waiting(1);
      refuse('Your plan includes 3 token sets.');
      await whenStudioWritesIdle();

      expect(tokens()).toEqual(before);
      expect(store.getState().tokenState.tokenSetMetadata).not.toHaveProperty('motion');
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t create token set "motion": Your plan includes 3 token sets.', { error: true });
    });

    it('keeps the Studio id of each of two sets created one after the other', async () => {
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.addTokenSet('sound');

      await waiting(1);
      ok({ data: { id: 's-motion' } });
      await waiting(1);
      ok({ data: { id: 's-sound' } });
      await whenStudioWritesIdle();

      expect(store.getState().tokenState.tokenSetMetadata).toMatchObject({
        motion: { id: 's-motion' },
        sound: { id: 's-sound' },
      });
    });

    it('creates a token added to a new set before Studio confirmed the set in that set', async () => {
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'motion' });

      await waiting(1);
      ok({ data: { id: 's-motion' } });
      await waiting(1);

      expect(sent[1].body.token).toMatchObject({ name: 'fast', token_set_id: 's-motion' });
    });

    it('takes a token in a refused new set out with the set, without sending it', async () => {
      const before = tokens();
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'motion' });

      await waiting(1);
      refuse();
      await whenStudioWritesIdle();

      expect(requests()).toEqual(['POST /api/v1/projects/p1/token_sets']);
      expect(tokens()).toEqual(before);
    });
  });

  describe('in a project the user may only view', () => {
    afterEach(() => {
      store.dispatch.tokenState.setEditProhibited(false);
    });

    it('sends nothing to Studio and shows no error', async () => {
      store.dispatch.tokenState.setEditProhibited(true);
      store.dispatch.tokenState.setTokenSetOrder(['brand', 'global']);
      store.dispatch.tokenState.editToken({ ...color('existing', '#eee'), $extensions: { id: 't-existing' } });
      await whenStudioWritesIdle();

      expect(sent).toEqual([]);
      expect(notifyToUI).not.toHaveBeenCalledWith(expect.anything(), { error: true });
    });
  });

  describe('reordering token sets', () => {
    it('puts the sets back in their order when Studio refuses the new one, and says so', async () => {
      const before = sets();
      store.dispatch.tokenState.setTokenSetOrder(['brand', 'global']);
      expect(sets()).toEqual(['brand', 'global']);

      await waiting(2);
      ok();
      refuse('Reorder failed');
      await whenStudioWritesIdle();

      expect(sets()).toEqual(before);
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t reorder token sets: Reorder failed', { error: true });
    });

    it('reorders the other sets when Studio refused to create one of them', async () => {
      store.dispatch.tokenState.addTokenSet('motion');
      store.dispatch.tokenState.setTokenSetOrder(['brand', 'motion', 'global']);

      await waiting(1);
      refuse();
      await waiting(2);
      expect(requests()).toEqual([
        'POST /api/v1/projects/p1/token_sets',
        'PATCH /api/v1/projects/p1/token_sets/s-brand',
        'PATCH /api/v1/projects/p1/token_sets/s-global',
      ]);
      ok();
      ok();
      await whenStudioWritesIdle();

      expect(sets()).toEqual(['brand', 'global']);
      expect(notifyToUI).not.toHaveBeenCalledWith(expect.stringContaining('Couldn\'t reorder'), expect.anything());
    });

    describe('in a project with many sets', () => {
      const names = Array.from({ length: 20 }, (_, i) => `set-${i}`);

      beforeEach(() => {
        store.dispatch.tokenState.setTokens(Object.fromEntries(names.map((name) => [name, []])) as any);
        store.dispatch.tokenState.setTokenSetMetadata(Object.fromEntries(names.map((name) => [name, { id: `s-${name}` }])));
        store.dispatch.tokenState.setRemoteData({ tokens: tokens(), themes: [], metadata: { tokenSetOrder: names } } as any);
      });

      it('sends a few requests at a time', async () => {
        store.dispatch.tokenState.setTokenSetOrder([...names].reverse());

        await waiting(REORDER_CONCURRENCY);
        await flush();
        expect(sent).toHaveLength(REORDER_CONCURRENCY);
        for (let i = 0; i < names.length; i += 1) {
          // eslint-disable-next-line no-await-in-loop
          await waiting(1);
          ok();
        }
        await whenStudioWritesIdle();

        expect(sent).toHaveLength(names.length);
        expect(sets()).toEqual([...names].reverse());
      });

      it('stops sending when Studio refuses the user\'s writes, and puts the sets back', async () => {
        const forbidden = 'You do not have permission to modify this project. Required permission: projects:write';
        store.dispatch.tokenState.setTokenSetOrder([...names].reverse());

        await waiting(REORDER_CONCURRENCY);
        answer({ status: 403, body: { errors: [{ detail: forbidden }] } });
        await flush();
        // Studio still answers the requests that were already on their way.
        for (let i = 1; i < REORDER_CONCURRENCY; i += 1) ok();
        await whenStudioWritesIdle();

        // Only the requests already on their way: none after the refusal.
        expect(sent).toHaveLength(REORDER_CONCURRENCY);
        expect(sets()).toEqual(names);
        expect(notifyToUI).toHaveBeenCalledWith(`Couldn't reorder token sets: ${forbidden}`, { error: true });
      });
    });

    it('keeps the later order when an earlier reorder is refused while the later one is on its way', async () => {
      store.dispatch.tokenState.addTokenSet('motion');
      await waiting(1);
      ok({ data: { id: 's-motion' } });
      await whenStudioWritesIdle();
      sent = [];

      store.dispatch.tokenState.setTokenSetOrder(['motion', 'global', 'brand']);
      store.dispatch.tokenState.setTokenSetOrder(['brand', 'global', 'motion']);

      await waiting(3);
      refuse();
      ok();
      ok();
      await waiting(3);
      ok();
      ok();
      ok();
      await whenStudioWritesIdle();

      expect(sets()).toEqual(['brand', 'global', 'motion']);
    });
  });

  describe('creating a theme', () => {
    beforeEach(() => {
      store.dispatch.tokenState.setRemoteData({
        tokens: tokens(), themes: [], metadata: { tokenSetOrder: ['global', 'brand'], themeGroupsData: { Mode: { id: 'g-mode' } }, tokenSetsData: { global: { id: 's-global' } } },
      } as any);
    });

    it('shows the theme at once, and sends an edit made before Studio confirmed it under Studio\'s id', async () => {
      store.dispatch.tokenState.saveTheme({ name: 'Light', group: 'Mode', selectedTokenSets: { global: 'enabled' } } as any);
      expect(store.getState().tokenState.themes.map((theme) => theme.name)).toEqual(['Light']);
      const localId = store.getState().tokenState.themes[0].id;
      store.dispatch.tokenState.saveTheme({
        id: localId, name: 'Day', group: 'Mode', selectedTokenSets: { global: 'enabled' },
      } as any);

      await waiting(1);
      ok({ data: { id: 'o-light' } });
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/theme_options', 'PATCH /api/v1/projects/p1/theme_options/o-light']);
      expect(sent[1].body.theme_option).toMatchObject({ name: 'Day' });
    });

    it('sends an edit of a theme Studio already has under its own id', async () => {
      store.dispatch.tokenState.replaceThemes([{
        id: 'o-light', name: 'Light', group: 'Mode', selectedTokenSets: { global: 'enabled' },
      }] as any);
      store.dispatch.tokenState.saveTheme({
        id: 'o-light', name: 'Day', group: 'Mode', selectedTokenSets: { global: 'enabled' },
      } as any);

      await waiting(1);

      expect(requests()).toEqual(['PATCH /api/v1/projects/p1/theme_options/o-light']);
    });

    it('takes a new theme without a group back out without sending it, and says why', async () => {
      store.dispatch.tokenState.saveTheme({ name: 'Light', selectedTokenSets: { global: 'enabled' } } as any);
      await whenStudioWritesIdle();

      expect(requests()).toEqual([]);
      expect(store.getState().tokenState.themes).toEqual([]);
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t create theme "Light": themes synced with Tokens Studio need a group.', { error: true });
    });

    it('keeps a new theme Studio didn\'t answer in time, and pulls the project', async () => {
      jest.mocked(fetchProjectDataRest).mockClear();
      jest.mocked(global.fetch).mockImplementationOnce(async () => { throw new RestTimeoutError(); });
      store.dispatch.tokenState.saveTheme({ name: 'Light', group: 'Mode', selectedTokenSets: { global: 'enabled' } } as any);
      await whenStudioWritesIdle();

      expect(store.getState().tokenState.themes.map((theme) => theme.name)).toEqual(['Light']);
      expect(fetchProjectDataRest).toHaveBeenCalledTimes(1);
      expect(notifyToUI).toHaveBeenCalledWith(`Couldn't create theme "Light": ${new RestTimeoutError().message}`, { error: true });
    });

    it('takes a refused theme back out', async () => {
      store.dispatch.tokenState.saveTheme({ name: 'Light', group: 'Mode', selectedTokenSets: { global: 'enabled' } } as any);

      await waiting(1);
      refuse('Your plan includes 2 themes.');
      await whenStudioWritesIdle();

      expect(store.getState().tokenState.themes).toEqual([]);
      expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t create theme "Light": Your plan includes 2 themes.', { error: true });
    });

    it.each([
      ['refused', async () => { await waiting(1); refuse(); }, 'it needed an earlier change that wasn\'t saved.'],
      ['didn\'t confirm in time', async () => {}, 'it needed an earlier change that Tokens Studio didn\'t confirm in time. The project was reloaded: try again.'],
    ])('sends nothing for an edit from a form opened before the create Studio %s', async (outcome, answerCreate, reason) => {
      if (outcome !== 'refused') jest.mocked(global.fetch).mockImplementationOnce(async () => { throw new RestTimeoutError(); });
      store.dispatch.tokenState.saveTheme({ name: 'Light', group: 'Mode', selectedTokenSets: { global: 'enabled' } } as any);
      const localId = store.getState().tokenState.themes[0].id;
      await answerCreate();
      await whenStudioWritesIdle();
      sent = [];

      store.dispatch.tokenState.saveTheme({
        id: localId, name: 'Day', group: 'Mode', selectedTokenSets: { global: 'enabled' },
      } as any);
      await until(() => replies.length > 0 || !hasPendingStudioWrites());

      expect(requests()).toEqual([]);
      expect(notifyToUI).toHaveBeenLastCalledWith(`Couldn't update theme "Day": ${reason}`, { error: true });
    });
  });

  describe('a name Studio refused before', () => {
    const refuseCreate = async (create: () => void) => {
      create();
      await waiting(1);
      refuse('Name is taken');
      await whenStudioWritesIdle();
      sent = [];
    };
    const pulled = (global: any[], phantom?: any[]) => {
      store.dispatch.tokenState.setTokens({ global, brand: [], ...(phantom ? { phantom } : {}) } as any);
    };

    it('sends an edit of a token with that name that a pull brought in', async () => {
      await refuseCreate(() => store.dispatch.tokenState.createToken(color('ghost')));
      pulled([{
        name: 'ghost', value: '#000', type: TokenTypes.COLOR, $extensions: { id: 't-ghost' },
      }]);

      store.dispatch.tokenState.editToken({ ...color('ghost', '#f00'), $extensions: { id: 't-ghost' } });
      await waiting(1);

      expect(requests()).toEqual(['PATCH /api/v1/projects/p1/tokens/t-ghost']);
    });

    it('sends an edit of a token with that name that the plugin has no id for', async () => {
      await refuseCreate(() => store.dispatch.tokenState.createToken(color('ghost')));
      pulled([{ name: 'ghost', value: '#000', type: TokenTypes.COLOR }]);

      store.dispatch.tokenState.editToken(color('ghost', '#f00'));
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens']);
      expect(sent[0].body.token).toMatchObject({ name: 'ghost', value: '#f00', token_set_id: 's-global' });
    });

    it('sends an edit of a token created again under that name', async () => {
      await refuseCreate(() => store.dispatch.tokenState.createToken(color('ghost')));

      store.dispatch.tokenState.createToken(color('ghost'));
      store.dispatch.tokenState.editToken(color('ghost', '#f00'));
      await waiting(1);
      ok({ data: { id: 't-ghost' } });
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens', 'PATCH /api/v1/projects/p1/tokens/t-ghost']);
    });

    it('sends a token added to a set with that name that a pull brought in', async () => {
      await refuseCreate(() => store.dispatch.tokenState.addTokenSet('phantom'));
      pulled([], []);
      store.dispatch.tokenState.setTokenSetMetadata({ global: { id: 's-global' }, brand: { id: 's-brand' }, phantom: { id: 's-phantom' } });

      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'phantom' });
      await waiting(1);

      expect(sent[0].body.token).toMatchObject({ name: 'fast', token_set_id: 's-phantom' });
    });

    it('sends a token added to a set with that name that the plugin has no id for', async () => {
      await refuseCreate(() => store.dispatch.tokenState.addTokenSet('phantom'));
      pulled([], []);

      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'phantom' });
      await waiting(1);

      expect(requests()).toEqual(['POST /api/v1/projects/p1/tokens']);
    });

    it('sends a token added to a set created again under that name, and renames that set', async () => {
      await refuseCreate(() => store.dispatch.tokenState.addTokenSet('phantom'));

      store.dispatch.tokenState.addTokenSet('phantom');
      store.dispatch.tokenState.createToken({ ...color('fast'), parent: 'phantom' });
      store.dispatch.tokenState.renameTokenSet({ oldName: 'phantom', newName: 'spectre' });
      await waiting(1);
      ok({ data: { id: 's-phantom' } });
      await waiting(1);
      ok({ data: { id: 't-fast' } });
      await waiting(1);

      expect(requests()).toEqual([
        'POST /api/v1/projects/p1/token_sets',
        'POST /api/v1/projects/p1/tokens',
        'PATCH /api/v1/projects/p1/token_sets/s-phantom',
      ]);
      expect(sent[1].body.token).toMatchObject({ name: 'fast', token_set_id: 's-phantom' });
    });
  });
});
