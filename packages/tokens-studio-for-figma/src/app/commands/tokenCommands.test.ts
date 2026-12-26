import { strict as assert } from 'assert';
import { createMockStore } from '../../../tests/config/setupTest';
import { TokenTypes } from '@/constants/TokenTypes';
import { UndoableEnhancerState as history } from '../enhancers/undoableEnhancer/UndoableEnhancerState';
import {
  applyTokenChanges, executeTokenCommand, invertChanges, tokenChanges,
} from '@/core/commands/tokenCommands';

jest.mock('../store/updateSources', () => jest.fn());

const red = {
  name: 'red',
  type: TokenTypes.COLOR as const,
  value: '#f00',
  description: 'Red',
  inheritTypeLevel: 1,
  $extensions: { 'studio.tokens': { id: 'existing-id' } },
  $deprecated: { severity: 'warning' as const, message: 'Old red' },
};
const alias = { name: 'primary', type: TokenTypes.COLOR as const, value: '{red}' };
const initial = { base: [red, alias], shared: [alias] };

describe('token commands', () => {
  beforeEach(() => history.clear());
  afterEach(() => history.clear());

  it('moves group descriptions with a rename, undo and redo', () => {
    const fields = { $description: 'Colours' };
    const groups = { base: [{ path: 'palette', fields }] };
    const tokens = { base: [{ ...red, name: 'palette.red' }] };
    const store = createMockStore({ tokenState: { tokens, groups } });
    store.dispatch.tokenState.renameTokenGroup({
      parent: 'base', oldName: 'palette', newName: 'brand', type: TokenTypes.COLOR,
    });
    const updated = { base: [{ path: 'brand', fields }] };
    assert.deepEqual(store.getState().tokenState.groups, updated);
    history.undo();
    assert.deepEqual(store.getState().tokenState.groups, groups);
    history.redo();
    assert.deepEqual(store.getState().tokenState.groups, updated);
  });

  it('replays a rename and all alias rewrites with the original metadata', () => {
    const store = createMockStore({ tokenState: { tokens: initial } });
    store.dispatch.tokenState.editToken({
      parent: 'base', oldName: 'red', name: 'brand', type: TokenTypes.COLOR, value: '#f00',
    });
    const renamed = store.getState().tokenState.tokens;
    assert.equal(renamed.shared[0].value, '{brand}');
    assert.equal(renamed.base[0].description, undefined);
    assert.equal(history.actionsHistory.length, 1);
    history.undo();
    assert.deepEqual(store.getState().tokenState.tokens, initial);
    history.redo();
    assert.deepEqual(store.getState().tokenState.tokens, renamed);
  });

  it('undoes a duplicate across sets without removing an existing token with the same name', () => {
    const tokens = { ...initial, untouched: [{ ...red, name: 'copy' }] };
    const store = createMockStore({ tokenState: { tokens } });
    store.dispatch.tokenState.duplicateToken({
      parent: 'base', oldName: 'red', newName: 'copy', type: TokenTypes.COLOR, value: '#ff0000', tokenSets: Object.keys(tokens),
    });
    const duplicated = store.getState().tokenState.tokens;
    assert.deepEqual(duplicated.base.map((item) => item.name), ['red', 'copy', 'primary']);
    assert.equal(duplicated.shared[1].name, 'copy');
    assert.equal(duplicated.untouched, tokens.untouched);
    history.undo();
    assert.deepEqual(store.getState().tokenState.tokens, tokens);
    history.redo();
    assert.deepEqual(store.getState().tokenState.tokens, duplicated);
  });

  it('skips no-ops and discards redo when the user makes a different change', () => {
    const store = createMockStore({ tokenState: { tokens: initial } });
    store.dispatch.tokenState.createToken({
      parent: 'base', name: 'red', type: TokenTypes.COLOR, value: '#fff',
    });
    assert.equal(history.actionsHistory.length, 0);
    store.dispatch.tokenState.deleteToken({ parent: 'base', path: 'red' });
    history.undo();
    assert.deepEqual(store.getState().tokenState.tokens, initial);
    store.dispatch.tokenState.createToken({
      parent: 'base', name: 'blue', type: TokenTypes.COLOR, value: '#00f',
    });
    history.redo();
    assert.deepEqual(store.getState().tokenState.tokens.base.map((item) => item.name), ['red', 'primary', 'blue']);
  });

  it('restores repeated names in their original positions and refuses a stale change', () => {
    const tokens = { base: [red, alias, red] };
    const deleted = executeTokenCommand(tokens, { kind: 'delete', parent: 'base', path: 'red' });
    const changes = tokenChanges(tokens, deleted);
    assert.deepEqual(applyTokenChanges(deleted, invertChanges(changes)), tokens);
    const stale = { base: [red, alias, alias] };
    assert.equal(applyTokenChanges(stale, changes), stale);
  });

  it('keeps an assigned Studio ID through a later edit and undo', () => {
    const store = createMockStore({ tokenState: { tokens: initial } });
    store.dispatch.tokenState.createToken({
      parent: 'base', name: 'blue', type: TokenTypes.COLOR, value: '#00f',
    });
    store.dispatch.tokenState.editToken({
      parent: 'base', name: 'blue', type: TokenTypes.COLOR, value: '#00e',
    });
    store.dispatch.tokenState.setStudioTokenId({ parent: 'base', name: 'blue', id: 'confirmed' });
    history.undo();
    const restored = store.getState().tokenState.tokens.base[2];
    assert.equal(restored.value, '#00f');
    assert.equal(restored.$extensions?.id, 'confirmed');
    history.undo();
    assert.deepEqual(store.getState().tokenState.tokens, initial);
  });

  it('preserves inherited group metadata and unrelated values when renaming sets', () => {
    const sets = { ...initial, other: [red] };
    const renamed = executeTokenCommand(sets, {
      kind: 'rename', type: TokenTypes.COLOR, oldName: 'red', newName: 'brand', tokenSets: ['base', 'other'],
    });
    assert.equal(renamed.base[0].inheritTypeLevel, 1);
    assert.equal(renamed.other[0].name, 'brand');
    const remote = [{ ...alias, value: '#fff' }];
    const restored = applyTokenChanges({ ...renamed, shared: remote }, invertChanges(tokenChanges(sets, renamed)));
    assert.deepEqual(restored, { ...sets, shared: remote });
  });
});
