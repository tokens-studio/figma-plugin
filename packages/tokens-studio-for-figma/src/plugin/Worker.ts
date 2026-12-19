import { CanceledError } from './CanceledError';

type Job = {
  run: () => Promise<void>
  cancel: () => void
};

// How long the worker may keep going before it lets Figma respond to the user
const SLICE_MS = 50;

export class Worker {
  // Jobs that have not started
  private pool: Set<Job> = new Set();

  // Jobs that have started but not finished
  private active: Set<Job> = new Set();

  private timeoutId: ReturnType<typeof setTimeout> | null = null;

  private batchSize: number;

  constructor(batchSize = 30) {
    this.batchSize = batchSize;
  }

  public setBatchSize(size: number) {
    this.batchSize = size;
  }

  private startBatch() {
    const batch: Promise<void>[] = [];
    // eslint-disable-next-line
    for (const job of this.pool) {
      this.pool.delete(job);
      this.active.add(job);
      batch.push(job.run().then(() => {
        this.active.delete(job);
      }));
      if (batch.length >= this.batchSize) break;
    }
    return batch;
  }

  // Browsers hold back repeated timers for at least 4 ms, so a timer after every batch mostly waits. Batches that
  // finish right away are followed by the next one instead. A batch that waits for Figma holds up the next one for
  // one timer at most.
  private async runSlice() {
    const started: Promise<void>[] = [];
    const sliceEnd = Date.now() + SLICE_MS;
    while (this.pool.size > 0) {
      const batch = this.startBatch();
      started.push(...batch);
      // eslint-disable-next-line no-await-in-loop
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 0);
        Promise.all(batch).then(() => {
          clearTimeout(timer);
          resolve();
        });
      });
      if (Date.now() >= sliceEnd) break;
    }
    return started;
  }

  private tick = async () => {
    await this.runSlice();
    if (this.timeoutId !== null) {
      this.timeoutId = setTimeout(this.tick, 0);
    }
  };

  public schedule = <R extends any>(fn: () => Promise<R>) => new Promise<R>((resolve, reject) => {
    this.pool.add({
      run: async () => {
        try {
          resolve(await fn());
        } catch (e) {
          reject(e);
        }
      },
      cancel: () => reject(new CanceledError()),
    });
  });

  // Like schedule, but resolves as soon as the job calls `release`. The worker still waits for the rest of the job
  // before it starts the next batch, so layers are written in order.
  public scheduleUntilReleased = (fn: (release: () => void) => Promise<void>) => new Promise<void>((resolve, reject) => {
    this.schedule(() => fn(resolve)).then(resolve, reject);
  });

  public cancel = () => {
    const jobs = [...this.active, ...this.pool];
    this.pool.clear();
    this.active.clear();
    jobs.forEach((job) => job.cancel());
  };

  public start = () => {
    this.timeoutId = setTimeout(this.tick, 0);
  };

  public stop = () => {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  };

  public async flush(): Promise<void> {
    // Process all remaining jobs until queue is empty
    while (this.pool.size > 0) {
      await Promise.all(await this.runSlice());
    }
  }
}

export const defaultWorker = new Worker();
defaultWorker.start();

// Create a specialized worker for variable creation with higher batch size
export const variableWorker = new Worker(100);
variableWorker.start();
