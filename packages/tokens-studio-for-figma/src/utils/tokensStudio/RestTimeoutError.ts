/**
 * Studio didn't answer a request in time. The request is given up, so a write queued after it isn't held up. Studio
 * may still have saved it: the write queue keeps it shown and pulls the project to find out.
 */
export class RestTimeoutError extends Error {
  constructor() {
    super('Tokens Studio didn\'t answer in time, so the change may or may not have been saved. The project was reloaded to show what Tokens Studio has.');
    this.name = 'RestTimeoutError';
  }
}
