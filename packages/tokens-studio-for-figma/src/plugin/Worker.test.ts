import { CanceledError } from './CanceledError';
import { Worker } from './Worker';

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

describe('Worker', () => {
  let worker: Worker;

  beforeEach(() => {
    worker = new Worker(2);
    worker.start();
  });

  afterEach(() => worker.stop());

  it('runs batches that finish right away without a timer in between', async () => {
    const cleared = jest.spyOn(global, 'clearTimeout');
    const order: number[] = [];
    const now = jest.spyOn(Date, 'now').mockReturnValue(0);
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => worker.schedule(async () => {
      order.push(i);
      return i;
    })));
    await wait(0);
    now.mockRestore();

    expect(results).toEqual(order);
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // Each of the five batches had its timer cleared instead of waiting for it
    expect(cleared.mock.calls.length).toBeGreaterThanOrEqual(5);
    cleared.mockRestore();
  });

  it('finishes a batch before it starts the next one', async () => {
    const events: string[] = [];
    await Promise.all(['a', 'b', 'c'].map((name) => worker.scheduleUntilReleased(async (release) => {
      events.push(`${name} start`);
      release();
      for (let i = 0; i < 20; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
      }
      events.push(`${name} end`);
    })));
    await wait(5);
    expect(events).toEqual(['a start', 'b start', 'a end', 'b end', 'c start', 'c end']);
  });

  it('continues when a job never finishes', async () => {
    const stuck = [1, 2].map(() => worker.scheduleUntilReleased(async (release) => {
      release();
      await new Promise<void>(() => {});
    }));
    await expect(Promise.all(stuck)).resolves.toBeDefined();
    await expect(worker.schedule(async () => 'next')).resolves.toBe('next');
  });

  it('rejects a failed job and continues', async () => {
    const failed = worker.schedule(async () => { throw new Error('failed'); });
    await expect(failed).rejects.toThrow('failed');
    await expect(worker.schedule(async () => 'next')).resolves.toBe('next');
  });

  it('cancels running and waiting jobs, and can be used again', async () => {
    const started = jest.fn();
    const jobs = [1, 2, 3].map(() => worker.schedule(async () => {
      started();
      await new Promise<void>(() => {});
    }));
    const settled = Promise.allSettled(jobs);
    while (!started.mock.calls.length) {
      // eslint-disable-next-line no-await-in-loop
      await wait(0);
    }
    worker.cancel();

    (await settled).forEach((result) => {
      expect(result.status).toBe('rejected');
      expect((result as PromiseRejectedResult).reason).toBeInstanceOf(CanceledError);
    });
    await expect(worker.schedule(async () => 'next')).resolves.toBe('next');
  });

  it('lets Figma respond in between slices', async () => {
    let ended = false;
    let endedWhenTimerFired: boolean | undefined;
    const jobs = Promise.all(Array.from({ length: 20 }, () => worker.schedule(async () => {
      const end = Date.now() + 15;
      while (Date.now() < end);
    }))).then(() => { ended = true; });
    setTimeout(() => { endedWhenTimerFired = ended; }, 20);
    await jobs;
    expect(endedWhenTimerFired).toBe(false);
  });

  it('flushes all jobs', async () => {
    worker.stop();
    const done = jest.fn();
    Array.from({ length: 7 }, () => worker.schedule(async () => {
      await wait(1);
      done();
    }));
    await worker.flush();
    expect(done).toHaveBeenCalledTimes(7);
  });
});
