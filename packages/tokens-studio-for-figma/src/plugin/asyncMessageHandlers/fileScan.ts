import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { cancelFileScan, startFileScan } from '../fileScan';

export const scanFileStart: AsyncMessageChannelHandlers[AsyncMessageTypes.SCAN_FILE_START] = async () => startFileScan();

export const scanFileCancel: AsyncMessageChannelHandlers[AsyncMessageTypes.SCAN_FILE_CANCEL] = async (msg) => {
  cancelFileScan(msg.scanId);
};
