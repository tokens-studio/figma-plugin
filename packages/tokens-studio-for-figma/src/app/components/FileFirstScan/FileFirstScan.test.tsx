import React from 'react';
import {
  act, render, resetStore, screen, waitFor,
} from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';
import { useFileScanStore } from '@/app/store/useFileScanStore';
import type { FileScan } from '@/types/FileScan';
import { FileFirstScan } from './FileFirstScan';

jest.mock('@/app/hooks/useShowStudioUpsell');
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
const mockUpsell = useShowStudioUpsell as jest.Mock;

const emptyScan: FileScan = {
  variables: 0, collections: 0, modes: 0, paintStyles: 0, textStyles: 0, effectStyles: 0, pageId: 'p', pageName: 'Page 1', colors: null,
};

function mockScan(scan: FileScan) {
  return jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation((async (msg: { type: AsyncMessageTypes }) => (
    msg.type === AsyncMessageTypes.SCAN_FILE_START ? { type: msg.type, scanId: 'scan-1', scan } : { type: msg.type }
  )) as any);
}

describe('FileFirstScan', () => {
  beforeEach(() => {
    resetStore();
    mockUpsell.mockReturnValue(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the variables and styles the file has', async () => {
    mockScan({
      ...emptyScan, variables: 12, collections: 2, modes: 4, paintStyles: 3,
    });
    render(<FileFirstScan />, { store });
    expect(await screen.findByTestId('file-first-scan')).toBeInTheDocument();
    expect(screen.getByText('fileFirst.variables')).toBeInTheDocument();
    expect(screen.getByText('fileFirst.styles')).toBeInTheDocument();
    expect(screen.queryByTestId('file-first-scan-colors')).toBeNull();
    expect(screen.getByTestId('studio-door-file-first')).toBeInTheDocument();
  });

  it('shows no door to a customer who already pays', async () => {
    mockUpsell.mockReturnValue(false);
    mockScan({ ...emptyScan, variables: 1 });
    render(<FileFirstScan />, { store });
    expect(await screen.findByTestId('file-first-scan')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-door-file-first')).toBeNull();
  });

  it('shows nothing in an empty file until the walk finds colours, then updates as they come in', async () => {
    mockScan(emptyScan);
    render(<FileFirstScan />, { store });
    await waitFor(() => expect(useFileScanStore.getState().scanId).toBe('scan-1'));
    expect(screen.queryByTestId('file-first-scan')).toBeNull();

    const colors = {
      unlinkedFills: 3, distinctUnlinkedColors: 2, topColors: [{ hex: '#ff0000', count: 2 }, { hex: '#0000ff', count: 1 }], scannedNodes: 3, truncated: false, done: false, durationMs: 8,
    };
    act(() => useFileScanStore.getState().setProgress('scan-1', colors));
    expect(screen.getByTestId('file-first-scan-colors')).toHaveTextContent('fileFirst.colorsLooking');

    act(() => useFileScanStore.getState().setProgress('older-scan', { ...colors, distinctUnlinkedColors: 9 }));
    act(() => useFileScanStore.getState().setProgress('scan-1', { ...colors, done: true }));
    expect(screen.getByTestId('file-first-scan-colors')).not.toHaveTextContent('fileFirst.colorsLooking');
  });

  it('cancels the scan when the start screen closes', async () => {
    const messageSpy = mockScan(emptyScan);
    const { unmount } = render(<FileFirstScan />, { store });
    await waitFor(() => expect(useFileScanStore.getState().scanId).toBe('scan-1'));
    unmount();
    expect(messageSpy).toHaveBeenCalledWith({ type: AsyncMessageTypes.SCAN_FILE_CANCEL, scanId: 'scan-1' });
    expect(useFileScanStore.getState().scan).toBeNull();
  });
});
