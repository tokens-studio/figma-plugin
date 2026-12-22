import { renderHook } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';
import { store } from '@/app/store';
import { resetStore } from '../../../tests/config/setupTest';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { TokenTypes } from '@/constants/TokenTypes';
import { useRunExport } from './useRunExport';

jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));

const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>;
const exportSource = { source: 'sets' as const, sources: ['core'] };

describe('useRunExport', () => {
  beforeEach(() => {
    resetStore();
    useFigmaWriteStore.setState({
      record: null, recordLoaded: false, lastWrite: null, receiptOpen: false,
    });
    store.dispatch.tokenState.setTokenData({
      values: { core: [{ name: 'a', value: '#000000', type: TokenTypes.COLOR }] },
      themes: [],
    } as any);
  });
  afterEach(() => jest.restoreAllMocks());

  it('records what the export wrote, with no name or user id', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue({} as any);
    const write = jest.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useRunExport(), { wrapper });

    await result.current(exportSource, write);

    expect(write).toHaveBeenCalled();
    const record = useFigmaWriteStore.getState().record!;
    expect(Object.keys(record.tokens)).toEqual(['core/a']);
    expect(record).not.toHaveProperty('exportedBy');
    expect(messageSpy).toHaveBeenCalledWith({ type: AsyncMessageTypes.SET_EXPORT_RECORD, record });
    expect(useFigmaWriteStore.getState().receiptOpen).toBe(false);
  });

  it('does not fail a good export when the record cannot be saved', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockRejectedValue(new Error('file is read-only'));
    const { result } = renderHook(() => useRunExport(), { wrapper });

    await expect(result.current(exportSource, jest.fn().mockResolvedValue(undefined))).resolves.toBeUndefined();
    expect(useFigmaWriteStore.getState().record).not.toBeNull();
  });

  it('records nothing when the export itself fails', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue({} as any);
    const { result } = renderHook(() => useRunExport(), { wrapper });

    await expect(result.current(exportSource, jest.fn().mockRejectedValue(new Error('boom')))).rejects.toThrow('boom');
    expect(messageSpy).not.toHaveBeenCalledWith(expect.objectContaining({ type: AsyncMessageTypes.SET_EXPORT_RECORD }));
    expect(useFigmaWriteStore.getState().record).toBeNull();
  });

  it('opens the receipt after the export', async () => {
    const receipt = {
      snapshotId: 'snap-1', finishedAt: 1, created: [], updated: [], removed: [], collectionsCreated: [], modesCreated: [], canUndo: true,
    };
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation((async (msg: { type: AsyncMessageTypes }) => {
      if (msg.type === AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT) return { snapshotId: 'snap-1' };
      if (msg.type === AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT) return { receipt };
      return {};
    }) as any);
    const { result } = renderHook(() => useRunExport(), { wrapper });

    await result.current(exportSource, jest.fn().mockResolvedValue(undefined));

    expect(useFigmaWriteStore.getState()).toMatchObject({ receiptOpen: true, lastWrite: { receipt, previousRecord: null } });
  });

  it('does not fail a good export when the snapshot or the receipt cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation((async (msg: { type: AsyncMessageTypes }) => {
      if (msg.type === AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT) return { snapshotId: 'snap-1' };
      if (msg.type === AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT) throw new Error('file too large');
      return {};
    }) as any);
    const { result } = renderHook(() => useRunExport(), { wrapper });

    await expect(result.current(exportSource, jest.fn().mockResolvedValue(undefined))).resolves.toBeUndefined();
    expect(useFigmaWriteStore.getState().record).not.toBeNull();
    expect(useFigmaWriteStore.getState().receiptOpen).toBe(false);
  });
});
