import { MessageChannel } from './MessageChannel';
import { AsyncMessageChannelPreview } from './AsyncMessageChannelPreview';

export type { AsyncMessageChannelHandlers } from './MessageChannel';

export const AsyncMessageChannel = process.env.PREVIEW_ENV ? AsyncMessageChannelPreview : {
  PluginInstance: new MessageChannel(true),
  ReactInstance: new MessageChannel(false),
};
