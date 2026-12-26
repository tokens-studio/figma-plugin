import { Envelope, MessageChannel } from './MessageChannel';

export type { AsyncMessageChannelHandlers } from './MessageChannel';

export const WEBSOCKET_SERVER_URL = 'ws://localhost:9001/ws';

function parseWsEvent(event: MessageEvent) {
  try {
    const msg = JSON.parse(event.data);
    return msg.src === 'server' ? JSON.parse(msg.message) : null;
  } catch (error) {
    console.warn('not a valid message', error);
    return null;
  }
}

export class AsyncMessageChannelPreview extends MessageChannel {
  public static PluginInstance = new AsyncMessageChannelPreview(true);

  public static ReactInstance = new AsyncMessageChannelPreview(false);

  private readonly browser = process.env.PREVIEW_ENV === 'browser';

  private ws: WebSocket | null = null;

  private listeners = new Set<(msg: unknown) => void>();

  private pending: { id?: string; payload: string }[] = [];

  protected discardPending(id: string) {
    this.pending = this.pending.filter((queued) => queued.id !== id);
  }

  public get isWsConnected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private startWebSocketConnection() {
    const ws = new WebSocket(WEBSOCKET_SERVER_URL);
    this.ws = ws;
    ws.addEventListener('open', () => {
      this.pending.forEach(({ payload }) => ws.send(payload));
      this.pending = [];
    });
    ws.addEventListener('message', (event) => {
      const msg = parseWsEvent(event);
      if (msg) this.listeners.forEach((listener) => listener(msg));
    });
    ws.addEventListener('close', () => {
      setTimeout(() => this.startWebSocketConnection(), 5000);
    });
  }

  public listen<T = Envelope>(callback: (msg: T) => void) {
    if (this.inSandbox || !process.env.PREVIEW_ENV) return super.listen(callback);
    const listener = (msg: unknown) => callback(msg as T);
    const unsubscribe = super.listen(callback);
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      unsubscribe();
    };
  }

  protected send(msg: Envelope<unknown>) {
    if (this.inSandbox || !process.env.PREVIEW_ENV) {
      super.send(msg);
      return;
    }
    const payload = JSON.stringify({ ...msg, src: this.browser ? 'browser' : 'ui' });
    if (this.isWsConnected) this.ws?.send(payload);
    else this.pending.push({ id: msg.id, payload });
  }

  public connect() {
    if (this.inSandbox || !process.env.PREVIEW_ENV) return super.connect();
    if (!this.ws) this.startWebSocketConnection();
    if (this.browser) return super.connect();

    // In preview the embedded UI relays both async calls and ordinary plugin events.
    return this.listen((msg: Envelope & { src?: string; type?: string }) => {
      if (!msg?.id && !msg?.type) return;
      if (msg.src === 'browser') super.send(msg);
      else this.send(msg);
    });
  }
}
