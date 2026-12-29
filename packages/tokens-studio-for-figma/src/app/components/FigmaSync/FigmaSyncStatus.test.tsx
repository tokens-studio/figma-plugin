import React from 'react';
import userEvent from '@testing-library/user-event';
import {
  render, resetStore, screen, waitFor,
} from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { buildExportRecord } from '@/utils/exportRecord';
import { TokenTypes } from '@/constants/TokenTypes';
import { Tabs } from '@/constants/Tabs';
import type { ExportRecord } from '@/types/ExportRecord';
import { FigmaSyncStatus } from './FigmaSyncStatus';

const tokens = { core: [{ name: 'color.primary', value: '#000000', type: TokenTypes.COLOR }] } as any;
const exportSource = { source: 'sets' as const, sources: ['core'] };

function mockRecord(record: ExportRecord | null) {
  return jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockImplementation((async (msg: { type: AsyncMessageTypes }) => (
    msg.type === AsyncMessageTypes.GET_EXPORT_RECORD ? { type: msg.type, record } : { type: msg.type }
  )) as any);
}

describe('FigmaSyncStatus', () => {
  beforeEach(() => {
    resetStore();
    useFigmaWriteStore.setState({
      record: null, recordLoaded: false, status: null, exportDialogOpen: false, exportFromStatus: false,
    });
    store.dispatch.tokenState.setTokenData({ values: tokens, themes: [] } as any);
    store.dispatch.uiState.setActiveTab(Tabs.INSPECTOR);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows nothing before the first export', async () => {
    mockRecord(null);
    render(<FigmaSyncStatus />, { store });
    await waitFor(() => expect(useFigmaWriteStore.getState().status).toEqual({ state: 'never' }));
    expect(screen.queryByTestId('figma-sync-status')).toBeNull();
  });

  it('says in sync right after an export', async () => {
    const state = store.getState();
    mockRecord(buildExportRecord(state.tokenState.tokens, [], state.settings, exportSource));
    render(<FigmaSyncStatus />, { store });
    expect(await screen.findByText('figmaStatus.inSync')).toBeInTheDocument();
  });

  it('counts the changes since the last export, and opens the export on the Tokens tab', async () => {
    const state = store.getState();
    const record = buildExportRecord(state.tokenState.tokens, [], state.settings, exportSource);
    record.tokens['core/color.primary'] = ['other-hash', '#ffffff'];
    mockRecord(record);
    render(<FigmaSyncStatus />, { store });

    await userEvent.click(await screen.findByText('figmaStatus.changes'));
    expect(store.getState().uiState.activeTab).toBe(Tabs.TOKENS);
    expect(useFigmaWriteStore.getState()).toMatchObject({ exportDialogOpen: true, exportFromStatus: true });
  });

  it('shows nothing when the last export cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockRejectedValue(new Error('nope'));
    render(<FigmaSyncStatus />, { store });
    await waitFor(() => expect(useFigmaWriteStore.getState().status).toEqual({ state: 'never' }));
    expect(screen.queryByTestId('figma-sync-status')).toBeNull();
  });
});
