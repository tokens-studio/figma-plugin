import { CanceledError } from '@/plugin/CanceledError';
import { ProcessCancelToken } from '@/hooks/useProcess/ProcessCancelToken';
import { processBatches } from '@/utils/processBatches';
import { MessageChannel } from '@/MessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';

it('supports removing a listener before cancellation and notifying late subscribers immediately', () => {
  const token = new ProcessCancelToken();
  const listener = jest.fn();
  const remove = token.on('canceled', listener);
  remove();
  token.cancel();
  expect(listener).not.toHaveBeenCalled();
  token.on('canceled', listener);
  expect(listener).toHaveBeenCalledTimes(1);
});

it('stops before the next batch on cancellation without requiring a progress callback', async () => {
  const execute = jest.fn(async () => { throw new CanceledError(); });
  await expect(processBatches([1, 2], 1, execute)).rejects.toThrow('Operation cancelled.');
  expect(execute).toHaveBeenCalledTimes(1);
  await processBatches([1, 2, 3], 2, async () => {});
});

it('rejects pre-canceled theme requests without sending or retaining a listener', async () => {
  const channel = new MessageChannel(false);
  const token = new ProcessCancelToken();
  token.cancel();
  const send = jest.spyOn(parent, 'postMessage');
  try {
    await expect(channel.message({ type: AsyncMessageTypes.GET_THEME_INFO }, { signal: token.signal })).rejects.toThrow('Canceled');
    expect(send).not.toHaveBeenCalled();
  } finally {
    send.mockRestore();
  }
});

it('ignores unrelated browser messages and replies with a matching ID but a different type', async () => {
  const channel = new MessageChannel(false);
  const send = jest.spyOn(parent, 'postMessage').mockImplementation(() => {});
  try {
    const type = AsyncMessageTypes.GET_THEME_INFO;
    const pending = channel.message({ type });
    const { id } = send.mock.calls[0][0].pluginMessage;
    window.dispatchEvent(new MessageEvent('message', { data: {} }));
    const reply = (message: Record<string, unknown>) => window.dispatchEvent(new MessageEvent('message', {
      data: { pluginMessage: { id, message } },
    }));
    reply({ type: AsyncMessageTypes.CREATE_STYLES });
    reply({ type, themes: [], activeTheme: {} });
    await expect(pending).resolves.toEqual({ type, themes: [], activeTheme: {} });
  } finally {
    send.mockRestore();
  }
});
