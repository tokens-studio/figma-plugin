import {
  AsyncMessageResultsMap, AsyncMessages, AsyncMessagesMap, AsyncMessageTypes,
} from './types/AsyncMessages';

export type AsyncMessageChannelHandlers = {
  [K in AsyncMessageTypes]: (incoming: AsyncMessagesMap[K]) => Promise<
  keyof AsyncMessageResultsMap[K] extends 'type' ? void : Omit<AsyncMessageResultsMap[K], 'type'>
  >
};

export type Envelope<T = AsyncMessages> = {
  id: string;
  message: T;
} | {
  id: string;
  error: unknown;
};

function requestTimeout(type: AsyncMessageTypes) {
  if (type === AsyncMessageTypes.GET_THEME_INFO) return 30000;
  if (type === AsyncMessageTypes.UPDATE || type === AsyncMessageTypes.UPDATE_PATCH) return 180000;
  return undefined;
}

let nextId = 0;

export class MessageChannel {
  private handlers: Partial<AsyncMessageChannelHandlers> = {};

  constructor(protected readonly inSandbox: boolean) {}

  public listen<T = Envelope>(callback: (msg: T) => void) {
    if (this.inSandbox) {
      figma.ui.on('message', callback);
      return () => figma.ui.off('message', callback);
    }

    const listener = (event: MessageEvent) => {
      if (event.data?.pluginMessage) callback(event.data.pluginMessage);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }

  protected send(pluginMessage: Envelope<unknown>) {
    if (this.inSandbox) figma.ui.postMessage(pluginMessage);
    else parent.postMessage({ pluginMessage }, '*');
  }

  protected async receive(msg: Envelope) {
    if (!msg?.id || !('message' in msg) || !msg.message?.type?.startsWith('async/')) return;
    const { id, message } = msg;
    // The discriminant selects the matching handler at runtime.
    const handler = this.handlers[message.type] as ((request: AsyncMessages) => Promise<Record<string, unknown> | void>) | undefined;
    if (!handler) return;

    try {
      const result = await handler(message);
      this.send({ id, message: { ...result, type: message.type } });
    } catch (error) {
      console.error(error);
      this.send({ id, error });
    }
  }

  public connect() {
    return this.listen((msg) => this.receive(msg));
  }

  public handle<T extends AsyncMessageTypes>(type: T, fn: AsyncMessageChannelHandlers[T]) {
    this.handlers[type] = fn;
    return () => {
      if (this.handlers[type] === fn) delete this.handlers[type];
    };
  }

  protected discardPending?(id: string): void;

  public message<T extends AsyncMessages>(message: T, {
    signal, timeoutMs = requestTimeout(message.type),
  }: { signal?: AbortSignal; timeoutMs?: number } = {}) {
    nextId += 1;
    const id = `${this.inSandbox ? 'plugin' : 'ui'}-${Date.now()}-${nextId}`;
    return new Promise<AsyncMessageResultsMap[T['type']]>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let unsubscribe: () => void;
      let abort: () => void;
      const cleanup = () => {
        unsubscribe();
        signal?.removeEventListener('abort', abort);
        if (timer !== undefined) clearTimeout(timer);
        this.discardPending?.(id);
      };
      const fail = (error: unknown) => {
        cleanup();
        reject(error);
      };
      abort = () => fail(new Error(`Canceled ${message.type}`));
      unsubscribe = this.listen<Envelope<AsyncMessageResultsMap[T['type']]>>((reply) => {
        if (reply?.id !== id) return;
        if ('error' in reply) fail(reply.error);
        else if (reply.message?.type === message.type) {
          cleanup();
          resolve(reply.message);
        }
      });
      if (signal?.aborted) {
        abort();
        return;
      }
      signal?.addEventListener('abort', abort);
      if (timeoutMs !== undefined) {
        timer = setTimeout(() => fail(new Error(`Timed out waiting for ${message.type}`)), timeoutMs);
      }
      try {
        this.send({ id, message });
      } catch (error) {
        fail(error);
      }
    });
  }
}
