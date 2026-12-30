import React from 'react';
import { act, render, waitFor } from '../../../tests/config/setupTest';
import { store } from '../store';
import TokenSetTree from './TokenSetTree';

// Sets of one folder that aren't next to each other: Studio adds a new set at the end, so this order is common.
const splitFolder = () => ({ 'color/light': [], size: [], 'color/dark': [] });
const folderOrder = ['color/light', 'color/dark', 'size'];
const DEBOUNCE_MS = 500;
const wait = (ms: number) => act(() => new Promise((resolve) => { setTimeout(resolve, ms); }));

const renderTree = (onReorder: jest.Mock) => render(
  <TokenSetTree
    tokenSets={Object.keys(store.getState().tokenState.tokens)}
    onReorder={onReorder}
    onRename={jest.fn()}
    onDelete={jest.fn()}
    onDuplicate={jest.fn()}
    saveScrollPositionSet={jest.fn()}
  />,
);

describe('TokenSetTree putting sets in folder order', () => {
  beforeEach(() => {
    store.dispatch.tokenState.setCollapsedTokenSets([]);
    store.dispatch.tokenState.setTokens(splitFolder() as any);
  });

  afterEach(() => {
    store.dispatch.tokenState.setEditProhibited(false);
  });

  it('puts the sets of a folder next to each other', async () => {
    const onReorder = jest.fn();
    renderTree(onReorder);

    await waitFor(() => expect(onReorder).toHaveBeenCalledWith(folderOrder));
  });

  it('leaves a read-only project in its order', async () => {
    store.dispatch.tokenState.setEditProhibited(true);
    const onReorder = jest.fn();
    renderTree(onReorder);

    await wait(DEBOUNCE_MS * 2);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it('doesn\'t send the same order again when the old order comes back after a refusal', async () => {
    const onReorder = jest.fn();
    renderTree(onReorder);
    await waitFor(() => expect(onReorder).toHaveBeenCalledTimes(1));

    // The plugin shows the new order at once, then takes it back out when it is refused.
    act(() => { store.dispatch.tokenState.setTokens(Object.fromEntries(folderOrder.map((name) => [name, []])) as any); });
    await wait(50);
    act(() => { store.dispatch.tokenState.setTokens(splitFolder() as any); });
    await wait(DEBOUNCE_MS * 2);

    expect(onReorder).toHaveBeenCalledTimes(1);
  });
});
