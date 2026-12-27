import { cancelExports } from '../CanceledError';
import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { MessageFromPluginTypes } from '@/types/messages';
import { postToUI } from '../notifiers';
import { defaultWorker, variableWorker } from '../Worker';

export const cancelOperation: AsyncMessageChannelHandlers[AsyncMessageTypes.CANCEL_OPERATION] = async () => {
  cancelExports();
  defaultWorker.cancel();
  variableWorker.cancel();
  postToUI({
    type: MessageFromPluginTypes.CLEAR_JOBS,
  });
};
