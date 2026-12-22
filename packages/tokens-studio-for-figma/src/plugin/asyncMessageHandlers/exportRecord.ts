import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { LastExportProperty } from '@/figmaStorage/LastExportProperty';

export const getExportRecord: AsyncMessageChannelHandlers[AsyncMessageTypes.GET_EXPORT_RECORD] = async () => ({
  record: await LastExportProperty.read(),
});

export const setExportRecord: AsyncMessageChannelHandlers[AsyncMessageTypes.SET_EXPORT_RECORD] = async (msg) => {
  await LastExportProperty.write(msg.record);
};
