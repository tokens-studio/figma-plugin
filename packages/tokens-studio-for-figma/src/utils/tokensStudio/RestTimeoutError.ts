/**
 * Studio didn't answer a request in time. The request is given up, so a write queued after it isn't held up: the
 * plugin treats it as refused, though Studio may still have saved it.
 */
export class RestTimeoutError extends Error {
  constructor() {
    super('Tokens Studio didn\'t answer in time. Check your connection and try again.');
    this.name = 'RestTimeoutError';
  }
}
