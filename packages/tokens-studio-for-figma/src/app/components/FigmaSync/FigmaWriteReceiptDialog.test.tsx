import React from 'react';
import userEvent from '@testing-library/user-event';
import { render, resetStore, screen } from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';
import type { FigmaWriteReceipt } from '@/types/FigmaWriteReceipt';
import { FigmaWriteReceiptDialog } from './FigmaWriteReceiptDialog';

jest.mock('@/app/hooks/useShowStudioUpsell');
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
const mockUpsell = useShowStudioUpsell as jest.Mock;

const receipt = (extra: Partial<FigmaWriteReceipt> = {}): FigmaWriteReceipt => ({
  snapshotId: 'snap-1',
  finishedAt: Date.now(),
  created: [{ kind: 'variable', name: 'color/fg', collection: 'semantic' }],
  updated: [{ kind: 'variable', name: 'color/bg', collection: 'semantic' }],
  removed: [],
  collectionsCreated: [],
  modesCreated: [],
  canUndo: true,
  ...extra,
});

function openReceipt(r: FigmaWriteReceipt) {
  useFigmaWriteStore.setState({
    lastWrite: { receipt: r, previousRecord: null, previousThemes: [] },
    receiptOpen: true,
  });
}

describe('FigmaWriteReceiptDialog', () => {
  beforeEach(() => {
    resetStore();
    mockUpsell.mockReturnValue(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('lists what the export did', () => {
    openReceipt(receipt());
    render(<FigmaWriteReceiptDialog />, { store });
    expect(screen.getByTestId('figma-write-receipt')).toBeInTheDocument();
    expect(screen.getByText('color/fg')).toBeInTheDocument();
    expect(screen.getByText('color/bg')).toBeInTheDocument();
    expect(screen.getByTestId('figma-write-undo')).toBeInTheDocument();
  });

  it('shows the Studio door to someone who does not pay', () => {
    openReceipt(receipt());
    render(<FigmaWriteReceiptDialog />, { store });
    expect(screen.getByTestId('studio-door-receipt-history')).toBeInTheDocument();
  });

  it('shows no door to a customer who already pays', () => {
    mockUpsell.mockReturnValue(false);
    openReceipt(receipt());
    render(<FigmaWriteReceiptDialog />, { store });
    expect(screen.getByTestId('figma-write-receipt')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-door-receipt-history')).toBeNull();
  });

  it('turns Undo off, and says why, when the export removed something', () => {
    openReceipt(receipt({
      removed: [{ kind: 'variable', name: 'color/old', collection: 'semantic' }], canUndo: false, undoBlockedReason: 'removed',
    }));
    render(<FigmaWriteReceiptDialog />, { store });
    expect(screen.queryByTestId('figma-write-undo')).toBeNull();
    expect(screen.getByTestId('figma-write-undo-blocked')).toHaveTextContent('receipt.undoBlocked.removed');
  });

  it('undoes the export', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue({
      type: AsyncMessageTypes.UNDO_FIGMA_WRITE, result: { restored: 1, removed: 1, failed: [] },
    } as any);
    openReceipt(receipt());
    render(<FigmaWriteReceiptDialog />, { store });

    await userEvent.click(screen.getByTestId('figma-write-undo'));

    expect(messageSpy).toHaveBeenCalledWith({ type: AsyncMessageTypes.UNDO_FIGMA_WRITE, snapshotId: 'snap-1', previousRecord: null });
    expect(await screen.findByText('receipt.undone')).toBeInTheDocument();
    expect(useFigmaWriteStore.getState().lastWrite).toBeNull();
  });

  it('says so when the export can no longer be undone', async () => {
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue({ type: AsyncMessageTypes.UNDO_FIGMA_WRITE, result: null } as any);
    openReceipt(receipt());
    render(<FigmaWriteReceiptDialog />, { store });

    await userEvent.click(screen.getByTestId('figma-write-undo'));
    expect(await screen.findByText('receipt.undoGone')).toBeInTheDocument();
  });
});
