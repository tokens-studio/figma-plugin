import { create } from 'zustand';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import type { TokenChangesSinceSeen } from '@/types/TokenChangeLog';

type FileActivityState = {
  activity: TokenChangesSinceSeen | null;
  load: () => Promise<void>;
  markSeen: () => Promise<void>;
  forgetMe: () => Promise<void>;
};

// Who changed tokens in this file, and what changed since the current user last looked.
export const useFileActivityStore = create<FileActivityState>((set, get) => ({
  activity: null,
  load: async () => {
    try {
      const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_TOKEN_CHANGES });
      set({ activity: result?.changes ?? null });
    } catch (e) {
      console.error('Could not read who changed tokens', e);
    }
  },
  markSeen: async () => {
    const { activity } = get();
    if (activity) set({ activity: { ...activity, entries: [] } });
    await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN });
  },
  forgetMe: async () => {
    await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES });
    await get().load();
  },
}));
