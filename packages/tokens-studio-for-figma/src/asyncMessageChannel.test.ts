import { AsyncMessageChannel } from './AsyncMessageChannel';
import { AsyncMessageChannelPreview } from './AsyncMessageChannelPreview';
import { INTERNAL_THEMES_NO_GROUP } from './constants/InternalTokenGroup';
import { AsyncMessageTypes } from './types/AsyncMessages';

const request = { type: AsyncMessageTypes.GET_THEME_INFO } as const;
const theme = {
  activeTheme: { [INTERNAL_THEMES_NO_GROUP]: 'light' },
  themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
};

describe.each([AsyncMessageChannel, AsyncMessageChannelPreview])('message channel %#', (channel) => {
  const { PluginInstance: plugin, ReactInstance: ui } = channel;
  const cleanup: (() => void)[] = [];

  beforeEach(() => {
    cleanup.push(plugin.connect(), ui.connect());
  });

  afterEach(() => {
    cleanup.splice(0).forEach((fn) => fn());
    jest.restoreAllMocks();
  });

  it.each([[ui, plugin], [plugin, ui]])('delivers replies in direction %#', async (sender, receiver) => {
    const removeOld = receiver.handle(request.type, async () => ({ activeTheme: {}, themes: [] }));
    cleanup.push(receiver.handle(request.type, async () => theme));
    removeOld();
    await expect(sender.message(request)).resolves.toEqual({ ...request, ...theme });
  });

  it('rejects on handler errors', async () => {
    cleanup.push(plugin.handle(request.type, async () => { throw new Error('error'); }));
    await expect(ui.message(request)).rejects.toEqual(new Error('error'));
  });

  it('distinguishes identical calls in the same millisecond', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(123);
    const handler = jest.fn().mockResolvedValueOnce(theme).mockResolvedValueOnce({ themes: [] });
    cleanup.push(plugin.handle(request.type, handler));
    const replies = await Promise.all([ui.message(request), ui.message(request)]);
    expect(replies.map((reply) => reply.themes)).toEqual([theme.themes, []]);
  });
});

it('keeps subscriptions and queues browser requests across preview reconnects', async () => {
  const previous = process.env.PREVIEW_ENV;
  const sockets: Socket[] = [];
  class Socket extends EventTarget {
    static OPEN = 1;

    readyState = 1;

    send = jest.fn();

    constructor() {
      super();
      sockets.push(this);
    }
  }

  jest.useFakeTimers();
  const original = window.WebSocket;
  Object.assign(window, { WebSocket: Socket });
  process.env.PREVIEW_ENV = 'browser';
  const channel = new AsyncMessageChannelPreview(false);
  const disconnect = channel.connect();
  const listener = jest.fn();
  const unsubscribe = channel.listen(listener);
  try {
    sockets[0].readyState = 3;
    sockets[0].dispatchEvent(new Event('close'));
    const controller = new AbortController();
    const canceled = channel.message(request, { signal: controller.signal });
    controller.abort();
    await expect(canceled).rejects.toThrow('Canceled');
    const expired = channel.message(request, { timeoutMs: 20 });
    jest.advanceTimersByTime(20);
    await expect(expired).rejects.toThrow('Timed out');
    const reply = channel.message(request);
    jest.advanceTimersByTime(5000);
    const socket = sockets[1];
    socket.dispatchEvent(new Event('open'));
    expect(socket.send).toHaveBeenCalledTimes(1);
    const { id, src } = JSON.parse(socket.send.mock.calls[0][0]);
    expect(src).toBe('browser');
    const message = { id, message: { ...request, ...theme } };
    const data = JSON.stringify({ src: 'server', message: JSON.stringify(message) });
    socket.dispatchEvent(new MessageEvent('message', { data }));
    await expect(reply).resolves.toEqual(message.message);
    expect(listener).toHaveBeenCalledWith(message);
  } finally {
    disconnect();
    unsubscribe();
    window.WebSocket = original;
    if (previous === undefined) delete process.env.PREVIEW_ENV;
    else process.env.PREVIEW_ENV = previous;
    jest.useRealTimers();
  }
});
