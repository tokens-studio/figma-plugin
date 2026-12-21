import React from 'react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import {
  act, createMockStore, render, screen, waitFor,
} from '../../../../../tests/config/setupTest';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { TokenTypes } from '@/constants/TokenTypes';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { useFileActivityStore } from '@/app/store/useFileActivityStore';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { FileActivity, summariseActivity } from '../FileActivity';
import { FigmaWriteReceiptDialog } from '../FigmaWriteReceiptDialog';
import { FileFirstScan } from '../FileFirstScan';

const replies: Partial<Record<AsyncMessageTypes, unknown>> = {};
let message: jest.SpyInstance;

const renderWithStore = (ui: React.ReactElement) => {
  const store = createMockStore({
    tokenState: { tokens: { core: [{ name: 'color.brand', value: '#ff0066', type: TokenTypes.COLOR }] } },
  } as any);
  render(<Provider store={store}>{ui}</Provider>);
  return store;
};

beforeEach(() => {
  Object.keys(replies).forEach((key) => delete replies[key as AsyncMessageTypes]);
  message = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation((async (msg: any) => replies[msg.type as AsyncMessageTypes] ?? {}) as any);
  act(() => {
    useFileActivityStore.setState({ activity: null });
    useStudioPromoStore.setState({ audienceOverride: null, journey: null });
  });
});
afterEach(() => message.mockRestore());

const entry = (name: string, total: number, at = Date.now()) => ({
  by: { id: name, name },
  at,
  total,
  changes: [{
    key: 'core/color.brand', kind: 'changed' as const, before: '#ff0000', after: '#ff0066',
  }],
});

describe('FileActivity', () => {
  it('says who changed what', () => {
    expect(summariseActivity([entry('Ana', 1)])).toBe('Ana changed 1 token, just now');
    expect(summariseActivity([entry('Ben', 2, Date.now() - 3600000), entry('Ana', 3)])).toBe('Ana and 1 other changed 5 tokens, just now');
  });

  it('shows the changes, marks them seen, and lets a person remove themselves', async () => {
    replies[AsyncMessageTypes.GET_TOKEN_CHANGES] = {
      changes: {
        me: { id: 'me', name: 'Me' },
        entries: [entry('Ana', 1)],
        editors: [{
          id: 'Ana', name: 'Ana', total: 1, lastAt: Date.now(),
        }],
      },
    };
    renderWithStore(<FileActivity />);
    await userEvent.click(await screen.findByText('See changes'));
    expect(screen.getByTestId('activity-changes')).toHaveTextContent('color.brand');
    // A price next to a colleague's name would turn their activity into a sales pitch.
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('activity-forget'));
    expect(message).toHaveBeenCalledWith({ type: AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES });
    await userEvent.click(screen.getByTestId('activity-done'));
    expect(message).toHaveBeenCalledWith({ type: AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN });
  });
});

describe('FigmaWriteReceiptDialog', () => {
  it('shows the change in code, and what undo left alone', async () => {
    replies[AsyncMessageTypes.UNDO_FIGMA_WRITE] = {
      result: {
        restored: 1, recreated: 0, removed: 0, failed: [], kept: ['color/hand'],
      },
    };
    act(() => {
      useFigmaWriteStore.getState().setLastWrite({
        previousRecord: null,
        previousThemes: [],
        changedTokens: ['core/color.brand'],
        receipt: {
          snapshotId: 's', finishedAt: 0, created: [], updated: [{ kind: 'variable', name: 'color/brand', collection: 'core' }], removed: [], collectionsCreated: [], modesCreated: [], canUndo: true,
        },
      });
      useFigmaWriteStore.getState().setReceiptOpen(true);
    });
    renderWithStore(<FigmaWriteReceiptDialog />);
    expect(screen.getByTestId('receipt-code')).toHaveTextContent('--color-brand: #ff0066;');
    await userEvent.click(screen.getByTestId('figma-write-undo'));
    expect(await screen.findByTestId('figma-write-undone')).toHaveTextContent('color/hand');
    act(() => useFigmaWriteStore.getState().setReceiptOpen(false));
  });
});

describe('FileFirstScan', () => {
  it('turns loose colours into named tokens', async () => {
    replies[AsyncMessageTypes.SCAN_FILE] = {
      scan: {
        variables: 0, collections: 0, modes: 0, paintStyles: 0, textStyles: 0, effectStyles: 0, unlinkedFills: 11, distinctUnlinkedColors: 2, topColors: [{ hex: '#2f6fed', count: 9 }, { hex: '#3070ee', count: 2 }], scannedNodes: 20, truncated: false, pageName: 'Page', durationMs: 1,
      },
    };
    const onScanned = jest.fn();
    const store = renderWithStore(<FileFirstScan onStartEmpty={jest.fn()} onScanned={onScanned} />);
    await userEvent.click(await screen.findByTestId('button-turn-into-tokens'));
    expect(onScanned).toHaveBeenCalledWith(true);
    await waitFor(() => {
      const [token] = store.getState().tokenState.tokens['found-in-file'];
      expect(token).toMatchObject({ value: '#2f6fed', type: TokenTypes.COLOR });
      expect(token.name).toMatch(/^color\.blue\.\d+$/);
      expect(store.getState().tokenState.activeTokenSet).toBe('found-in-file');
    });
  });
});
