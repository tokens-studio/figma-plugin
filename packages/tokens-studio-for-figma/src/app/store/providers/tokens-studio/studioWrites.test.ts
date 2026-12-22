import { notifyToUI } from '@/plugin/notifiers';
import { RestTimeoutError } from '@/utils/tokensStudio/RestTimeoutError';
import {
  enqueueStudioWrite,
  forgetStudioSlices,
  hasPendingStudioWrites,
  localId,
  newPlaceholder,
  requestStudioPull,
  setStudioPull,
  studioId,
  whenStudioWritesIdle,
  type StudioSlice,
} from './studioWrites';

jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));
jest.spyOn(console, 'error').mockImplementation(() => {});

/** A request the test answers. */
function request<T = unknown>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

describe('studioWrites', () => {
  let list: string[];
  const slice: StudioSlice<string[]> = { key: 'list', read: () => list, write: (value) => { list = value; } };
  const append = (item: string) => (value: string[]) => [...value, item];

  beforeEach(async () => {
    await whenStudioWritesIdle();
    jest.mocked(notifyToUI).mockReset();
    setStudioPull(null);
    list = ['a'];
  });

  it('shows a write at once and keeps it once Studio saves it', async () => {
    const sent = request();
    const write = enqueueStudioWrite({ failure: 'Couldn\'t add b', rebase: { slice, change: append('b') }, send: () => sent.promise });

    expect(list).toEqual(['a', 'b']);
    expect(hasPendingStudioWrites()).toBe(true);
    sent.resolve({});
    expect(await write).toBe(true);
    expect(list).toEqual(['a', 'b']);
    expect(hasPendingStudioWrites()).toBe(false);
  });

  it('rebuilds from what Studio has when a write in the middle is refused', async () => {
    const first = request();
    const second = request();
    const third = request();
    const writes = [
      enqueueStudioWrite({ failure: 'Couldn\'t add b', rebase: { slice, change: append('b') }, send: () => first.promise }),
      enqueueStudioWrite({ failure: 'Couldn\'t add c', rebase: { slice, change: append('c') }, send: () => second.promise }),
      enqueueStudioWrite({ failure: 'Couldn\'t add d', rebase: { slice, change: append('d') }, send: () => third.promise }),
    ];
    expect(list).toEqual(['a', 'b', 'c', 'd']);

    first.resolve({});
    await flush();
    second.reject(new Error('No c'));
    await flush();
    expect(list).toEqual(['a', 'b', 'd']);
    third.resolve({});

    expect(await Promise.all(writes)).toEqual([true, false, true]);
    expect(list).toEqual(['a', 'b', 'd']);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t add c: No c', { error: true });
  });

  it('sends one write at a time, in order', async () => {
    const order: string[] = [];
    const first = request();
    const writes = [
      enqueueStudioWrite({ failure: 'x', send: () => { order.push('first'); return first.promise; } }),
      enqueueStudioWrite({ failure: 'y', send: async () => { order.push('second'); return {}; } }),
    ];
    await flush();
    expect(order).toEqual(['first']);
    first.resolve({});
    await Promise.all(writes);
    expect(order).toEqual(['first', 'second']);
  });

  it('gives a later write the Studio id of a placeholder, and fails it when the placeholder\'s write was refused', async () => {
    const created = newPlaceholder('mode');
    const sentIds: string[] = [];
    const confirmed = enqueueStudioWrite({
      failure: 'x', creates: [created], send: async () => ({ id: 'o-1' }), confirm: ({ id }) => ({ [created]: id }),
    });
    const after = enqueueStudioWrite({ failure: 'y', send: async () => { sentIds.push(studioId(created)); return {}; } });
    expect(await Promise.all([confirmed, after])).toEqual([true, true]);
    expect(sentIds).toEqual(['o-1']);

    const refusedPlaceholder = newPlaceholder('mode');
    const refused = enqueueStudioWrite({ failure: 'Couldn\'t add mode', creates: [refusedPlaceholder], send: async () => { throw new Error('No'); } });
    const dependent = enqueueStudioWrite({ failure: 'Couldn\'t reorder', send: async () => { sentIds.push(studioId(refusedPlaceholder)); return {}; } });
    expect(await Promise.all([refused, dependent])).toEqual([false, false]);
    expect(sentIds).toEqual(['o-1']);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t reorder: it needed an earlier change that wasn\'t saved.', { error: true });
  });

  it('shows a placeholder\'s Studio id once Studio assigned it', async () => {
    const created = newPlaceholder('mode');
    const sent = request<{ id: string }>();
    const write = enqueueStudioWrite({
      failure: 'x',
      creates: [created],
      rebase: { slice, change: (value) => [...value, localId(created)] },
      send: () => sent.promise,
      confirm: ({ id }) => ({ [created]: id }),
    });
    expect(list).toEqual(['a', created]);
    sent.resolve({ id: 'o-1' });
    await write;
    expect(list).toEqual(['a', 'o-1']);
  });

  it('runs revert for a refused write, and leaves the plugin alone once it shows another project', async () => {
    const revert = jest.fn();
    await enqueueStudioWrite({ failure: 'x', revert, send: async () => { throw new Error('No'); } });
    expect(revert).toHaveBeenCalledTimes(1);

    const sent = request();
    const write = enqueueStudioWrite({
      failure: 'x', revert, rebase: { slice, change: append('b') }, send: () => sent.promise, stillCurrent: () => false,
    });
    list = ['other project'];
    sent.reject(new Error('No'));
    await write;
    expect(revert).toHaveBeenCalledTimes(1);
    expect(list).toEqual(['other project']);
  });

  it('takes nothing back out once the plugin pulled the project since', async () => {
    const sent = request();
    const write = enqueueStudioWrite({ failure: 'x', rebase: { slice, change: append('b') }, send: () => sent.promise });
    forgetStudioSlices();
    list = ['pulled'];
    sent.reject(new Error('No'));
    await write;
    expect(list).toEqual(['pulled']);
  });

  it('reports nothing more for a write that sent nothing and said why itself', async () => {
    expect(await enqueueStudioWrite({ failure: 'x', send: async () => null })).toBe(false);
    expect(notifyToUI).not.toHaveBeenCalled();
  });

  it('reports a write that fails while it is shown, and goes on with the next', async () => {
    const write = () => enqueueStudioWrite({
      failure: 'Couldn\'t add b',
      rebase: { slice, change: append('b') },
      apply: () => { throw new Error('Broken'); },
      send: async () => ({}),
    });

    expect(await Promise.resolve().then(write)).toBe(false);
    expect(hasPendingStudioWrites()).toBe(false);
    expect(list).toEqual(['a']);
    expect(notifyToUI).toHaveBeenCalledWith('Couldn\'t add b: Broken', { error: true });
    await whenStudioWritesIdle();
    expect(await enqueueStudioWrite({ failure: 'x', rebase: { slice, change: append('c') }, send: async () => ({}) })).toBe(true);
    expect(list).toEqual(['a', 'c']);
  });

  it('keeps a write Studio didn\'t answer in time, pulls the project, and says the outcome isn\'t known', async () => {
    const pull = jest.fn(async () => {});
    setStudioPull(pull);
    const revert = jest.fn();
    const created = newPlaceholder('mode');
    const sentIds: string[] = [];

    const write = enqueueStudioWrite({
      failure: 'Couldn\'t add b',
      creates: [created],
      rebase: { slice, change: append('b') },
      revert,
      send: async () => { throw new RestTimeoutError(); },
    });
    const dependent = enqueueStudioWrite({ failure: 'Couldn\'t reorder', send: async () => { sentIds.push(studioId(created)); return {}; } });

    expect(await Promise.all([write, dependent])).toEqual([false, false]);
    await whenStudioWritesIdle();

    expect(list).toEqual(['a', 'b']);
    expect(revert).not.toHaveBeenCalled();
    expect(sentIds).toEqual([]);
    expect(pull).toHaveBeenCalledTimes(1);
    expect(notifyToUI).toHaveBeenCalledWith(`Couldn't add b: ${new RestTimeoutError().message}`, { error: true });
    expect(notifyToUI).toHaveBeenCalledWith(
      'Couldn\'t reorder: it needed an earlier change that Tokens Studio didn\'t confirm in time. The project was reloaded: try again.',
      { error: true },
    );
  });

  it('pulls once every write is through, and only then', async () => {
    const pull = jest.fn(async () => {});
    setStudioPull(pull);
    const first = request();
    const writes = [
      enqueueStudioWrite({
        failure: 'x', send: () => first.promise, pullWhenIdle: true,
      }),
      enqueueStudioWrite({ failure: 'y', send: async () => ({}), pullWhenIdle: true }),
    ];
    const pulled = requestStudioPull();
    await flush();
    expect(pull).not.toHaveBeenCalled();

    first.resolve({});
    await Promise.all([...writes, pulled]);
    expect(pull).toHaveBeenCalledTimes(1);
  });

  it('pulls at once when nothing is on its way', async () => {
    const pull = jest.fn(async () => {});
    setStudioPull(pull);
    await requestStudioPull();
    expect(pull).toHaveBeenCalledTimes(1);
  });

  describe('a placeholder without a Studio id, once every write is through', () => {
    const refusedReason = 'it needed an earlier change that wasn\'t saved.';
    const unconfirmedReason = 'it needed an earlier change that Tokens Studio didn\'t confirm in time. The project was reloaded: try again.';
    const missingReason = 'Tokens Studio saved an earlier change without returning its id. The project was reloaded: try again.';

    it.each([
      ['was refused', async () => { throw new Error('No'); }, refusedReason],
      ['wasn\'t answered in time', async () => { throw new RestTimeoutError(); }, unconfirmedReason],
      ['came back without an id', async () => ({}), missingReason],
    ])('is never sent when the write creating it %s', async (_, send, reason) => {
      const created = newPlaceholder('mode');
      await enqueueStudioWrite({ failure: 'x', creates: [created], send });
      await whenStudioWritesIdle();

      expect(() => studioId(created)).toThrow(reason);

      // Other writes that come and go don't change that.
      await enqueueStudioWrite({ failure: 'y', send: async () => ({}) });
      await whenStudioWritesIdle();
      expect(() => studioId(created)).toThrow(reason);
    });

    it('gets an id when a later write creates it after all', async () => {
      const created = newPlaceholder('theme');
      await enqueueStudioWrite({ failure: 'x', creates: [created], send: async () => { throw new RestTimeoutError(); } });
      await whenStudioWritesIdle();
      await enqueueStudioWrite({
        failure: 'x', creates: [created], send: async () => ({ id: 'o-1' }), confirm: ({ id }) => ({ [created]: id }),
      });

      expect(studioId(created)).toBe('o-1');
    });
  });
});
