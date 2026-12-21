import { CanceledError } from './CanceledError';

type PoolItem<R = any> = {
  fn: () => Promise<R>;
  resolve: (value: R) => void;
  reject: (reason?: any) => void;
  generation: number;
};

const DEFAULT_TIME_BUDGET_MS = 14;

export class Worker {
  private generation = 0;

  private queue: PoolItem[] = [];

  private queueHead = 0;

  private activeCancelers: Set<() => void> = new Set();

  private timeoutId: ReturnType<typeof setTimeout> | null = null;

  private activeSliceTimerId: ReturnType<typeof setTimeout> | null = null;

  private resolveActiveSlice: (() => void) | null = null;

  private activeTickPromise: Promise<void> | null = null;

  private running = false;

  private batchSize: number;

  private timeBudgetMs: number;

  constructor(batchSize = 30, timeBudgetMs = DEFAULT_TIME_BUDGET_MS) {
    this.batchSize = batchSize;
    this.timeBudgetMs = timeBudgetMs;
  }

  public setBatchSize(size: number) {
    this.batchSize = size;
  }

  private hasPendingJobs(): boolean {
    return this.queueHead < this.queue.length;
  }

  private dequeue(): PoolItem | undefined {
    if (this.queueHead >= this.queue.length) {
      return undefined;
    }
    const item = this.queue[this.queueHead];
    this.queue[this.queueHead] = undefined as unknown as PoolItem;
    this.queueHead += 1;
    if (this.queueHead >= this.queue.length) {
      this.queue.length = 0;
      this.queueHead = 0;
    } else if (this.queueHead >= 1024 && this.queueHead * 2 >= this.queue.length) {
      this.queue = this.queue.slice(this.queueHead);
      this.queueHead = 0;
    }
    return item;
  }

  private scheduleNextTick() {
    if (this.running && this.timeoutId === null && this.activeTickPromise === null && this.hasPendingJobs()) {
      this.timeoutId = setTimeout(this.tick, 0);
    }
  }

  private clearActiveSliceTimer() {
    if (this.activeSliceTimerId !== null) {
      clearTimeout(this.activeSliceTimerId);
      this.activeSliceTimerId = null;
    }
    this.resolveActiveSlice = null;
  }

  private expireActiveSlice() {
    const resolve = this.resolveActiveSlice;
    this.clearActiveSliceTimer();
    if (resolve) {
      resolve();
    }
  }

  private runItem(item: PoolItem, onSettled: () => void): void {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      onSettled();
    };

    const onCancel = () => {
      this.activeCancelers.delete(onCancel);
      item.reject(new CanceledError());
      finish();
    };
    this.activeCancelers.add(onCancel);

    let resultPromise: Promise<any>;
    try {
      resultPromise = Promise.resolve(item.fn());
    } catch (err) {
      resultPromise = Promise.reject(err);
    }

    resultPromise.then(
      (result) => {
        if (this.generation === item.generation) {
          this.activeCancelers.delete(onCancel);
          item.resolve(result);
        }
        finish();
      },
      (err) => {
        if (this.generation === item.generation) {
          this.activeCancelers.delete(onCancel);
          item.reject(err);
        }
        finish();
      },
    );
  }

  private launchBatch(sliceStart: number, sliceGeneration: number): {
    isSettled: () => boolean;
    done: Promise<void>;
  } {
    let remainingInBatch = 0;
    let resolveBatchDone: (() => void) | null = null;
    const done = new Promise<void>((resolve) => {
      resolveBatchDone = resolve;
    });

    const onItemSettled = () => {
      remainingInBatch -= 1;
      if (remainingInBatch === 0 && resolveBatchDone) {
        resolveBatchDone();
        resolveBatchDone = null;
      }
    };

    for (let i = 0; i < this.batchSize && this.hasPendingJobs() && this.generation === sliceGeneration; i += 1) {
      const item = this.dequeue();
      if (!item) break;
      remainingInBatch += 1;
      this.runItem(item, onItemSettled);
      if (Date.now() - sliceStart >= this.timeBudgetMs) {
        break;
      }
    }

    return {
      isSettled: () => remainingInBatch === 0,
      done,
    };
  }

  private tick = (): Promise<void> => {
    this.timeoutId = null;
    if (this.activeTickPromise !== null) {
      return this.activeTickPromise;
    }

    const run = async () => {
      const sliceStart = Date.now();
      const sliceGeneration = this.generation;
      let sliceExpiredPromise: Promise<void> | null = null;

      const getSliceExpiredPromise = (remainingMs: number): Promise<void> => {
        if (!sliceExpiredPromise) {
          sliceExpiredPromise = new Promise<void>((resolve) => {
            this.resolveActiveSlice = resolve;
            this.activeSliceTimerId = setTimeout(() => {
              this.activeSliceTimerId = null;
              this.resolveActiveSlice = null;
              resolve();
            }, remainingMs);
          });
        }
        return sliceExpiredPromise;
      };

      while (this.hasPendingJobs() && this.generation === sliceGeneration) {
        const batch = this.launchBatch(sliceStart, sliceGeneration);

        if (!batch.isSettled()) {
          // Fast path: let synchronous / microtask-only jobs settle without arming a slice timer
          await Promise.resolve();
          if (!batch.isSettled()) {
            await Promise.resolve();
          }
        }

        if (!batch.isSettled()) {
          const remainingMs = this.timeBudgetMs - (Date.now() - sliceStart);
          if (remainingMs <= 0) {
            break;
          }
          await Promise.race([batch.done, getSliceExpiredPromise(remainingMs)]);
        }

        if (!batch.isSettled() || Date.now() - sliceStart >= this.timeBudgetMs) {
          break;
        }
      }
    };

    const promise = run().finally(() => {
      this.clearActiveSliceTimer();
      this.activeTickPromise = null;
      if (this.running && this.hasPendingJobs() && this.timeoutId === null) {
        this.scheduleNextTick();
      }
    });

    this.activeTickPromise = promise;
    return promise;
  };

  public schedule = <R extends any>(fn: () => Promise<R>): Promise<R> => {
    const { generation } = this;
    const promise = new Promise<R>((resolve, reject) => {
      this.queue.push({
        fn,
        resolve,
        reject,
        generation,
      });
    });
    this.scheduleNextTick();
    return promise;
  };

  public cancel = () => {
    this.generation += 1;
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    const canceledError = new CanceledError();
    for (let i = this.queueHead; i < this.queue.length; i += 1) {
      const item = this.queue[i];
      if (item) {
        item.reject(canceledError);
      }
    }
    this.queue.length = 0;
    this.queueHead = 0;

    if (this.activeCancelers.size > 0) {
      const cancelers = Array.from(this.activeCancelers);
      this.activeCancelers.clear();
      cancelers.forEach((cancelFn) => cancelFn());
    }
  };

  public start = () => {
    this.running = true;
    this.scheduleNextTick();
  };

  public stop = () => {
    this.running = false;
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.expireActiveSlice();
  };

  public async flush(): Promise<void> {
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    while (this.hasPendingJobs() || this.activeTickPromise !== null) {
      if (this.activeTickPromise !== null) {
        await this.activeTickPromise;
      }
      if (this.hasPendingJobs()) {
        await this.tick();
      }
    }
  }
}

export const defaultWorker = new Worker();
defaultWorker.start();

// Create a specialized worker for variable creation with higher batch size
export const variableWorker = new Worker(100);
variableWorker.start();
