import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { getFigmaWriteReceipt, takeFigmaSnapshot, undoFigmaWrite } from '../figmaWriteSnapshot';
import { LastExportProperty } from '@/figmaStorage/LastExportProperty';
import { scanFile } from '../scanFile';
import {
  forgetMe, markTokenChangesSeen, readChangesSinceSeen, recordTokenChanges,
} from '../tokenChangeLog';

export const takeFigmaSnapshotHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT] = async () => ({
  snapshotId: await takeFigmaSnapshot(),
});

export const getFigmaWriteReceiptHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT] = async (msg) => ({
  receipt: await getFigmaWriteReceipt(msg.snapshotId),
});

export const undoFigmaWriteHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.UNDO_FIGMA_WRITE] = async (msg) => {
  const result = await undoFigmaWrite(msg.snapshotId);
  if (result) await LastExportProperty.write(msg.previousRecord);
  return { result };
};

export const getExportRecordHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.GET_EXPORT_RECORD] = async () => ({
  record: await LastExportProperty.read(),
});

export const setExportRecordHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.SET_EXPORT_RECORD] = async (msg) => {
  await LastExportProperty.write({ ...msg.record, exportedBy: figma.currentUser?.name ?? null });
};

export const recordTokenChangesHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.RECORD_TOKEN_CHANGES] = async (msg) => {
  await recordTokenChanges(msg.fingerprints, msg.isEdit);
};

export const getTokenChangesHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.GET_TOKEN_CHANGES] = async () => ({
  changes: await readChangesSinceSeen(),
});

export const markTokenChangesSeenHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN] = async () => {
  await markTokenChangesSeen();
};

export const forgetMyTokenChangesHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES] = async () => {
  await forgetMe();
};

export const scanFileHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.SCAN_FILE] = async () => ({
  scan: await scanFile(),
});
