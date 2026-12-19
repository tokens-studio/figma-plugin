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

  private runItem(item: PoolItem): Promise<void> {
    return new Promise<void>((done) => {
      const onCancel = () => {
        this.activeCancelers.delete(onCancel);
        item.reject(new CanceledError());
        done();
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
          done();
        },
        (err) => {
          if (this.generation === item.generation) {
            this.activeCancelers.delete(onCancel);
            item.reject(err);
          }
          done();
        },
      );
    });
  }

  private tick = (): Promise<void> => {
    this.timeoutId = null;
    if (this.activeTickPromise !== null) {
      return this.activeTickPromise;
    }

    const run = async () => {
      const sliceStart = Date.now();
      const sliceGeneration = this.generation;

      while (this.hasPendingJobs() && this.generation === sliceGeneration) {
        const batchPromises: Promise<void>[] = [];
        for (let i = 0; i < this.batchSize && this.hasPendingJobs(); i += 1) {
          const item = this.dequeue();
          if (!item) break;
          batchPromises.push(this.runItem(item));
          if (Date.now() - sliceStart >= this.timeBudgetMs) {
            break;
          }
        }
        await Promise.all(batchPromises);
        if (Date.now() - sliceStart >= this.timeBudgetMs) {
          break;
        }
      }
    };

    const promise = run().finally(() => {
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
