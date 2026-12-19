import { AsyncMessageChannel } from './AsyncMessageChannel';
import { AsyncMessageChannelPreview } from './AsyncMessageChannelPreview';
import { INTERNAL_THEMES_NO_GROUP } from './constants/InternalTokenGroup';
import {
  AsyncMessageTypes, GetThemeInfoMessageResult,
} from './types/AsyncMessages';

describe('Testing the mock functionality of the AsyncMessageChannel', () => {
  it('should be able to communicate between UI and plugin', async () => {
    const runAfter: ((() => void) | null)[] = [];

    const getThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => ({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.push(AsyncMessageChannel.PluginInstance.connect());
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_THEME_INFO, getThemeInfoHandler);

    runAfter.push(AsyncMessageChannel.ReactInstance.connect());
    const result = await AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.GET_THEME_INFO,
    });
    expect(result).toEqual({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.forEach((fn) => fn?.());
  });

  it('should be able to communicate between plugin and UI', async () => {
    const runAfter: ((() => void) | null)[] = [];

    const getThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => ({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.push(AsyncMessageChannel.ReactInstance.connect());
    AsyncMessageChannel.ReactInstance.handle(AsyncMessageTypes.GET_THEME_INFO, getThemeInfoHandler);

    runAfter.push(AsyncMessageChannel.PluginInstance.connect());
    const result = await AsyncMessageChannel.PluginInstance.message({
      type: AsyncMessageTypes.GET_THEME_INFO,
    });
    expect(result).toEqual({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.forEach((fn) => fn?.());
  });

  it('should handle errors', async () => {
    const runAfter: ((() => void) | null)[] = [];

    const getThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => {
      throw new Error('error');
    };

    runAfter.push(AsyncMessageChannel.PluginInstance.connect());
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_THEME_INFO, getThemeInfoHandler);

    runAfter.push(AsyncMessageChannel.ReactInstance.connect());
    expect(AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.GET_THEME_INFO,
    })).rejects.toEqual(new Error('error'));

    runAfter.forEach((fn) => fn?.());
  });
  it('should handle browser preview communication between UI and plugin', async () => {
    const runAfter: ((() => void) | null)[] = [];

    const getThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => ({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.push(AsyncMessageChannelPreview.PluginInstance.connect());
    AsyncMessageChannelPreview.PluginInstance.handle(AsyncMessageTypes.GET_THEME_INFO, getThemeInfoHandler);

    runAfter.push(AsyncMessageChannelPreview.ReactInstance.connect());
    const result = await AsyncMessageChannelPreview.ReactInstance.message({
      type: AsyncMessageTypes.GET_THEME_INFO,
    });
    expect(result).toEqual({
      type: AsyncMessageTypes.GET_THEME_INFO,
      activeTheme: {
        [INTERNAL_THEMES_NO_GROUP]: 'light',
      },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
    });

    runAfter.forEach((fn) => fn?.());
  });

  it('should generate unique monotonic IDs for concurrent identical messages within the same millisecond', async () => {
    const runAfter: ((() => void) | null)[] = [];
    const dateNowSpy = jest.spyOn(Date, 'now').mockReturnValue(1700000000000);
    let callCount = 0;

    const getThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => {
      callCount += 1;
      const callIndex = callCount;
      // Resolve out of order so mismatched correlation IDs would immediately fail
      await new Promise((resolve) => {
        setTimeout(resolve, callIndex === 1 ? 20 : 5);
      });
      return {
        type: AsyncMessageTypes.GET_THEME_INFO,
        activeTheme: {
          [INTERNAL_THEMES_NO_GROUP]: `theme-${callIndex}`,
        },
        themes: [{ id: `theme-${callIndex}`, name: `Theme ${callIndex}`, selectedTokenSets: {} }],
      };
    };

    runAfter.push(AsyncMessageChannel.PluginInstance.connect());
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_THEME_INFO, getThemeInfoHandler);
    runAfter.push(AsyncMessageChannel.ReactInstance.connect());

    const [first, second] = await Promise.all([
      AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_THEME_INFO }),
      AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_THEME_INFO }),
    ]);

    expect(first.activeTheme[INTERNAL_THEMES_NO_GROUP]).toBe('theme-1');
    expect(second.activeTheme[INTERNAL_THEMES_NO_GROUP]).toBe('theme-2');

    dateNowSpy.mockRestore();
    runAfter.forEach((fn) => fn?.());
  });
});
