import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { getFigmaWriteReceipt, takeFigmaSnapshot, undoFigmaWrite } from '../figmaWriteSnapshot';
import { LastExportProperty } from '@/figmaStorage/LastExportProperty';

export const takeFigmaSnapshotHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT] = async () => ({
  snapshotId: await takeFigmaSnapshot(),
});

export const getFigmaWriteReceiptHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT] = async (msg) => ({
  receipt: await getFigmaWriteReceipt(msg.snapshotId),
});

export const undoFigmaWriteHandler: AsyncMessageChannelHandlers[AsyncMessageTypes.UNDO_FIGMA_WRITE] = async (msg) => {
  const result = await undoFigmaWrite(msg.snapshotId);
  // Figma is back as it was, so the record of the export before goes back too.
  if (result) await LastExportProperty.write(msg.previousRecord);
  return { result };
};
