import { CanceledError } from './CanceledError';
import { Worker } from './Worker';

describe('Worker', () => {
  it('does not schedule idle polling timers when queue is empty', () => {
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    const worker = new Worker(30, 14);

    worker.start();
    expect(setTimeoutSpy).not.toHaveBeenCalled();

    worker.stop();
    setTimeoutSpy.mockRestore();
  });

  it('drains many synchronous jobs within time-budgeted slices and stops timers once empty', async () => {
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    const worker = new Worker(30, 50);
    worker.start();

    const results: number[] = [];
    const promises = Array.from({ length: 200 }, (_, i) => worker.schedule(async () => {
      results.push(i);
      return i;
    }));

    const resolved = await Promise.all(promises);
    expect(resolved).toHaveLength(200);
    expect(results).toHaveLength(200);
    // 200 items with fixed batchSize=30 would have needed >= 7 setTimeout calls;
    // time-budgeted slicing drains them in far fewer timer ticks (typically 1).
    expect(setTimeoutSpy.mock.calls.length).toBeLessThanOrEqual(3);

    const callsAfterDrain = setTimeoutSpy.mock.calls.length;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });
    // Only the sleep timer itself should have been scheduled (no idle worker polling)
    expect(setTimeoutSpy.mock.calls.length).toBe(callsAfterDrain + 1);

    worker.stop();
    setTimeoutSpy.mockRestore();
  });

  it('rejects queued and in-flight jobs on cancel without leaking cancelers and resumes for later jobs', async () => {
    const worker = new Worker(2, 14);
    worker.start();

    let releaseInFlight!: () => void;
    const inFlightGate = new Promise<void>((resolve) => {
      releaseInFlight = resolve;
    });

    let startedInFlight!: () => void;
    const inFlightStarted = new Promise<void>((resolve) => {
      startedInFlight = resolve;
    });

    const p1 = worker.schedule(async () => {
      startedInFlight();
      await inFlightGate;
      return 'late-result';
    });
    const p2 = worker.schedule(async () => 'queued-result');

    await inFlightStarted;
    worker.cancel();

    await expect(p1).rejects.toBeInstanceOf(CanceledError);
    await expect(p2).rejects.toBeInstanceOf(CanceledError);

    // Late settlement of the canceled task must not break anything
    releaseInFlight();
    await Promise.resolve();

    // New jobs scheduled after cancel still run cleanly
    const p3 = worker.schedule(async () => 'after-cancel');
    await expect(p3).resolves.toBe('after-cancel');

    worker.stop();
  });

  it('propagates task errors and drains cleanly via flush', async () => {
    const worker = new Worker(10, 14);

    const okPromise = worker.schedule(async () => 'ok');
    const errPromise = worker.schedule(async () => {
      throw new Error('boom');
    });

    await worker.flush();
    await expect(okPromise).resolves.toBe('ok');
    await expect(errPromise).rejects.toThrow('boom');
  });

  it('does not leak active cancelers after completing many tasks', async () => {
    const worker = new Worker(30, 14);
    worker.start();

    const tasks = Array.from({ length: 500 }, (_, i) => worker.schedule(async () => i));
    await Promise.all(tasks);

    // Internal canceler set & queue should be completely empty
    expect((worker as any).activeCancelers.size).toBe(0);
    expect((worker as any).queue.length).toBe(0);

    worker.stop();
  });

  it('supports setBatchSize, yields across time-budgeted ticks, and compacts large queues', async () => {
    // 1. Time-budget yield across multiple ticks with tiny budget
    const yieldingWorker = new Worker(2, 0);
    yieldingWorker.setBatchSize(3);
    yieldingWorker.start();
    const yieldedResults = await Promise.all(
      Array.from({ length: 10 }, (_, i) => yieldingWorker.schedule(async () => i)),
    );
    expect(yieldedResults).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    yieldingWorker.stop();

    // 2. Queue compaction when queueHead crosses 1024 while items remain
    const compactingWorker = new Worker(50, 1000);
    compactingWorker.start();
    const total = 2100;
    const promises = Array.from({ length: total }, (_, i) => compactingWorker.schedule(async () => i));
    const results = await Promise.all(promises);

    expect(results).toHaveLength(total);
    expect(results[0]).toBe(0);
    expect(results[total - 1]).toBe(total - 1);

    compactingWorker.stop();
  });

  it('handles synchronous throws in scheduled tasks', async () => {
    const worker = new Worker(5, 14);
    worker.start();

    const syncErrPromise = worker.schedule((() => {
      throw new Error('sync boom');
    }) as any);

    await expect(syncErrPromise).rejects.toThrow('sync boom');
    worker.stop();
  });

  it('cancels pending timers cleanly on cancel, stop, and flush', async () => {
    const worker = new Worker(5, 14);
    worker.start();

    // Pending timeout cleared by stop()
    const pStop = worker.schedule(async () => 'after-restart');
    worker.stop();
    worker.start();
    await expect(pStop).resolves.toBe('after-restart');

    // Pending timeout cleared by cancel()
    const pCancel = worker.schedule(async () => 'never');
    worker.cancel();
    await expect(pCancel).rejects.toBeInstanceOf(CanceledError);

    // Pending timeout cleared by flush() while also handling overlapping tick
    let releaseFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const p1 = worker.schedule(async () => {
      await gate;
      return 'first';
    });
    const p2 = worker.schedule(async () => 'second');

    const flushPromise = worker.flush();
    // Re-entrant flush while activeTickPromise is in flight
    const secondFlushPromise = worker.flush();
    releaseFirst();

    await Promise.all([flushPromise, secondFlushPromise]);
    await expect(p1).resolves.toBe('first');
    await expect(p2).resolves.toBe('second');

    worker.stop();
  });

  it('does not let a never-settling job block subsequent queued or later-scheduled jobs', async () => {
    const worker = new Worker(2, 10);
    worker.start();

    const hangingPromise = worker.schedule(() => new Promise<string>(() => {}));
    const batchSiblingPromise = worker.schedule(async () => 'batch-1-sibling');
    const nextBatchPromise = worker.schedule(async () => 'batch-2-job');
    const thirdBatchPromise = worker.schedule(async () => 'batch-3-job');

    await expect(batchSiblingPromise).resolves.toBe('batch-1-sibling');
    await expect(nextBatchPromise).resolves.toBe('batch-2-job');
    await expect(thirdBatchPromise).resolves.toBe('batch-3-job');

    // Jobs scheduled after the hanging job has already yielded also complete
    const laterPromise = worker.schedule(async () => 'scheduled-later');
    await expect(laterPromise).resolves.toBe('scheduled-later');

    // Canceling still rejects the hanging job and cleans up its canceler
    worker.cancel();
    await expect(hangingPromise).rejects.toBeInstanceOf(CanceledError);
    expect((worker as any).activeCancelers.size).toBe(0);

    worker.stop();
  });

  it('lets slow jobs settle cleanly after yielding to later jobs and drains via flush without deadlocking', async () => {
    const worker = new Worker(1, 5);
    worker.start();

    let releaseSlow!: (value: string) => void;
    const slowPromise = worker.schedule(() => new Promise<string>((resolve) => {
      releaseSlow = resolve;
    }));
    const fastPromise = worker.schedule(async () => 'fast');

    await expect(fastPromise).resolves.toBe('fast');

    // Slow job still resolves normally once its async work finishes
    releaseSlow('slow-done');
    await expect(slowPromise).resolves.toBe('slow-done');
    expect((worker as any).activeCancelers.size).toBe(0);

    // flush() also drains queued jobs behind a never-settling job
    const hangingInFlush = worker.schedule(() => new Promise<string>(() => {}));
    const queuedInFlush = worker.schedule(async () => 'flushed');
    await worker.flush();
    await expect(queuedInFlush).resolves.toBe('flushed');

    // Stopping while a slice timer is active expires it cleanly without leaving timers behind
    worker.cancel();
    await expect(hangingInFlush).rejects.toBeInstanceOf(CanceledError);

    const stopWorker = new Worker(1, 500);
    stopWorker.start();
    let startedStopHanging!: () => void;
    const stopHangingStarted = new Promise<void>((resolve) => {
      startedStopHanging = resolve;
    });
    const stopHanging = stopWorker.schedule(() => {
      startedStopHanging();
      return new Promise<string>(() => {});
    });
    await stopHangingStarted;
    // Wait two microtasks so tick() arms the active slice timer
    await Promise.resolve();
    await Promise.resolve();
    stopWorker.stop();
    stopWorker.cancel();
    await expect(stopHanging).rejects.toBeInstanceOf(CanceledError);

    // Zero time budget with a hanging job yields immediately without stalling later jobs
    const zeroBudgetWorker = new Worker(1, 0);
    zeroBudgetWorker.start();
    const zeroHanging = zeroBudgetWorker.schedule(() => new Promise<string>(() => {}));
    const zeroNext = zeroBudgetWorker.schedule(async () => 'after-zero-budget');
    await expect(zeroNext).resolves.toBe('after-zero-budget');
    zeroBudgetWorker.cancel();
    await expect(zeroHanging).rejects.toBeInstanceOf(CanceledError);
    zeroBudgetWorker.stop();
  });
});
