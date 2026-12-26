export class ProcessCancelToken {
  public readonly id = Date.now();

  private readonly controller = new AbortController();

  public get signal() {
    return this.controller.signal;
  }

  public cancel() {
    this.controller.abort();
  }

  public on(event: 'canceled', fn: () => void) {
    if (this.signal.aborted) fn();
    else this.signal.addEventListener('abort', fn, { once: true });
    return () => this.signal.removeEventListener('abort', fn);
  }
}
