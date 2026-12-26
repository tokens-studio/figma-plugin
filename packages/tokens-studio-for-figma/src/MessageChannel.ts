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

  public message<T extends AsyncMessages>(message: T) {
    nextId += 1;
    const id = `${this.inSandbox ? 'plugin' : 'ui'}-${Date.now()}-${nextId}`;
    return new Promise<AsyncMessageResultsMap[T['type']]>((resolve, reject) => {
      const unsubscribe = this.listen<Envelope<AsyncMessageResultsMap[T['type']]>>((reply) => {
        if (reply?.id !== id) return;
        unsubscribe();
        if ('error' in reply) reject(reply.error);
        else resolve(reply.message);
      });
      try {
        this.send({ id, message });
      } catch (error) {
        unsubscribe();
        reject(error);
      }
    });
  }
}
